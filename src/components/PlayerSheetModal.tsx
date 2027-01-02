import { useState } from 'react';
import { X, ArrowLeftRight } from 'lucide-react';
import type { Language, Player, Team } from '../types/game';
import { t } from '../i18n';
import { formatMoney, formatPct } from '../engine/playerUtils';
import { PlayerAvatar } from './PlayerAvatar';
import { TraitBadge } from './TraitBadge';

interface PlayerSheetModalProps {
  player: Player;
  allPlayers: Player[];
  teams: Team[];
  language: Language;
  onClose: () => void;
}

const ATTR_KEYS: Array<{ key: keyof Player['attrs']; label: string }> = [
  { key: 'ins', label: 'INS' },
  { key: 'tpt', label: '3PT' },
  { key: 'ply', label: 'PLY' },
  { key: 'def', label: 'DEF' },
  { key: 'reb', label: 'REB' },
  { key: 'phy', label: 'PHY' },
];

export function PlayerSheetModal({
  player,
  allPlayers,
  teams,
  language,
  onClose,
}: PlayerSheetModalProps) {
  const tr = t(language);
  const [compareId, setCompareId] = useState<string>('');
  const comparePlayer = allPlayers.find((p) => p.id === compareId) ?? null;
  const team = teams.find((tm) => tm.id === player.teamId);

  const sg = Math.max(1, player.seasonStats.games);
  const cg = Math.max(1, player.careerStats.games);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="led-panel rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 arena-header-bg border-b border-[#232a38] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar player={player} team={team} size="lg" />
            <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                {player.pos}{player.secondaryPos ? `/${player.secondaryPos}` : ''}
              </span>
              <span className="text-xs font-mono text-zinc-400">
                {team ? `${team.city} ${team.name}` : 'Free Agent'} • {player.age}y
              </span>
            </div>
            <h2 className="font-display text-3xl font-extrabold text-white mt-0.5">{player.name}</h2>
            <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-2 mt-1">
              <span>{tr.tendencies[player.tendency]}</span>
              <TraitBadge trait={player.trait} language={language} />
              <span className="text-emerald-400 font-mono">{formatMoney(player.salary)} ({player.contractYears}y)</span>
            </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-center">
              <div className="text-[10px] font-mono text-zinc-500">OVR</div>
              <div className="font-mono text-3xl font-bold text-amber-400 led-glow-amber">{player.ovr}</div>
            </div>
            <div className="text-center">
              <div className="text-[10px] font-mono text-zinc-500">POT</div>
              <div className="font-mono text-xl font-bold text-emerald-400">{player.potential}</div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-[#151a24] border border-[#232a38] text-zinc-300 hover:text-white"
              aria-label={tr.actions.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* Compare Selector */}
          <div className="flex items-center gap-2 bg-[#0e1219] border border-[#232a38] rounded-xl p-2.5">
            <ArrowLeftRight className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs text-zinc-400 shrink-0">
              {language === 'pt-BR' ? 'Comparar:' : 'Compare:'}
            </span>
            <select
              value={compareId}
              onChange={(e) => setCompareId(e.target.value)}
              className="flex-1 bg-[#151a24] border border-[#232a38] rounded-lg px-2 py-1 text-xs text-white"
            >
              <option value="">{language === 'pt-BR' ? 'Nenhum' : 'None'}</option>
              {[...allPlayers]
                .filter((p) => p.id !== player.id)
                .sort((a, b) => b.ovr - a.ovr)
                .slice(0, 60)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.pos} • OVR {p.ovr})
                  </option>
                ))}
            </select>
          </div>

          {/* Attributes Bars (with optional side-by-side compare) */}
          <div className="space-y-2">
            {ATTR_KEYS.map(({ key, label }) => {
              const v1 = player.attrs[key];
              const v2 = comparePlayer?.attrs[key];
              const diff = v2 !== undefined ? v1 - v2 : 0;
              return (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-zinc-400 w-10">{label}</span>
                    <span className="text-white font-bold">{v1}</span>
                    {v2 !== undefined && (
                      <span className={`ml-auto text-[11px] ${diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-red-400' : 'text-zinc-500'}`}>
                        {diff > 0 ? `+${diff}` : diff} vs {v2}
                      </span>
                    )}
                  </div>
                  <div className="h-2 rounded-full bg-[#1a202d] overflow-hidden">
                    <svg viewBox="0 0 100 4" className="w-full h-full block" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id={`attr-grad-${key}`} x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#d97706" />
                          <stop offset="100%" stopColor="#fbbf24" />
                        </linearGradient>
                      </defs>
                      <rect x="0" y="0" width={v1} height="4" rx="2" fill={`url(#attr-grad-${key})`} />
                      {v2 !== undefined && (
                        <rect x={Math.min(99, v2)} y="0" width="0.8" height="4" fill="#34d399" />
                      )}
                    </svg>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Season & Career Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[#10141c] border border-[#232a38] rounded-xl p-3">
              <div className="text-[10px] font-mono uppercase text-amber-400 mb-2">
                {language === 'pt-BR' ? 'Temporada Atual' : 'Current Season'} ({player.seasonStats.games} GP)
              </div>
              <div className="grid grid-cols-4 gap-2 text-center font-mono tabular-nums text-xs">
                <div><div className="text-[9px] text-zinc-500">PPG</div><div className="font-bold text-white">{player.seasonStats.games > 0 ? (player.seasonStats.pts / sg).toFixed(1) : '-'}</div></div>
                <div><div className="text-[9px] text-zinc-500">RPG</div><div className="font-bold text-zinc-200">{player.seasonStats.games > 0 ? (player.seasonStats.reb / sg).toFixed(1) : '-'}</div></div>
                <div><div className="text-[9px] text-zinc-500">APG</div><div className="font-bold text-zinc-200">{player.seasonStats.games > 0 ? (player.seasonStats.ast / sg).toFixed(1) : '-'}</div></div>
                <div><div className="text-[9px] text-zinc-500">3P%</div><div className="font-bold text-zinc-200">{player.seasonStats.tpa > 0 ? formatPct(player.seasonStats.tpm, player.seasonStats.tpa) : '-'}</div></div>
              </div>
            </div>

            <div className="bg-[#10141c] border border-[#232a38] rounded-xl p-3">
              <div className="text-[10px] font-mono uppercase text-emerald-400 mb-2">
                {language === 'pt-BR' ? 'Carreira Total' : 'Career Totals'} ({player.careerStats.games} GP)
              </div>
              <div className="grid grid-cols-4 gap-2 text-center font-mono tabular-nums text-xs">
                <div><div className="text-[9px] text-zinc-500">PTS</div><div className="font-bold text-white">{player.careerStats.pts}</div></div>
                <div><div className="text-[9px] text-zinc-500">REB</div><div className="font-bold text-zinc-200">{player.careerStats.reb}</div></div>
                <div><div className="text-[9px] text-zinc-500">AST</div><div className="font-bold text-zinc-200">{player.careerStats.ast}</div></div>
                <div><div className="text-[9px] text-zinc-500">TD</div><div className="font-bold text-amber-300">{player.careerStats.tripleDoubles}</div></div>
              </div>
              {player.careerStats.games > 0 && (
                <div className="mt-1.5 text-[10px] font-mono text-zinc-500 text-center">
                  {(player.careerStats.pts / cg).toFixed(1)} PPG / {(player.careerStats.reb / cg).toFixed(1)} RPG / {(player.careerStats.ast / cg).toFixed(1)} APG
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
