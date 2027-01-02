import { useState } from 'react';
import { X, Trophy } from 'lucide-react';
import type { BoxScore, Language, Team, TeamBoxScore } from '../types/game';
import { t } from '../i18n';
import { formatClock, formatPct } from '../engine/playerUtils';
import { buildPostGameInsights } from '../engine/diagnosis';
import { TeamLogo } from './TeamLogo';
import { PlayerAvatar } from './PlayerAvatar';

interface BoxScoreModalProps {
  box: BoxScore;
  teams: Team[];
  language: Language;
  onClose: () => void;
}

export function BoxScoreModal({ box, teams, language, onClose }: BoxScoreModalProps) {
  const tr = t(language);
  const [view, setView] = useState<'box' | 'pbp'>('box');
  const [side, setSide] = useState<'home' | 'away'>('home');

  const homeTeam = teams.find((tm) => tm.id === box.home.teamId);
  const awayTeam = teams.find((tm) => tm.id === box.away.teamId);
  const activeBox: TeamBoxScore = side === 'home' ? box.home : box.away;
  const mvpIsHome = box.home.players.some((p) => p.playerId === box.mvpPlayerId);
  const mvpTeam = mvpIsHome ? homeTeam : awayTeam;
  const mvpLine = [...box.home.players, ...box.away.players].find((p) => p.playerId === box.mvpPlayerId);
  const insights = buildPostGameInsights(box);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="led-panel rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header Scoreboard */}
        <div className="p-4 border-b border-[#232a38] arena-header-bg flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {homeTeam && <TeamLogo team={homeTeam} size="md" />}
            <div>
              <div className="text-xs text-zinc-400">{homeTeam?.city}</div>
              <div className="font-display text-2xl font-bold tracking-wide text-white flex items-center gap-2">
                {box.home.abbr}
                <span className="font-mono text-3xl text-amber-400 led-glow-amber tabular-nums">{box.home.score}</span>
              </div>
            </div>
          </div>

          <div className="text-center px-2">
            <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">
              {tr.live.final}{box.overtimes > 0 ? ` • ${box.overtimes}${tr.live.ot}` : ''}
            </div>
            <div className="flex gap-1.5 mt-1 justify-center font-mono text-[10px] text-zinc-400 tabular-nums">
              {box.home.quarterScores.map((q, idx) => (
                <div key={idx} className="bg-[#151a24] px-1.5 py-0.5 rounded border border-[#232a38]">
                  <div className="text-[9px] text-zinc-500">{idx < 4 ? `Q${idx + 1}` : `OT${idx - 3}`}</div>
                  <div className="text-zinc-200">{q}-{box.away.quarterScores[idx]}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 flex-1 justify-end min-w-0">
            <div className="text-right">
              <div className="text-xs text-zinc-400">{awayTeam?.city}</div>
              <div className="font-display text-2xl font-bold tracking-wide text-white flex items-center gap-2 justify-end">
                <span className="font-mono text-3xl text-amber-400 led-glow-amber tabular-nums">{box.away.score}</span>
                {box.away.abbr}
              </div>
            </div>
            {awayTeam && <TeamLogo team={awayTeam} size="md" />}
          </div>

          <button
            onClick={onClose}
            className="ml-2 p-2 rounded-lg bg-[#151a24] hover:bg-[#1f2634] text-zinc-300 border border-[#232a38]"
            aria-label={tr.actions.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* MVP Banner & Tabs */}
        <div className="px-4 py-2.5 bg-[#0e1219] border-b border-[#232a38] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-amber-300">
            {mvpLine && (
              <PlayerAvatar
                player={{ id: mvpLine.playerId, name: mvpLine.name, pos: mvpLine.pos, ovr: 88 }}
                team={mvpTeam}
                size="xs"
              />
            )}
            <Trophy className="w-3.5 h-3.5" />
            <span className="font-semibold">{tr.live.mvp}:</span>
            <span className="text-white">{mvpLine?.name ?? '-'}</span>
            {mvpLine && (
              <span className="font-mono text-zinc-400 tabular-nums">
                ({mvpLine.pts}p / {mvpLine.reb}r / {mvpLine.ast}a)
              </span>
            )}
          </div>
          <div className="flex gap-1">
            <button
              onClick={() => setView('box')}
              className={`px-3 py-1 rounded-md text-xs font-medium ${view === 'box' ? 'bg-amber-500 text-black' : 'bg-[#151a24] text-zinc-300'}`}
            >
              {tr.live.boxScore}
            </button>
            <button
              onClick={() => setView('pbp')}
              className={`px-3 py-1 rounded-md text-xs font-medium ${view === 'pbp' ? 'bg-amber-500 text-black' : 'bg-[#151a24] text-zinc-300'}`}
            >
              {tr.live.playByPlay}
            </button>
          </div>
        </div>

        {/* Post-Game Tactical Diagnosis ("Why we won / lost") */}
        {insights.length > 0 && (
          <div className="px-4 py-2 bg-[#0b0f17] border-b border-[#232a38] flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-300">
            <span className="font-mono text-[10px] uppercase text-amber-400 shrink-0">
              {language === 'pt-BR' ? 'Por quê:' : 'Why:'}
            </span>
            {insights.map((ins) => (
              <span key={ins.key} className="truncate">• {ins.text[language]}</span>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="p-4 overflow-y-auto flex-1">
          {view === 'box' ? (
            <>
              <div className="flex gap-2 mb-3">
                <button
                  onClick={() => setSide('home')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${side === 'home' ? 'bg-[#1a2230] border-amber-500/60 text-amber-300' : 'bg-[#10141c] border-[#232a38] text-zinc-400'}`}
                >
                  {box.home.abbr} ({box.home.score}) • {formatPct(box.home.fgm, box.home.fga)} FG • {formatPct(box.home.tpm, box.home.tpa)} 3P
                </button>
                <button
                  onClick={() => setSide('away')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${side === 'away' ? 'bg-[#1a2230] border-amber-500/60 text-amber-300' : 'bg-[#10141c] border-[#232a38] text-zinc-400'}`}
                >
                  {box.away.abbr} ({box.away.score}) • {formatPct(box.away.fgm, box.away.fga)} FG • {formatPct(box.away.tpm, box.away.tpa)} 3P
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs tabular-nums">
                  <thead>
                    <tr className="text-zinc-500 border-b border-[#232a38] text-left">
                      <th className="py-2 pr-2">Player</th>
                      <th className="py-2 px-1.5">{tr.stats.pos}</th>
                      <th className="py-2 px-1.5 text-right">{tr.stats.min}</th>
                      <th className="py-2 px-1.5 text-right">{tr.stats.pts}</th>
                      <th className="py-2 px-1.5 text-right">{tr.stats.reb}</th>
                      <th className="py-2 px-1.5 text-right">{tr.stats.ast}</th>
                      <th className="py-2 px-1.5 text-right">{tr.stats.stl}</th>
                      <th className="py-2 px-1.5 text-right">{tr.stats.blk}</th>
                      <th className="py-2 px-1.5 text-right">{tr.stats.tov}</th>
                      <th className="py-2 px-1.5 text-right">FG</th>
                      <th className="py-2 px-1.5 text-right">3PT</th>
                      <th className="py-2 px-1.5 text-right">PF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...activeBox.players].sort((a, b) => b.minutes - a.minutes).map((p) => (
                      <tr key={p.playerId} className="border-b border-[#1a202c] hover:bg-[#151a24]">
                        <td className="py-2 pr-2 font-medium text-zinc-100 whitespace-nowrap">
                          {p.name}
                          {p.playerId === box.mvpPlayerId && (
                            <span className="ml-1.5 text-[10px] px-1 py-0.5 rounded bg-amber-500/20 text-amber-300">MVP</span>
                          )}
                          {p.fouledOut && (
                            <span className="ml-1.5 text-[10px] px-1 py-0.5 rounded bg-red-500/20 text-red-400">{tr.live.fouledOut}</span>
                          )}
                        </td>
                        <td className="py-2 px-1.5 text-zinc-400 font-mono">{p.pos}</td>
                        <td className="py-2 px-1.5 text-right text-zinc-400 font-mono">{p.minutes.toFixed(1)}</td>
                        <td className="py-2 px-1.5 text-right font-bold text-white font-mono">{p.pts}</td>
                        <td className="py-2 px-1.5 text-right text-zinc-200 font-mono">{p.reb}</td>
                        <td className="py-2 px-1.5 text-right text-zinc-200 font-mono">{p.ast}</td>
                        <td className="py-2 px-1.5 text-right text-zinc-400 font-mono">{p.stl}</td>
                        <td className="py-2 px-1.5 text-right text-zinc-400 font-mono">{p.blk}</td>
                        <td className="py-2 px-1.5 text-right text-zinc-400 font-mono">{p.tov}</td>
                        <td className="py-2 px-1.5 text-right text-zinc-400 font-mono">{p.fgm}-{p.fga}</td>
                        <td className="py-2 px-1.5 text-right text-zinc-400 font-mono">{p.tpm}-{p.tpa}</td>
                        <td className={`py-2 px-1.5 text-right font-mono ${p.pf >= 5 ? 'text-red-400' : 'text-zinc-500'}`}>{p.pf}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="space-y-1.5 max-h-[55vh] overflow-y-auto pr-1">
              {[...box.events].reverse().map((ev, i) => (
                <div
                  key={i}
                  className={`flex items-center justify-between gap-3 px-3 py-1.5 rounded-lg text-xs border ${
                    ev.type === 'BUZZER' || ev.type === 'RUN'
                      ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                      : ev.type === 'QUARTER_END' || ev.type === 'OT_START'
                      ? 'bg-[#1a2230] border-[#323c52] text-white font-semibold'
                      : 'bg-[#10141c] border-[#1c2330] text-zinc-300'
                  }`}
                >
                  <span className="font-mono text-[10px] text-zinc-500 shrink-0 tabular-nums">
                    {ev.quarter <= 4 ? `Q${ev.quarter}` : `OT${ev.quarter - 4}`} {formatClock(ev.clockSec)}
                  </span>
                  <span className="flex-1">{ev.text[language]}</span>
                  <span className="font-mono text-[11px] text-zinc-400 shrink-0 tabular-nums">
                    {ev.homeScore}-{ev.awayScore}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
