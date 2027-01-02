import { useEffect, useRef, useState } from 'react';
import { FastForward, Flame, Pause, Play, RefreshCw, X } from 'lucide-react';
import type { BoxScore, CustomPlay, Language, TeamTactics } from '../types/game';
import { t } from '../i18n';
import {
  callTimeout,
  clearLiveMatch,
  finalizeLiveMatch,
  saveLiveMatch,
  setLiveActivePlay,
  setLiveAtoPlay,
  setLiveAutoSubs,
  setLiveDoubleTeam,
  setLiveTactics,
  stepLivePossession,
  stepLiveQuarter,
  substituteLivePlayer,
  type LiveMatchSession,
} from '../engine/matchEngine';
import { applyQuickLineupPreset, getTeamPlaybook } from '../engine/match/playbook';
import { formatClock } from '../engine/playerUtils';
import { trackEvent } from '../engine/telemetry';
import { playBuzzer, playCrowdPop, playSqueak, playSwish, playWhistle } from '../utils/sound';
import { TeamLogo } from './TeamLogo';
import { LiveCourtView } from './LiveCourtView';
import { CoachSidelineBar } from './live/CoachSidelineBar';
import { TimeoutHuddlePanel } from './live/TimeoutHuddlePanel';
import { LiveBenchAndPlayByPlay } from './live/LiveBenchAndPlayByPlay';
import { PlayDesignerModal } from './PlayDesignerModal';

interface LiveMatchModalProps {
  session: LiveMatchSession;
  userTeamId: string;
  language: Language;
  muted: boolean;
  onSyncTactics?: (tactics: TeamTactics) => void;
  onCommitFinished?: (box: BoxScore) => void;
  onFinish: (box: BoxScore) => void;
  onCancel: () => void;
}

