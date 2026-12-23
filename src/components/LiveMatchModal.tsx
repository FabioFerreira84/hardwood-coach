import { useState } from 'react';
import { Flame, Pause, Play, RefreshCw, Shield, X } from 'lucide-react';
import type { BoxScore, DefensiveScheme, Language, OffensiveFocus } from '../types/game';
import { t } from '../i18n';
import {
  callTimeout,
  finalizeLiveMatch,
  setLiveAutoSubs,
  setLiveTactics,
  stepLiveQuarter,
  substituteLivePlayer,
  type LiveMatchSession,
} from '../engine/matchEngine';
import { formatClock } from '../engine/playerUtils';
import { playBuzzer, playCrowdPop, playSqueak, playSwish, playWhistle } from '../utils/sound';
import { TeamLogo } from './TeamLogo';
import { LiveCourtView } from './LiveCourtView';

interface LiveMatchModalProps {
  session: LiveMatchSession;
  userTeamId: string;
  language: Language;
  muted: boolean;
  onFinish: (box: BoxScore) => void;
  onCancel: () => void;
}

export function LiveMatchModal({
  session,
  userTeamId,
  language,
  muted,
  onFinish,
  onCancel,
}: LiveMatchModalProps) {
  const tr = t(language);
  const [, setTick] = useState(0);
  const [selectedBenchId, setSelectedBenchId] = useState<string | null>(null);
  const [timeoutOpen, setTimeoutOpen] = useState(false);
  const forceUpdate = () => setTick((v) => v + 1);

  const userSide: 'home' | 'away' = session.home.team.id === userTeamId ? 'home' : 'away';
  const userState = userSide === 'home' ? session.home : session.away;
  const rivalState = userSide === 'home' ? session.away : session.home;

  const handleNextQuarter = () => {
    if (session.finished) {
      onFinish(finalizeLiveMatch(session));
      return;
    }
    setTimeoutOpen(false);
    stepLiveQuarter(() => Math.random(), session);
    if (session.finished) {
      playBuzzer(muted);
      playCrowdPop(muted);
    } else if (session.home.runPoints >= 6 || session.away.runPoints >= 6) {
      playSwish(muted);
      playCrowdPop(muted);
    } else {
      playSwish(muted);
    }
    forceUpdate();
  };

  const handleSimRest = () => {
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
    if (callTimeout(session, userSide)) {
      playWhistle(muted);
      setTimeoutOpen(true);
      forceUpdate();
    }
  };

  const handleToggleAutoSubs = () => {
    setLiveAutoSubs(session, userSide, !userState.autoSubs);
    forceUpdate();
  };

  const handleCourtClick = (onCourtPlayerId: string) => {
    if (!selectedBenchId) return;
    if (substituteLivePlayer(session, userSide, onCourtPlayerId, selectedBenchId)) {
      playSqueak(muted);
      playWhistle(muted);
      setSelectedBenchId(null);
      forceUpdate();
    }
  };

  const hotSide =
    session.home.runPoints >= 6
      ? session.home
      : session.away.runPoints >= 6
      ? session.away
      : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="led-panel rounded-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Arena LED Scoreboard */}
        <div className="p-3 sm:p-4 border-b border-[#232a38] arena-header-bg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
              <TeamLogo team={session.home.team} size="md" />
              <div className="min-w-0">
                <div className="text-[10px] text-zinc-400 truncate hidden sm:block">{session.home.team.city}</div>
                <div className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-wide">
                  {session.home.team.abbr}
                </div>
              </div>
              <div className="font-mono text-3xl sm:text-5xl font-bold text-amber-400 led-glow-amber tabular-nums ml-auto">
                {session.home.score}
              </div>
            </div>

            <div className="px-2 sm:px-3 text-center">
              <div className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#151a24] border border-[#2a3345] text-emerald-400">
                {session.finished
                  ? tr.live.final
                  : session.quarter <= 4
                  ? `${tr.live.quarter}${session.quarter}`
                  : `${tr.live.ot}${session.quarter - 4}`}
              </div>
              <div className="text-[10px] font-mono text-zinc-500 mt-0.5 tabular-nums">
                {session.home.quarterScores.map((q, i) => `${q}-${session.away.quarterScores[i]}`).join(' | ') || '0-0'}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
              <div className="font-mono text-3xl sm:text-5xl font-bold text-amber-400 led-glow-amber tabular-nums mr-auto">
                {session.away.score}
              </div>
              <div className="text-right min-w-0">
                <div className="text-[10px] text-zinc-400 truncate hidden sm:block">{session.away.team.city}</div>
                <div className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-wide">
                  {session.away.team.abbr}
                </div>
              </div>
              <TeamLogo team={session.away.team} size="md" />
            </div>

            <button
              onClick={onCancel}
              className="ml-1 p-1.5 rounded-lg bg-[#151a24] hover:bg-[#1f2634] text-zinc-400 border border-[#232a38]"
              aria-label={tr.actions.close}
            >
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

        {/* Action Bar */}
        <div className="px-3 sm:px-4 py-2 bg-[#0e1219] border-b border-[#232a38] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs text-zinc-400">
            <span>
              {tr.live.timeouts}: <span className="font-mono text-amber-400 font-bold">{userState.timeoutsLeft}</span>
              <span className="mx-1.5 text-zinc-700">|</span>
              {rivalState.team.abbr}: <span className="font-mono text-zinc-300">{rivalState.timeoutsLeft}</span>
            </span>
            {!session.finished && (
              <button
                onClick={handleToggleAutoSubs}
                className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border transition ${
                  userState.autoSubs
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#151a24] border-[#2d384d] text-zinc-400'
                }`}
              >
                Auto-Subs: {userState.autoSubs ? 'ON' : 'OFF'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {!session.finished ? (
              <>
                <button
                  onClick={handleTimeout}
                  disabled={userState.timeoutsLeft <= 0}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1a2230] hover:bg-[#232e42] disabled:opacity-40 text-amber-300 border border-amber-500/40 flex items-center gap-1.5"
                >
                  <Pause className="w-3.5 h-3.5" />
                  {tr.actions.timeout} ({userState.timeoutsLeft})
                </button>
                <button
                  onClick={handleNextQuarter}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  {tr.actions.nextQuarter}
                </button>
                <button
                  onClick={handleSimRest}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#151a24] hover:bg-[#1f2634] text-zinc-300 border border-[#232a38] flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {tr.actions.simRest}
                </button>
              </>
            ) : (
              <button
                onClick={() => onFinish(finalizeLiveMatch(session))}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-black"
              >
                {tr.actions.close} & {tr.live.boxScore}
              </button>
            )}
          </div>
        </div>

        {/* Timeout Tactical Board (only appears when user actually calls a timeout) */}
        {timeoutOpen && !session.finished && (
          <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/40 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-200 font-semibold">
              <Shield className="w-4 h-4 text-amber-400" />
              {language === 'pt-BR' ? 'Ajuste no Tempo:' : 'Timeout Adjustment:'}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={userState.team.tactics.defense}
                onChange={(e) => {
                  setLiveTactics(session, userSide, { defense: e.target.value as DefensiveScheme });
                  forceUpdate();
                }}
                className="bg-[#0e1219] border border-amber-500/40 rounded px-2 py-1 text-xs text-white"
              >
                {(['ManToMan', 'Zone', 'Switch', 'Drop'] as const).map((v) => (
                  <option key={v} value={v}>{tr.tactics.defense}: {tr.tactics[v]}</option>
                ))}
              </select>
              <select
                value={userState.team.tactics.offense}
                onChange={(e) => {
                  setLiveTactics(session, userSide, { offense: e.target.value as OffensiveFocus });
                  forceUpdate();
                }}
                className="bg-[#0e1219] border border-amber-500/40 rounded px-2 py-1 text-xs text-white"
              >
                {(['Balanced', 'Perimeter', 'Paint', 'Iso'] as const).map((v) => (
                  <option key={v} value={v}>{tr.tactics.offense}: {tr.tactics[v]}</option>
                ))}
              </select>
              <button
                onClick={handleNextQuarter}
                className="px-3 py-1 rounded bg-amber-500 text-black font-bold text-xs"
              >
                {language === 'pt-BR' ? 'Aplicar & Jogar' : 'Apply & Resume'}
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 space-y-3">
          {/* Live Visual Court */}
          <LiveCourtView session={session} language={language} />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="text-[11px] text-zinc-400">{tr.live.swapHint}</div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400 mb-1.5">
                  {tr.live.onCourt} ({userState.team.abbr})
                </div>
                <div className="space-y-1">
                  {userState.players.filter((p) => p.onCourt).map((p) => (
                    <button
                      key={p.player.id}
                      onClick={() => handleCourtClick(p.player.id)}
                      className={`w-full text-left px-3 py-1.5 rounded-lg border text-xs flex items-center justify-between gap-2 transition ${
                        selectedBenchId
                          ? 'bg-amber-500/10 border-amber-500/50 hover:bg-amber-500/20 cursor-pointer'
                          : 'bg-[#151a24] border-[#232a38]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] text-amber-400 mr-1.5">{p.player.pos}</span>
                        <span className="font-semibold text-white">{p.player.name}</span>
                        <span className="ml-1.5 font-mono text-[10px] text-zinc-500">{p.player.ovr}</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                        <span className="text-white font-bold">{p.line.pts}p</span>
                        <span className="text-zinc-400">{p.line.reb}r {p.line.ast}a</span>
                        <span className={`px-1 rounded ${p.line.pf >= 4 ? 'bg-red-500/20 text-red-400' : 'text-zinc-500'}`}>
                          {p.line.pf}F
                        </span>
                        <span className={`w-9 text-right ${p.stamina < 40 ? 'text-red-400' : p.stamina < 65 ? 'text-amber-400' : 'text-emerald-400'}`}>
                          {Math.round(p.stamina)}%
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  {tr.live.bench}
                </div>
                <div className="space-y-1">
                  {userState.players.filter((p) => !p.onCourt).map((p) => (
                    <button
                      key={p.player.id}
                      disabled={p.line.fouledOut}
                      onClick={() => setSelectedBenchId(selectedBenchId === p.player.id ? null : p.player.id)}
                      className={`w-full text-left px-3 py-1.5 rounded-lg border text-xs flex items-center justify-between gap-2 transition ${
                        selectedBenchId === p.player.id
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-100'
                          : p.line.fouledOut
                          ? 'bg-[#0e1118] border-[#1c222e] opacity-40 cursor-not-allowed'
                          : 'bg-[#10141c] border-[#232a38] hover:border-zinc-500'
                      }`}
                    >
                      <div>
                        <span className="font-mono text-[10px] text-zinc-400 mr-1.5">{p.player.pos}</span>
                        <span className="text-zinc-200">{p.player.name}</span>
                        <span className="ml-1.5 font-mono text-[10px] text-zinc-500">{p.player.ovr}</span>
                        {p.line.fouledOut && <span className="ml-1.5 text-[10px] text-red-400">{tr.live.fouledOut}</span>}
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                        <span className="text-zinc-300">{p.line.pts}p</span>
                        <span className="text-emerald-400">{Math.round(p.stamina)}%</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col min-h-[220px]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                {tr.live.playByPlay}
              </div>
              <div className="flex-1 bg-[#0b0e14] border border-[#232a38] rounded-xl p-2.5 overflow-y-auto max-h-[300px] space-y-1.5">
                {session.events.length === 0 ? (
                  <div className="text-xs text-zinc-500 text-center py-8">
                    {language === 'pt-BR'
                      ? 'Clique em "Próximo Quarto" para começar a bola ao alto.'
                      : 'Click "Next Quarter" to tip off.'}
                  </div>
                ) : (
                  [...session.events].reverse().slice(0, 60).map((ev, i) => (
                    <div
                      key={i}
                      className={`flex items-start justify-between gap-2 px-2.5 py-1.5 rounded text-xs border ${
                        ev.type === 'BUZZER' || ev.type === 'RUN'
                          ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                          : ev.type === 'TIMEOUT' || ev.type === 'SUB'
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                          : ev.type === 'QUARTER_END' || ev.type === 'OT_START'
                          ? 'bg-[#1a2230] border-[#323c52] text-white font-semibold'
                          : 'bg-[#10141c] border-[#1a202d] text-zinc-300'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-zinc-500 shrink-0 tabular-nums mt-0.5">
                        Q{ev.quarter} {formatClock(ev.clockSec)}
                      </span>
                      <span className="flex-1">{ev.text[language]}</span>
                      <span className="font-mono text-[10px] text-zinc-400 shrink-0 tabular-nums mt-0.5">
                        {ev.homeScore}-{ev.awayScore}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
