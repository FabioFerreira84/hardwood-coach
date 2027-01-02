import { FastForward, Play, Trophy } from 'lucide-react';
import type { Language, LeagueState, Team } from '../../types/game';
import { t } from '../../i18n';
import {
  simulateEntirePlayoffSeries,
  simulatePlayoffGame,
} from '../../engine/leagueEngine';
import { playFanfare } from '../../utils/sound';
import { TeamLogo } from '../TeamLogo';

interface PlayoffsBracketPanelProps {
  league: LeagueState;
  userTeam: Team;
  language: Language;
  muted: boolean;
  onMutate: (fn: (draft: LeagueState) => void) => void;
  onPlayLivePlayoff?: (seriesId: string) => void;
}

export function PlayoffsBracketPanel({
  league,
  userTeam,
  language,
  muted,
  onMutate,
  onPlayLivePlayoff,
}: PlayoffsBracketPanelProps) {
  const tr = t(language);
  const userActiveSeries = league.playoffs.find(
    (s) => !s.winnerId && (s.topSeedId === userTeam.id || s.bottomSeedId === userTeam.id),
  );
  const userEliminatedSeries = !userActiveSeries
    ? [...league.playoffs]
        .reverse()
        .find((s) => s.winnerId && s.winnerId !== userTeam.id && (s.topSeedId === userTeam.id || s.bottomSeedId === userTeam.id))
    : null;
  const madePlayoffs = league.playoffs.some((s) => s.topSeedId === userTeam.id || s.bottomSeedId === userTeam.id);

  const roundTitle = (r: 1 | 2 | 3) =>
    r === 3
      ? language === 'pt-BR' ? 'Finais da Liga (Bo7)' : 'League Finals (Bo7)'
      : r === 2
      ? language === 'pt-BR' ? 'Finais de Conferência (Bo5)' : 'Conference Finals (Bo5)'
      : language === 'pt-BR' ? 'Semifinais de Conferência (Bo5)' : 'Conference Semifinals (Bo5)';

  return (
    <div className="led-panel rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-bold text-amber-400 flex items-center gap-2">
            <Trophy className="w-5 h-5" />
            {tr.phase.PLAYOFFS} — S{league.season}
          </h2>
          <div className="text-xs text-zinc-400 mt-0.5">
            {userActiveSeries
              ? language === 'pt-BR'
                ? 'Sua franquia está viva! Clique em "Jogar ao Vivo" na sua série abaixo.'
                : 'Your franchise is alive! Click "Play Live" on your series below.'
              : userEliminatedSeries
              ? language === 'pt-BR'
                ? `${userTeam.city} ${userTeam.name} foi eliminado (${userEliminatedSeries.topWins}-${userEliminatedSeries.bottomWins}). Simule o restante do mata-mata.`
                : `${userTeam.city} ${userTeam.name} was eliminated (${userEliminatedSeries.topWins}-${userEliminatedSeries.bottomWins}). Simulate the remaining bracket.`
              : !madePlayoffs
              ? language === 'pt-BR'
                ? `${userTeam.city} ${userTeam.name} ficou fora do Top 4 da conferência. Simule os Playoffs para ir à Loteria.`
                : `${userTeam.city} ${userTeam.name} missed the Top 4 seed. Simulate Playoffs to enter the Lottery.`
              : language === 'pt-BR'
              ? 'Aguardando definição do chaveamento da outra conferência.'
              : 'Waiting for the other conference series to finish.'}
          </div>
        </div>

        <button
          onClick={() =>
            onMutate((draft) => {
              let guard = 0;
              while (draft.phase === 'PLAYOFFS' && guard < 25) {
                const open = draft.playoffs.find((x) => !x.winnerId);
                if (!open) break;
                simulateEntirePlayoffSeries(draft, () => Math.random(), open.id);
                guard++;
              }
              if ((draft.phase as LeagueState['phase']) === 'LOTTERY') playFanfare(muted);
            })
          }
          className="px-3.5 py-1.5 rounded-xl bg-[#1a2230] hover:bg-[#243044] border border-amber-500/40 text-xs font-bold text-amber-300 flex items-center gap-1.5"
        >
          <FastForward className="w-3.5 h-3.5" />
          {language === 'pt-BR' ? 'Simular Restante dos Playoffs' : 'Sim Remaining Playoffs'}
        </button>
      </div>

      {([3, 2, 1] as const)
        .filter((r) => league.playoffs.some((s) => s.round === r))
        .map((roundNum) => (
          <div key={roundNum} className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300/90 border-b border-[#1f2635] pb-1">
              {roundTitle(roundNum)}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {league.playoffs
                .filter((s) => s.round === roundNum)
                .map((s) => {
                  const top = league.teams.find((tm) => tm.id === s.topSeedId)!;
                  const bot = league.teams.find((tm) => tm.id === s.bottomSeedId)!;
                  const isUser = top.id === userTeam.id || bot.id === userTeam.id;
                  const nextGameNum = s.topWins + s.bottomWins + 1;
                  return (
                    <div
                      key={s.id}
                      className={`rounded-xl p-3 border ${
                        isUser && !s.winnerId
                          ? 'bg-emerald-500/10 border-emerald-500/60 shadow-[0_0_16px_rgba(16,185,129,0.12)]'
                          : isUser
                          ? 'bg-amber-500/5 border-amber-500/40'
                          : 'bg-[#10141c] border-[#232a38]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono uppercase text-zinc-400 mb-2">
                        <span>{s.conference === 'Finals' ? tr.finals : s.conference === 'East' ? tr.east : tr.west} • Bo{s.bestOf}</span>
                        <span>{s.winnerId ? tr.live.final : `${tr.misc.seriesLead} ${s.topWins}-${s.bottomWins} • J${nextGameNum}`}</span>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <TeamLogo team={top} size="sm" />
                            <span className={`text-sm font-semibold ${s.winnerId === top.id ? 'text-amber-300' : 'text-white'}`}>{top.city} {top.name}</span>
                          </div>
                          <span className="font-mono text-lg font-bold text-white tabular-nums">{s.topWins}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <TeamLogo team={bot} size="sm" />
                            <span className={`text-sm font-semibold ${s.winnerId === bot.id ? 'text-amber-300' : 'text-white'}`}>{bot.city} {bot.name}</span>
                          </div>
                          <span className="font-mono text-lg font-bold text-white tabular-nums">{s.bottomWins}</span>
                        </div>
                      </div>
                      {!s.winnerId && (
                        <div className="flex flex-wrap gap-2 mt-3">
                          {isUser && onPlayLivePlayoff && (
                            <button
                              onClick={() => onPlayLivePlayoff(s.id)}
                              className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-extrabold text-black flex items-center justify-center gap-1 shadow"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              {tr.actions.playLive} (J{nextGameNum})
                            </button>
                          )}
                          <button
                            onClick={() =>
                              onMutate((draft) => {
                                simulatePlayoffGame(draft, () => Math.random(), s.id);
                                if (isUser) {
                                  for (const other of draft.playoffs.filter((o) => o.round === s.round && o.id !== s.id && !o.winnerId)) {
                                    simulatePlayoffGame(draft, () => Math.random(), other.id);
                                  }
                                }
                                if ((draft.phase as LeagueState['phase']) === 'LOTTERY') playFanfare(muted);
                              })
                            }
                            className="flex-1 py-1.5 rounded-lg bg-[#1a2230] hover:bg-[#243044] text-xs font-semibold text-zinc-100 border border-[#2d384d]"
                          >
                            {tr.actions.simPlayoffGame}
                          </button>
                          <button
                            onClick={() =>
                              onMutate((draft) => {
                                simulateEntirePlayoffSeries(draft, () => Math.random(), s.id);
                                if ((draft.phase as LeagueState['phase']) === 'LOTTERY') playFanfare(muted);
                              })
                            }
                            className="flex-1 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-black"
                          >
                            {tr.actions.simSeries}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        ))}
    </div>
  );
}