export function LiveMatchModal({
  session,
  userTeamId,
  language,
  muted,
  onSyncTactics,
  onCommitFinished,
  onFinish,
  onCancel,
}: LiveMatchModalProps) {
  const tr = t(language);
  const [, setTick] = useState(0);
  const [selectedBenchId, setSelectedBenchId] = useState<string | null>(null);
  const [timeoutOpen, setTimeoutOpen] = useState(false);
  const [designerOpen, setDesignerOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4>(2);
  const hitClutchRef = useRef(false);
  const clutchReportedRef = useRef(false);
  const committedBoxRef = useRef<BoxScore | null>(null);

  const userSide: 'home' | 'away' = session.home.team.id === userTeamId ? 'home' : 'away';
  const userState = userSide === 'home' ? session.home : session.away;
  const rivalState = userSide === 'home' ? session.away : session.home;

  const forceUpdate = () => {
    if (session.finished) clearLiveMatch();
    else saveLiveMatch(session);
    setTick((v) => v + 1);
  };

  const isClutchLive =
    !session.finished &&
    session.quarter >= 4 &&
    session.clockSec <= 120 &&
    Math.abs(session.home.score - session.away.score) <= 8;

  const baseDelayMs = speed === 1 ? 1550 : speed === 2 ? 940 : 430;
  const stepDelayMs = isClutchLive ? Math.round(baseDelayMs * 1.25) : baseDelayMs;

  useEffect(() => {
    if (isClutchLive) hitClutchRef.current = true;
    if (session.finished && hitClutchRef.current && !clutchReportedRef.current) {
      clutchReportedRef.current = true;
      trackEvent('clutch_finish', {
        homeScore: session.home.score,
        awayScore: session.away.score,
        quarter: session.quarter,
      });
    }
  });

  useEffect(() => {
    if (!isPlaying || session.finished || designerOpen) return;
    if (!session.quarterStarted && session.events.length === 0) {
      stepLivePossession(() => Math.random(), session);
      forceUpdate();
    }
    const timer = window.setInterval(() => {
      const prevEventsLen = session.events.length;
      const ended = stepLivePossession(() => Math.random(), session);
      const last = session.events.length > prevEventsLen ? session.events[session.events.length - 1] : null;
      if (ended) {
        setIsPlaying(false);
        if (session.finished) {
          playBuzzer(muted);
          playCrowdPop(muted);
        } else playWhistle(muted);
      } else if (last?.type === '3PT_MAKE' || last?.type === 'BUZZER' || last?.type === 'RUN') {
        playSwish(muted);
      } else if (last?.type === 'TIMEOUT') {
        playWhistle(muted);
      }
      forceUpdate();
    }, stepDelayMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, stepDelayMs, session, muted, designerOpen]);

  const ensureCommitted = (): BoxScore => {
    if (!committedBoxRef.current) {
      const box = finalizeLiveMatch(session);
      committedBoxRef.current = box;
      onSyncTactics?.(structuredClone(userState.team.tactics));
      onCommitFinished?.(box);
    }
    return committedBoxRef.current;
  };

  useEffect(() => {
    if (session.finished && !committedBoxRef.current) {
      ensureCommitted();
    }
  });

  const finishAndSync = () => {
    const box = ensureCommitted();
    onFinish(box);
  };

  const handleCloseClick = () => {
    if (session.finished) {
      finishAndSync();
      return;
    }
    if (session.events.length > 0) {
      const msg =
        language === 'pt-BR'
          ? 'Sair agora vai descartar esta partida em andamento. Deseja cancelar o jogo?'
          : 'Leaving now will discard this match in progress. Cancel the game?';
      if (!window.confirm(msg)) return;
    }
    onCancel();
  };

  const handleNextQuarter = () => {
    if (session.finished) {
      finishAndSync();
      return;
    }
    setIsPlaying(false);
    setTimeoutOpen(false);
    stepLiveQuarter(() => Math.random(), session);
    if (session.finished) {
      playBuzzer(muted);
      playCrowdPop(muted);
    } else if (session.home.runPoints >= 6 || session.away.runPoints >= 6) {
      playSwish(muted);
      playCrowdPop(muted);
    } else playSwish(muted);
    forceUpdate();
  };

  const handleSimRest = () => {
    setIsPlaying(false);
    setTimeoutOpen(false);
    let guard = 0;
    while (!session.finished && guard < 10) {
      stepLiveQuarter(() => Math.random(), session);
      guard++;
    }
    playBuzzer(muted);
    forceUpdate();
  };

  const handleTimeout = () => {
    setIsPlaying(false);
    if (callTimeout(session, userSide)) {
      playWhistle(muted);
      setTimeoutOpen(true);
      forceUpdate();
    }
  };

  const handleCourtSubClick = (onCourtPlayerId: string) => {
    if (!selectedBenchId) return;
    if (substituteLivePlayer(session, userSide, onCourtPlayerId, selectedBenchId)) {
      playSqueak(muted);
      playWhistle(muted);
      setSelectedBenchId(null);
      forceUpdate();
    }
  };

  const hotSide = session.home.runPoints >= 6 ? session.home : session.away.runPoints >= 6 ? session.away : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="led-panel rounded-2xl w-full max-w-4xl max-h-[95vh] flex flex-col overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-[#232a38] arena-header-bg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
              <TeamLogo team={session.home.team} size="md" />
              <div className="min-w-0">
                <div className="text-[10px] text-zinc-400 truncate hidden sm:block">{session.home.team.city}</div>
                <div className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-wide">{session.home.team.abbr}</div>
              </div>
              <div className="font-mono text-3xl sm:text-5xl font-bold text-amber-400 led-glow-amber tabular-nums ml-auto">{session.home.score}</div>
            </div>

            <div className="px-2 sm:px-3 text-center">
              <div className={`font-mono text-xs font-bold px-2 py-0.5 rounded border tabular-nums ${isClutchLive ? 'bg-red-500/20 border-red-500/60 text-red-300 animate-pulse' : 'bg-[#151a24] border-[#2a3345] text-emerald-400'}`}>
                {session.finished ? tr.live.final : session.quarter <= 4 ? `${tr.live.quarter}${session.quarter} ${formatClock(session.clockSec)}` : `${tr.live.ot}${session.quarter - 4} ${formatClock(session.clockSec)}`}
              </div>
              {isClutchLive && (
                <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/20 border border-red-400/70 text-[9px] font-mono font-extrabold text-red-300 tracking-widest uppercase animate-pulse">
                  <Flame className="w-2.5 h-2.5 text-red-300" />
                  CLUTCH TIME
                </div>
              )}
              <div className="text-[10px] font-mono text-zinc-500 mt-0.5 tabular-nums">
                {session.home.quarterScores.map((q, i) => `${q}-${session.away.quarterScores[i]}`).join(' | ') || '0-0'}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
              <div className="font-mono text-3xl sm:text-5xl font-bold text-amber-400 led-glow-amber tabular-nums mr-auto">{session.away.score}</div>
              <div className="text-right min-w-0">
                <div className="text-[10px] text-zinc-400 truncate hidden sm:block">{session.away.team.city}</div>
                <div className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-wide">{session.away.team.abbr}</div>
              </div>
              <TeamLogo team={session.away.team} size="md" />
            </div>

            <button onClick={handleCloseClick} className="ml-1 p-1.5 rounded-lg bg-[#151a24] hover:bg-[#1f2634] text-zinc-400 border border-[#232a38]" aria-label={tr.actions.close}>
              <X className="w-4 h-4" />
            </button>
          </div>

          {hotSide && !session.finished && (
            <div className="mt-2 flex items-center justify-center gap-2 text-[11px] font-semibold text-orange-300 bg-orange-500/10 border border-orange-500/30 rounded-lg py-0.5">
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              {tr.live.runAlert}: {hotSide.team.abbr} {hotSide.runPoints}-0
            </div>
          )}
        </div>

        <div className="px-3 sm:px-4 py-2 bg-[#0e1219] border-b border-[#232a38] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs text-zinc-400">
            <span>
              {tr.live.timeouts}: <span className="font-mono text-amber-400 font-bold">{userState.timeoutsLeft}</span>
              <span className="mx-1.5 text-zinc-700">|</span>
              {rivalState.team.abbr}: <span className="font-mono text-zinc-300">{rivalState.timeoutsLeft}</span>
            </span>
            {!session.finished && (
              <button
                onClick={() => { setLiveAutoSubs(session, userSide, !userState.autoSubs); forceUpdate(); }}
                className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border transition ${userState.autoSubs ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-[#151a24] border-[#2d384d] text-zinc-400'}`}
              >
                Auto-Subs: {userState.autoSubs ? 'ON' : 'OFF'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {!session.finished ? (
              <>
                <button onClick={handleTimeout} disabled={userState.timeoutsLeft <= 0} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1a2230] hover:bg-[#232e42] disabled:opacity-40 text-amber-300 border border-amber-500/40 flex items-center gap-1.5">
                  <Pause className="w-3.5 h-3.5" />
                  {tr.actions.timeout} ({userState.timeoutsLeft})
                </button>
                <button onClick={() => { setTimeoutOpen(false); setIsPlaying((p) => !p); }} className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${isPlaying ? 'bg-emerald-500 hover:bg-emerald-400 text-black' : 'bg-amber-500 hover:bg-amber-400 text-black'}`}>
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isPlaying ? (language === 'pt-BR' ? 'Pausar' : 'Pause') : (language === 'pt-BR' ? 'Ao Vivo' : 'Watch Live')}
                </button>
                <div className="flex rounded-lg overflow-hidden border border-[#232a38] bg-[#151a24]" role="group">
                  {([1, 2, 4] as const).map((s) => (
                    <button key={s} onClick={() => setSpeed(s)} aria-pressed={speed === s} className={`px-2 py-1.5 font-mono text-[10px] font-bold transition ${speed === s ? 'bg-amber-500/25 text-amber-300' : 'text-zinc-400 hover:text-zinc-200'}`}>
                      {s}x
                    </button>
                  ))}
                </div>
                <button onClick={handleNextQuarter} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#151a24] hover:bg-[#1f2634] text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
                  <FastForward className="w-3.5 h-3.5" />
                  {tr.actions.nextQuarter}
                </button>
                <button onClick={handleSimRest} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#151a24] hover:bg-[#1f2634] text-zinc-300 border border-[#232a38] flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5" />
                  {tr.actions.simRest}
                </button>
              </>
            ) : (
              <button onClick={finishAndSync} className="px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-black">
                {tr.actions.close} & {tr.live.boxScore}
              </button>
            )}
          </div>
        </div>

        {timeoutOpen && !session.finished && (
          <TimeoutHuddlePanel
            session={session}
            userSide={userSide}
            language={language}
            onChangeTactics={(patch) => { setLiveTactics(session, userSide, patch); onSyncTactics?.(structuredClone(userState.team.tactics)); forceUpdate(); }}
            onArmAtoPlay={(play) => { setLiveAtoPlay(session, userSide, play); forceUpdate(); }}
            onSetDoubleTeam={(rivalId) => { setLiveDoubleTeam(session, userSide, rivalId); forceUpdate(); }}
            onOpenPlayDesigner={() => { setIsPlaying(false); setDesignerOpen(true); }}
            onQuickRotation={(mode) => { if (applyQuickLineupPreset(session, userSide, mode) > 0) { playSqueak(muted); forceUpdate(); } }}
            onResumeMatch={() => { setTimeoutOpen(false); setIsPlaying(true); }}
          />
        )}

        <div className="p-3 sm:p-4 overflow-y-auto flex-1 space-y-3">
          <LiveCourtView session={session} userSide={userSide} language={language} stepDurationMs={stepDelayMs} />
          <CoachSidelineBar
            session={session}
            userSide={userSide}
            language={language}
            onSelectActivePlay={(playId) => { setLiveActivePlay(session, userSide, playId); onSyncTactics?.(structuredClone(userState.team.tactics)); forceUpdate(); }}
            onChangeTactics={(patch) => { setLiveTactics(session, userSide, patch); onSyncTactics?.(structuredClone(userState.team.tactics)); forceUpdate(); }}
            onSetDoubleTeam={(rivalId) => { setLiveDoubleTeam(session, userSide, rivalId); forceUpdate(); }}
            onOpenPlayDesigner={() => { setIsPlaying(false); setDesignerOpen(true); }}
          />
          <LiveBenchAndPlayByPlay
            session={session}
            userState={userState}
            selectedBenchId={selectedBenchId}
            language={language}
            onSelectBench={setSelectedBenchId}
            onSwapOnCourt={handleCourtSubClick}
          />
        </div>
      </div>

      {designerOpen && (
        <PlayDesignerModal
          playbook={getTeamPlaybook(userState.team)}
          roster={userState.players.map((lp) => lp.player)}
          liveOnCourt={userState.players.filter((lp) => lp.onCourt)}
          rivalDefense={rivalState.team.tactics.defense}
          isTimeoutAtoMode={timeoutOpen}
          language={language}
          onSavePlaybook={(nextList: CustomPlay[], chosen: CustomPlay) => {
            setLiveTactics(session, userSide, { playbook: nextList, activePlayId: chosen.id });
            setLiveActivePlay(session, userSide, chosen.id);
            onSyncTactics?.(structuredClone(userState.team.tactics));
            setDesignerOpen(false);
            forceUpdate();
          }}
          onArmAto={(chosen: CustomPlay, nextList: CustomPlay[]) => {
            setLiveTactics(session, userSide, { playbook: nextList });
            setLiveAtoPlay(session, userSide, chosen);
            onSyncTactics?.(structuredClone(userState.team.tactics));
            setDesignerOpen(false);
            forceUpdate();
          }}
          onClose={() => setDesignerOpen(false)}
        />
      )}
    </div>
  );
}
