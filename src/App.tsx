import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Download,
  Flame,
  RotateCcw,
  Sparkles,
  Trophy,
  Upload,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { BoxScore, Language, LeagueState, Player, TeamTactics } from './types/game';
import { t, REGULAR_SEASON_ROUNDS } from './i18n';
import { createNewLeague } from './engine/generator';
import {
  consumeSaveCorruptionWarning,
  loadLeague,
  migrateLeagueSave,
  saveLeague,
  simulateCurrentRound,
  simulatePlayoffGame,
} from './engine/leagueEngine';
import { calcTeamPayroll, formatMoney, getTeamRoster } from './engine/playerUtils';
import { clearLiveMatch, createLiveMatch, loadLiveMatch, type LiveMatchSession } from './engine/matchEngine';
import { installErrorTelemetry, trackEvent, trackFirstAction } from './engine/telemetry';
import { playFanfare } from './utils/sound';
import { TeamLogo } from './components/TeamLogo';
import { TeamSelectScreen } from './components/tabs/TeamSelectScreen';
import { ArenaTab } from './components/tabs/ArenaTab';

const BoxScoreModal = lazy(() => import('./components/BoxScoreModal').then((m) => ({ default: m.BoxScoreModal })));
const LiveMatchModal = lazy(() => import('./components/LiveMatchModal').then((m) => ({ default: m.LiveMatchModal })));
const PlayerSheetModal = lazy(() => import('./components/PlayerSheetModal').then((m) => ({ default: m.PlayerSheetModal })));
const RosterTab = lazy(() => import('./components/tabs/RosterTab').then((m) => ({ default: m.RosterTab })));
const StandingsTab = lazy(() => import('./components/tabs/StandingsTab').then((m) => ({ default: m.StandingsTab })));
const TradeTab = lazy(() => import('./components/tabs/TradeTab').then((m) => ({ default: m.TradeTab })));
const DraftTab = lazy(() => import('./components/tabs/DraftTab').then((m) => ({ default: m.DraftTab })));
const HistoryTab = lazy(() => import('./components/tabs/HistoryTab').then((m) => ({ default: m.HistoryTab })));

type TabId = 'hub' | 'roster' | 'standings' | 'trade' | 'draft' | 'history';

