import { Award } from 'lucide-react';
import type { Language, LeagueState, Player, Team } from '../../types/game';
import { t } from '../../i18n';
import { getConferenceStandings } from '../../engine/leagueEngine';
import { TeamLogo } from '../TeamLogo';
import { PlayerAvatar } from '../PlayerAvatar';
import { TraitBadge } from '../TraitBadge';

interface StandingsTabProps {
  league: LeagueState;
  userTeam: Team;
  language: Language;
  onSelectPlayer: (p: Player) => void;
}

export function StandingsTab({ league, userTeam, language, onSelectPlayer }: StandingsTabProps) {
  const tr = t(language);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {(['East', 'West'] as const).map((conf) => (
          <div key={conf} className="led-panel rounded-2xl p-4 overflow-x-auto">
            <h2 className="font-display text-xl font-bold text-amber-400 mb-3">
              {conf === 'East' ? tr.east : tr.west}
            </h2>
            <table className="w-full text-xs tabular-nums">
              <thead>
                <tr className="text-zinc-500 border-b border-[#232a38] text-left">
                  <th className="py-1.5">#</th>
                  <th className="py-1.5">Team</th>
                  <th className="py-1.5 text-right">{tr.stats.wins}</th>
                  <th className="py-1.5 text-right">{tr.stats.losses}</th>
                  <th className="py-1.5 text-right">{tr.stats.pct}</th>
                  <th className="py-1.5 text-right">{tr.stats.diff}</th>
                  <th className="py-1.5 text-right">{tr.stats.streak}</th>
                </tr>
              </thead>
              <tbody>
                {getConferenceStandings(league.teams, conf).map((tm, idx) => {
                  const gp = tm.record.wins + tm.record.losses;
                  const diff = tm.record.ptsFor - tm.record.ptsAgainst;
                  return (
                    <tr
                      key={tm.id}
                      className={`border-b border-[#1a202d] ${tm.id === userTeam.id ? 'bg-amber-500/10' : ''} ${idx === 3 ? 'border-b-amber-500/40' : ''}`}
                    >
                      <td className="py-2 font-mono text-zinc-500">{idx + 1}</td>
                      <td className="py-2 flex items-center gap-2 font-semibold text-white">
                        <TeamLogo team={tm} size="sm" />
                        {tm.city} {tm.name}
                      </td>
                      <td className="py-2 text-right font-mono text-white font-bold">{tm.record.wins}</td>
                      <td className="py-2 text-right font-mono text-zinc-400">{tm.record.losses}</td>
                      <td className="py-2 text-right font-mono text-zinc-300">
                        {gp > 0 ? (tm.record.wins / gp).toFixed(3) : '.000'}
                      </td>
                      <td className={`py-2 text-right font-mono ${diff >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {diff > 0 ? `+${diff}` : diff}
                      </td>
                      <td className={`py-2 text-right font-mono ${tm.record.streak > 0 ? 'text-emerald-400' : tm.record.streak < 0 ? 'text-red-400' : 'text-zinc-500'}`}>
                        {tm.record.streak > 0 ? `W${tm.record.streak}` : tm.record.streak < 0 ? `L${Math.abs(tm.record.streak)}` : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      <div className="led-panel rounded-2xl p-4">
        <h3 className="font-display text-lg font-bold text-white mb-3 flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-400" />
          Top 8 Scorers (PPG)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {[...league.players]
            .filter((p) => p.seasonStats.games > 0)
            .sort((a, b) => b.seasonStats.pts / b.seasonStats.games - a.seasonStats.pts / a.seasonStats.games)
            .slice(0, 8)
            .map((p, idx) => {
              const tm = league.teams.find((x) => x.id === p.teamId);
              const g = p.seasonStats.games;
              return (
                <button
                  key={p.id}
                  onClick={() => onSelectPlayer(p)}
                  className="bg-[#10141c] border border-[#232a38] hover:border-amber-500/50 transition rounded-xl p-2.5 flex items-center justify-between gap-2.5 text-left"
                >
                  <PlayerAvatar player={p} team={tm} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">
                      <span className="font-mono text-zinc-500 mr-1">#{idx + 1}</span>
                      {p.name}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                      <span>{tm?.abbr ?? 'FA'} • {p.pos} • {(p.seasonStats.reb / g).toFixed(1)}r / {(p.seasonStats.ast / g).toFixed(1)}a</span>
                      <TraitBadge trait={p.trait} language={language} compact />
                    </div>
                  </div>
                  <div className="font-mono text-base font-bold text-amber-400 tabular-nums shrink-0">
                    {(p.seasonStats.pts / g).toFixed(1)}
                  </div>
                </button>
              );
            })}
        </div>
      </div>
    </div>
  );
}
