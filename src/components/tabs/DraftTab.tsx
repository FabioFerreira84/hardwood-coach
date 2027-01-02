import type { Language, LeagueState, Player, Team } from '../../types/game';
import { t } from '../../i18n';
import {
  advanceToNextSeason,
  autoAdvanceAiDraftPicks,
  autoDraftRemaining,
  getFacilityUpgradeCost,
  pickDraftProspect,
  upgradeFacility,
} from '../../engine/leagueEngine';
import { formatMoney } from '../../engine/playerUtils';
import { evaluateCandidateFit } from '../../engine/chemistry';
import { PlayerAvatar } from '../PlayerAvatar';
import { TraitBadge } from '../TraitBadge';
import { TeamLogo } from '../TeamLogo';

interface DraftTabProps {
  league: LeagueState;
  userTeam: Team;
  userRoster: Player[];
  language: Language;
  onMutate: (fn: (draft: LeagueState) => void) => void;
  onToast: (msg: string) => void;
}

export function DraftTab({
  league,
  userTeam,
  userRoster,
  language,
  onMutate,
  onToast,
}: DraftTabProps) {
  const tr = t(language);

  return (
    <div className="space-y-4">
      <div className="led-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-amber-400">
            {tr.tabs.draft} — S{league.season}
          </h2>
          <div className="text-xs text-zinc-400 font-mono">
            {tr.misc.scouting}: Lvl {league.scoutingLevel}/5
            {league.phase === 'DRAFT' && ` • Pick #${league.draftPickIndex + 1}/${league.draftOrder.length}`}
          </div>
        </div>
        <div className="flex gap-2">
          {league.scoutingLevel < 5 && (() => {
            const cost = getFacilityUpgradeCost(league.scoutingLevel);
            const canUpgrade = (league.budget ?? 18) >= cost;
            return (
              <button
                disabled={!canUpgrade}
                onClick={() => onMutate((draft) => {
                  const res = upgradeFacility(draft, 'scouting');
                  if (res.ok) onToast(`${tr.misc.scouting} Lvl ${draft.scoutingLevel}`);
                  else if (res.reason === 'funds') {
                    onToast(language === 'pt-BR' ? 'Caixa insuficiente.' : 'Insufficient budget.');
                  }
                })}
                className="px-3 py-1.5 rounded-lg bg-[#1a2230] hover:bg-[#232e42] disabled:opacity-40 text-xs font-semibold text-amber-300 border border-amber-500/40"
              >
                {tr.misc.upgradeScout} ({formatMoney(cost)})
              </button>
            );
          })()}
          {league.phase === 'DRAFT' && (
            <button
              onClick={() => onMutate((draft) => { autoDraftRemaining(draft); })}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-black"
            >
              {tr.actions.autoDraft}
            </button>
          )}
          {league.phase === 'FREE_AGENCY' && (
            <button
              onClick={() => onMutate((draft) => { advanceToNextSeason(draft, () => Math.random()); })}
              className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-black"
            >
              {tr.actions.advanceSeason}
            </button>
          )}
        </div>
      </div>

      {league.phase === 'DRAFT' && league.draftOrder[league.draftPickIndex] === userTeam.id && (
        <div className="bg-emerald-500/15 border border-emerald-500/50 rounded-xl px-4 py-2.5 text-center text-sm font-bold text-emerald-300 animate-pulse">
          {tr.misc.draftYourPick} — Pick #{league.draftPickIndex + 1}
        </div>
      )}

      <div className="led-panel rounded-2xl p-4 overflow-x-auto">
        <table className="w-full text-xs tabular-nums">
          <thead>
            <tr className="text-zinc-500 border-b border-[#232a38] text-left">
              <th className="py-2">#</th>
              <th className="py-2 pr-2">Prospect</th>
              <th className="py-2 px-1.5">{tr.stats.pos}</th>
              <th className="py-2 px-1.5 text-right">{tr.stats.age}</th>
              <th className="py-2 px-1.5 text-right">OVR?</th>
              <th className="py-2 px-1.5 text-right">POT?</th>
              <th className="py-2 px-1.5 text-right">FIT</th>
              <th className="py-2 pl-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {league.draftClass.map((pr, idx) => {
              const draftedTeam = pr.draftedByTeamId
                ? league.teams.find((tm) => tm.id === pr.draftedByTeamId)
                : null;
              const userCanPick =
                league.phase === 'DRAFT' &&
                !pr.draftedByTeamId &&
                league.draftOrder[league.draftPickIndex] === userTeam.id;
              const fit = evaluateCandidateFit(pr, userRoster, userTeam.tactics, language);
              const fitClass =
                fit.color === 'emerald'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : fit.color === 'amber'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-[#1a202d] border-[#2d384d] text-zinc-400';

              return (
                <tr key={pr.id} className={`border-b border-[#1a202d] ${pr.draftedByTeamId ? 'opacity-45' : ''}`}>
                  <td className="py-2 font-mono text-zinc-500">{idx + 1}</td>
                  <td className="py-2 pr-2 font-semibold text-white">
                    <div className="flex items-center gap-2.5">
                      <PlayerAvatar player={pr} team={draftedTeam ?? undefined} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{pr.name}</span>
                          <TraitBadge trait={pr.trait} language={language} compact />
                        </div>
                        {fit.reasons[0] && !pr.draftedByTeamId && (
                          <div className="text-[10px] font-normal text-zinc-500">{fit.reasons[0]}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-2 px-1.5 font-mono text-zinc-300">{pr.pos}</td>
                  <td className="py-2 px-1.5 text-right font-mono text-zinc-400">{pr.age}</td>
                  <td className="py-2 px-1.5 text-right font-mono text-amber-300">
                    {pr.scoutedOvrMin}–{pr.scoutedOvrMax}
                  </td>
                  <td className="py-2 px-1.5 text-right font-mono text-emerald-300">
                    {pr.scoutedPotMin}–{pr.scoutedPotMax}
                  </td>
                  <td className="py-2 px-1.5 text-right">
                    <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] font-bold ${fitClass}`}>
                      {fit.score}%
                    </span>
                  </td>
                  <td className="py-2 pl-2 text-right">
                    {draftedTeam ? (
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-zinc-300">
                        <TeamLogo team={draftedTeam} size="sm" />
                        {draftedTeam.abbr}
                      </span>
                    ) : userCanPick ? (
                      <button
                        onClick={() => onMutate((draft) => {
                          pickDraftProspect(draft, pr.id, draft.userTeamId);
                          autoAdvanceAiDraftPicks(draft);
                        })}
                        className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-bold"
                      >
                        {tr.actions.draftPlayer}
                      </button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