export default function App() {
  const [league, setLeague] = useState<LeagueState | null>(() => loadLeague());
  const [tab, setTab] = useState<TabId>('hub');
  const [muted, setMuted] = useState(false);
  const [langChoice, setLangChoice] = useState<Language>(() => loadLeague()?.language ?? 'pt-BR');
  const [liveSession, setLiveSession] = useState<LiveMatchSession | null>(() => loadLiveMatch());
  const [boxModal, setBoxModal] = useState<BoxScore | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const prevSnapshotRef = useRef<{
    userTeamId: string;
    season: number;
    phase: LeagueState['phase'];
    contractStatus?: 'active' | 'won' | 'failed';
  } | null>(null);
  const lang: Language = league?.language ?? langChoice;
  const tr = t(lang);

  useEffect(() => {
    const uninstall = installErrorTelemetry();
    trackEvent('session_start', { hasSave: Boolean(league) });
    if (consumeSaveCorruptionWarning()) {
      setToast(
        lang === 'pt-BR'
          ? 'Aviso: save anterior estava corrompido e foi reiniciado com segurança.'
          : 'Warning: previous save was corrupted and safely reset.',
      );
    }
    return uninstall;
  }, []);

  // Guard against stale/orphaned live match sessions whose game or round already passed
  useEffect(() => {
    if (!liveSession || liveSession.finished) return;
    if (!league) {
      clearLiveMatch();
      setLiveSession(null);
      return;
    }
    if (liveSession.playoffSeriesId) {
      const ser = league.playoffs.find((s) => s.id === liveSession.playoffSeriesId);
      if (league.phase !== 'PLAYOFFS' || !ser || ser.winnerId) {
        clearLiveMatch();
        setLiveSession(null);
      }
    } else {
      const sched = league.schedule.find((g) => g.id === liveSession.gameId);
      if (league.phase !== 'REGULAR' || !sched || sched.played || sched.round !== league.round) {
        clearLiveMatch();
        setLiveSession(null);
      }
    }
  }, [league, liveSession]);

  useEffect(() => {
    if (!league) {
      prevSnapshotRef.current = null;
      return;
    }
    const prev = prevSnapshotRef.current;
    const contractStatus = league.gmContract?.status;
    if (prev && prev.userTeamId === league.userTeamId && prev.season === league.season) {
      if (prev.phase === 'REGULAR' && league.phase === 'PLAYOFFS') {
        trackEvent('milestone', { milestone: 'playoffs_reached', season: league.season });
      } else if (prev.phase === 'PLAYOFFS' && league.phase === 'LOTTERY') {
        trackEvent('milestone', { milestone: 'season_end', season: league.season });
      }
      if (
        prev.contractStatus === 'active' &&
        (contractStatus === 'won' || contractStatus === 'failed') &&
        league.gmContract
      ) {
        trackEvent('gm_contract_end', {
          status: contractStatus,
          target: league.gmContract.target,
        });
      }
    }
    prevSnapshotRef.current = {
      userTeamId: league.userTeamId,
      season: league.season,
      phase: league.phase,
      contractStatus,
    };
  }, [league]);

  useEffect(() => {
    if (!league) return;
    const saved = saveLeague(league);
    if (!saved) {
      setToast(
        lang === 'pt-BR'
          ? 'Aviso: espaço local cheio — exporte seu save (botão Download) para não perder progresso.'
          : 'Warning: local storage full — export your save (Download button) to keep progress.',
      );
    }
  }, [league, lang]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(id);
  }, [toast]);

  const userTeam = useMemo(() => league?.teams.find((tm) => tm.id === league.userTeamId), [league]);
  const userRoster = useMemo(() => (league ? getTeamRoster(league.players, league.userTeamId) : []), [league]);
  const userPayroll = useMemo(() => (league ? calcTeamPayroll(league.players, league.userTeamId) : 0), [league]);
  const freeAgents = useMemo(
    () => (league ? league.players.filter((p) => p.teamId === null).sort((a, b) => b.ovr - a.ovr) : []),
    [league],
  );
  const nextGame = useMemo(() => {
    if (!league || league.phase !== 'REGULAR') return null;
    return (
      league.schedule.find(
        (g) =>
          g.round === league.round &&
          !g.played &&
          (g.homeTeamId === league.userTeamId || g.awayTeamId === league.userTeamId),
      ) ?? null
    );
  }, [league]);

  const mutateLeague = (fn: (draft: LeagueState) => void) => {
    setLeague((prev) => {
      if (!prev) return prev;
      const clone: LeagueState = structuredClone(prev);
      fn(clone);
      return clone;
    });
  };

  const toggleLanguage = () => {
    const next: Language = lang === 'pt-BR' ? 'en' : 'pt-BR';
    setLangChoice(next);
    if (league) mutateLeague((draft) => { draft.language = next; });
  };

  const handleStartNewLeague = (teamId: string) => {
    setLeague(createNewLeague(() => Math.random(), teamId, langChoice));
    setTab('hub');
  };

  const handleResetLeague = () => {
    if (window.confirm(tr.actions.resetConfirm)) {
      localStorage.removeItem('hardwood_coach_save_v1');
      clearLiveMatch();
      setLeague(null);
      setLiveSession(null);
      setBoxModal(null);
    }
  };

  const handleExportSave = () => {
    if (!league) return;
    const blob = new Blob([JSON.stringify(league, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hardwood-coach-s${league.season}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setToast(tr.misc.saveExported);
  };

  const handleReplaceLeague = (next: LeagueState) => {
    clearLiveMatch();
    setLiveSession(null);
    setBoxModal(null);
    setSelectedPlayer(null);
    setLeague(next);
  };

  const handleImportSave = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as LeagueState;
        if (
          !parsed ||
          !Array.isArray(parsed.teams) ||
          parsed.teams.length === 0 ||
          !Array.isArray(parsed.players) ||
          parsed.players.length === 0 ||
          !Array.isArray(parsed.schedule) ||
          !Array.isArray(parsed.picks) ||
          typeof parsed.userTeamId !== 'string' ||
          !parsed.teams.some((tm) => tm.id === parsed.userTeamId)
        ) {
          setToast(tr.misc.saveInvalid);
          return;
        }
        handleReplaceLeague(migrateLeagueSave(parsed));
        setLangChoice(parsed.language ?? 'pt-BR');
        setToast(tr.misc.saveImported);
      } catch {
        setToast(tr.misc.saveInvalid);
      }
    };
    reader.readAsText(file);
  };

  const handlePlayLive = () => {
    if (!league || !nextGame) return;
    trackFirstAction('live_match');
    const home = league.teams.find((tm) => tm.id === nextGame.homeTeamId)!;
    const away = league.teams.find((tm) => tm.id === nextGame.awayTeamId)!;
    setLiveSession(
      createLiveMatch(
        nextGame.id,
        home,
        getTeamRoster(league.players, home.id),
        away,
        getTeamRoster(league.players, away.id),
        home.id === league.userTeamId ? (league.facilities?.arena ?? 1) : 1,
      ),
    );
  };

  const handlePlayLivePlayoff = (seriesId: string) => {
    if (!league || league.phase !== 'PLAYOFFS') return;
    const series = league.playoffs.find((s) => s.id === seriesId && !s.winnerId);
    if (!series) return;
    trackFirstAction('live_match');
    const gameNum = series.topWins + series.bottomWins + 1;
    const topHome = gameNum === 1 || gameNum === 2 || gameNum === 5 || gameNum === 7;
    const homeId = topHome ? series.topSeedId : series.bottomSeedId;
    const awayId = topHome ? series.bottomSeedId : series.topSeedId;
    const home = league.teams.find((tm) => tm.id === homeId)!;
    const away = league.teams.find((tm) => tm.id === awayId)!;
    setLiveSession(
      createLiveMatch(
        `${series.id}_g${gameNum}`,
        home,
        getTeamRoster(league.players, home.id),
        away,
        getTeamRoster(league.players, away.id),
        home.id === league.userTeamId ? (league.facilities?.arena ?? 1) : 1,
        series.id,
      ),
    );
  };

  const handleSyncLiveTactics = (nextTactics: TeamTactics) => {
    mutateLeague((draft) => {
      const tm = draft.teams.find((x) => x.id === draft.userTeamId);
      if (tm) tm.tactics = nextTactics;
    });
  };

  const liveCommittedGameIdRef = useRef<string | null>(null);

  const commitLiveResult = (box: BoxScore) => {
    if (liveCommittedGameIdRef.current === box.gameId) return;
    liveCommittedGameIdRef.current = box.gameId;
    const seriesId = liveSession?.playoffSeriesId;
    mutateLeague((draft) => {
      if (seriesId && draft.phase === 'PLAYOFFS') {
        const curRound = draft.playoffs.find((s) => s.id === seriesId)?.round;
        let res = simulatePlayoffGame(draft, () => Math.random(), seriesId, box);
        if (curRound) {
          for (const other of draft.playoffs.filter((o) => o.round === curRound && o.id !== seriesId && !o.winnerId)) {
            res = simulatePlayoffGame(draft, () => Math.random(), other.id);
          }
        }
        if (res.phase === 'LOTTERY') playFanfare(muted);
      } else {
        simulateCurrentRound(draft, () => Math.random(), box);
      }
    });
  };

  const handleFinishLive = (box: BoxScore) => {
    commitLiveResult(box);
    setLiveSession(null);
    setBoxModal(box);
  };

  if (!league || !userTeam) {
    return (
      <TeamSelectScreen
        language={lang}
        onToggleLanguage={toggleLanguage}
        onSelectTeam={handleStartNewLeague}
      />
    );
  }

  const capPct = Math.min(100, (userPayroll / league.salaryCap) * 100);
  const navItems: { id: TabId; label: string; icon: typeof Flame }[] = [
    { id: 'hub', label: tr.tabs.hub, icon: Flame },
    { id: 'roster', label: tr.tabs.roster, icon: Users },
    { id: 'standings', label: tr.tabs.standings, icon: BarChart3 },
    { id: 'trade', label: tr.tabs.trade, icon: ArrowLeftRight },
    { id: 'draft', label: tr.tabs.draft, icon: Sparkles },
    { id: 'history', label: tr.tabs.history, icon: Trophy },
  ];

  return (
    <div className="min-h-screen bg-[#090b10] text-zinc-100 pb-20 sm:pb-6">
      <header className="arena-header-bg border-b border-[#232a38] sticky top-0 z-30 backdrop-blur">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <TeamLogo team={userTeam} size="sm" />
            <div className="min-w-0">
              <div className="font-display text-lg sm:text-xl font-extrabold tracking-wide text-white leading-none truncate">
                {userTeam.city} {userTeam.name}
              </div>
              <div className="text-[10px] font-mono text-zinc-400 tabular-nums mt-0.5">
                S{league.season} • {tr.phase[league.phase]}
                {league.phase === 'REGULAR' && ` • R${Math.min(league.round, REGULAR_SEASON_ROUNDS)}/${REGULAR_SEASON_ROUNDS}`}
                {' • '}
                <span className="text-amber-400">{userTeam.record.wins}-{userTeam.record.losses}</span>
              </div>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 text-[11px] font-mono tabular-nums">
            <span className="text-zinc-400">{tr.payroll}:</span>
            <span className={userPayroll > league.salaryCap ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'}>
              {formatMoney(userPayroll)}
            </span>
            <span className="text-zinc-600">/ {formatMoney(league.salaryCap)}</span>
            <div className="w-20 h-1.5 rounded-full bg-[#1a202d] overflow-hidden">
              <svg viewBox="0 0 100 6" className="w-full h-full block" preserveAspectRatio="none">
                <rect
                  x="0"
                  y="0"
                  width={capPct}
                  height="6"
                  fill={userPayroll > league.salaryCap ? '#ef4444' : '#f59e0b'}
                />
              </svg>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={toggleLanguage} className="px-2 py-1.5 rounded-lg bg-[#151a24] border border-[#232a38] text-[11px] font-mono text-zinc-200 hover:border-amber-500/50">
              {lang === 'pt-BR' ? 'PT' : 'EN'}
            </button>
            <button onClick={() => setMuted((m) => !m)} className="p-1.5 rounded-lg bg-[#151a24] border border-[#232a38] text-zinc-300 hover:text-amber-400">
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button onClick={handleExportSave} className="p-1.5 rounded-lg bg-[#151a24] border border-[#232a38] text-zinc-300 hover:text-amber-400" title={tr.actions.exportSave}>
              <Download className="w-4 h-4" />
            </button>
            <button onClick={() => fileInputRef.current?.click()} className="p-1.5 rounded-lg bg-[#151a24] border border-[#232a38] text-zinc-300 hover:text-amber-400" title={tr.actions.importSave}>
              <Upload className="w-4 h-4" />
            </button>
            <button onClick={handleResetLeague} className="p-1.5 rounded-lg bg-[#151a24] border border-[#232a38] text-zinc-400 hover:text-red-400" title={tr.actions.newLeague}>
              <RotateCcw className="w-4 h-4" />
            </button>
            <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImportSave(f); e.target.value = ''; }} />
          </div>
        </div>

        <nav className="hidden sm:flex max-w-6xl mx-auto px-4 gap-1 border-t border-[#1b2230]">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition ${
                  tab === item.id ? 'border-amber-500 text-amber-400' : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
                {item.id === 'draft' && league.phase === 'DRAFT' && <span className="ml-1 w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-4 py-4">
        <Suspense fallback={<div className="led-panel rounded-2xl p-8 text-center font-mono text-xs text-zinc-400">Loading...</div>}>
          {tab === 'hub' && <ArenaTab league={league} userTeam={userTeam} nextGame={nextGame} language={lang} muted={muted} onMutate={mutateLeague} onPlayLive={handlePlayLive} onPlayLivePlayoff={handlePlayLivePlayoff} onOpenBox={setBoxModal} onGoDraft={() => setTab('draft')} onToast={setToast} />}
          {tab === 'roster' && <RosterTab league={league} userTeam={userTeam} userRoster={userRoster} userPayroll={userPayroll} freeAgents={freeAgents} language={lang} onMutate={mutateLeague} onSelectPlayer={setSelectedPlayer} onToast={setToast} />}
          {tab === 'standings' && <StandingsTab league={league} userTeam={userTeam} language={lang} onSelectPlayer={setSelectedPlayer} />}
          {tab === 'trade' && <TradeTab league={league} userTeam={userTeam} userRoster={userRoster} userPayroll={userPayroll} language={lang} onMutate={mutateLeague} onSelectPlayer={setSelectedPlayer} onToast={setToast} />}
          {tab === 'draft' && <DraftTab league={league} userTeam={userTeam} userRoster={userRoster} language={lang} onMutate={mutateLeague} onToast={setToast} />}
          {tab === 'history' && <HistoryTab league={league} language={lang} onReplaceLeague={handleReplaceLeague} onToast={setToast} />}
        </Suspense>
      </main>

      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0d1118]/95 backdrop-blur border-t border-[#232a38] grid grid-cols-6">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.id} onClick={() => setTab(item.id)} className={`py-2 flex flex-col items-center justify-center gap-0.5 text-[10px] ${tab === item.id ? 'text-amber-400' : 'text-zinc-500'}`}>
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <Suspense fallback={null}>
        {liveSession && <LiveMatchModal session={liveSession} userTeamId={userTeam.id} language={lang} muted={muted} onSyncTactics={handleSyncLiveTactics} onCommitFinished={(box) => { clearLiveMatch(); commitLiveResult(box); }} onFinish={(box) => { clearLiveMatch(); handleFinishLive(box); }} onCancel={() => { clearLiveMatch(); setLiveSession(null); }} />}
        {boxModal && <BoxScoreModal box={boxModal} teams={league.teams} language={lang} onClose={() => setBoxModal(null)} />}
        {selectedPlayer && <PlayerSheetModal player={selectedPlayer} allPlayers={league.players} teams={league.teams} language={lang} onClose={() => setSelectedPlayer(null)} />}
      </Suspense>
      {toast && <div className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-amber-500 text-black text-xs font-bold shadow-lg">{toast}</div>}
    </div>
  );
}
