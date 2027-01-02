import type { Language } from '../../types/game';
import { t } from '../../i18n';
import type { LiveMatchSession, LiveTeamState } from '../../engine/matchEngine';
import { formatClock } from '../../engine/playerUtils';
import { PlayerAvatar } from '../PlayerAvatar';
import { TraitBadge } from '../TraitBadge';

interface LiveBenchAndPlayByPlayProps {
  session: LiveMatchSession;
  userState: LiveTeamState;
  selectedBenchId: string | null;
  language: Language;
  onSelectBench: (playerId: string | null) => void;
  onSwapOnCourt: (onCourtPlayerId: string) => void;
}

export function LiveBenchAndPlayByPlay({
  session,
  userState,
  selectedBenchId,
  language,
  onSelectBench,
  onSwapOnCourt,
}: LiveBenchAndPlayByPlayProps) {
  const tr = t(language);

  return (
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
                onClick={() => onSwapOnCourt(p.player.id)}
                className={`w-full text-left px-3 py-1.5 rounded-lg border text-xs flex items-center justify-between gap-2 transition ${
                  selectedBenchId
                    ? 'bg-amber-500/10 border-amber-500/50 hover:bg-amber-500/20 cursor-pointer'
                    : 'bg-[#151a24] border-[#232a38]'
                }`}
              >
                <div className="min-w-0 flex items-center gap-1.5">
                  <PlayerAvatar player={p.player} team={userState.team} size="xs" />
                  <span className="font-mono text-[10px] text-amber-400">{p.slotPos}</span>
                  <span className="font-semibold text-white truncate">{p.player.name}</span>
                  <span className="font-mono text-[10px] text-zinc-500">{p.player.ovr}</span>
                  <TraitBadge trait={p.player.trait} language={language} compact />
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
                onClick={() => onSelectBench(selectedBenchId === p.player.id ? null : p.player.id)}
                className={`w-full text-left px-3 py-1.5 rounded-lg border text-xs flex items-center justify-between gap-2 transition ${
                  selectedBenchId === p.player.id
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-100'
                    : p.line.fouledOut
                    ? 'bg-[#0e1118] border-[#1c222e] opacity-40 cursor-not-allowed'
                    : 'bg-[#10141c] border-[#232a38] hover:border-zinc-500'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <PlayerAvatar player={p.player} team={userState.team} size="xs" />
                  <span className="font-mono text-[10px] text-zinc-400">{p.player.pos}</span>
                  <span className="text-zinc-200 truncate">{p.player.name}</span>
                  <span className="font-mono text-[10px] text-zinc-500">{p.player.ovr}</span>
                  <TraitBadge trait={p.player.trait} language={language} compact />
                  {p.line.fouledOut && <span className="text-[10px] text-red-400">{tr.live.fouledOut}</span>}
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
                ? 'Clique em "Ao Vivo" para acompanhar ou cante uma jogada na lateral.'
                : 'Click "Watch Live" to stream or call a play from the sideline.'}
            </div>
          ) : (
            [...session.events].reverse().slice(0, 60).map((ev, i) => (
              <div
                key={i}
                className={`flex items-start justify-between gap-2 px-2.5 py-1.5 rounded text-xs border ${
                  ev.type === 'DUNK'
                    ? 'bg-orange-500/15 border-orange-500/50 text-orange-200 font-semibold'
                    : ev.type === 'BUZZER' || ev.type === 'RUN'
                    ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                    : ev.type === 'BLOCK' || ev.type === 'STEAL'
                    ? 'bg-cyan-500/10 border-cyan-500/35 text-cyan-200'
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
  );
}
