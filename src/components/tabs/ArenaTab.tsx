import { FastForward, Play, Trophy } from 'lucide-react';
import type { BoxScore, Language, LeagueState, ScheduledGame, Team } from '../../types/game';
import { t, REGULAR_SEASON_ROUNDS } from '../../i18n';
import {
  advanceToNextSeason,
  getFacilityUpgradeCost,
  runDraftLottery,
  simulateCurrentRound,
  simulateEntirePlayoffSeries,
  simulateMultipleRounds,
  simulatePlayoffGame,
  upgradeFacility,
} from '../../engine/leagueEngine';
import { formatMoney } from '../../engine/playerUtils';
import { trackFirstAction } from '../../engine/telemetry';
import { playFanfare } from '../../utils/sound';
import { TeamLogo } from '../TeamLogo';

interface ArenaTabProps {
  league: LeagueState;
  userTeam: Team;
  nextGame: ScheduledGame | null;
  language: Language;
  muted: boolean;
  onMutate: (fn: (draft: LeagueState) => void) => void;
  onPlayLive: () => void;
  onOpenBox: (box: BoxScore) => void;
  onGoDraft: () => void;
  onToast: (msg: string) => void;
}

export function ArenaTab({
  league,
  userTeam,
  nextGame,
  language,
  muted,
  onMutate,
  onPlayLive,
  onOpenBox,
  onGoDraft,
  onToast,
}: ArenaTabProps) {
  const tr = t(language);

  return (
    <div className="space-y-4">
      {league.phase === 'REGULAR' && nextGame && (() => {
        const home = league.teams.find((tm) => tm.id === nextGame.homeTeamId)!;
        const away = league.teams.find((tm) => tm.id === nextGame.awayTeamId)!;
        return (
          <div className="led-panel rounded-2xl p-4 sm:p-5">
            <div className="text-[11px] font-mono uppercase tracking-widest text-amber-400 mb-3 text-center">
              {tr.season} {league.season} • {tr.round} {league.round}/{REGULAR_SEASON_ROUNDS}
            </div>
            <div className="flex items-center justify-center gap-4 sm:gap-10 mb-5">
              <div className="flex items-center gap-3">
                <TeamLogo team={home} size="lg" />
                <div>
                  <div className="font-display text-2xl font-bold text-white">{home.name}</div>
                  <div className="font-mono text-xs text-zinc-400">{home.record.wins}-{home.record.losses}</div>
                </div>
              </div>
              <div className="font-display text-2xl text-zinc-600 font-bold">VS</div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-display text-2xl font-bold text-white">{away.name}</div>
                  <div className="font-mono text-xs text-zinc-400">{away.record.wins}-{away.record.losses}</div>
                </div>
                <TeamLogo team={away} size="lg" />
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                onClick={onPlayLive}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                {tr.actions.playLive}
              </button>
              <button
                onClick={() => {
                  trackFirstAction('sim_round');
                  onMutate((draft) => { simulateCurrentRound(draft, () => Math.random()); });
                }}
                className="px-4 py-2.5 rounded-xl bg-[#1a2230] hover:bg-[#232d40] text-zinc-100 border border-[#2d384d] font-semibold text-sm"
              >
                {tr.actions.simGame}
              </button>
              <button
                onClick={() => {
                  trackFirstAction('sim_round');
                  onMutate((draft) => { simulateMultipleRounds(draft, () => Math.random(), 5); });
                }}
                className="px-4 py-2.5 rounded-xl bg-[#151a24] hover:bg-[#1f2634] text-zinc-200 border border-[#232a38] font-semibold text-sm flex items-center gap-1.5"
              >
                <FastForward className="w-4 h-4 text-amber-400" />
                {tr.actions.simWeek}
              </button>
              <button
                onClick={() => {
                  trackFirstAction('sim_round');
                  onMutate((draft) => { simulateMultipleRounds(draft, () => Math.random(), 35); });
                }}
                className="px-4 py-2.5 rounded-xl bg-[#151a24] hover:bg-[#1f2634] text-zinc-300 border border-[#232a38] font-semibold text-sm"
              >
                {tr.actions.simToPlayoffs}
              </button>
            </div>
          </div>
        );
      })()}

      {league.phase === 'PLAYOFFS' && (
        <div className="led-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <h2 className="font-display text-2xl font-bold text-amber-400 flex items-center gap-2">
            <Trophy className="w-5 h-5" />
            {tr.phase.PLAYOFFS} — S{league.season}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {league.playoffs.map((s) => {
              const top = league.teams.find((tm) => tm.id === s.topSeedId)!;
              const bot = league.teams.find((tm) => tm.id === s.bottomSeedId)!;
              const isUser = top.id === userTeam.id || bot.id === userTeam.id;
              return (
                <div
                  key={s.id}
                  className={`rounded-xl p-3 border ${isUser ? 'bg-amber-500/5 border-amber-500/50' : 'bg-[#10141c] border-[#232a38]'}`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase text-zinc-500 mb-2">
                    <span>{s.conference === 'Finals' ? tr.finals : s.conference === 'East' ? tr.east : tr.west} • Bo{s.bestOf}</span>
                    <span>{s.winnerId ? tr.live.final : `${tr.misc.seriesLead} ${s.topWins}-${s.bottomWins}`}</span>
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
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() => onMutate((draft) => {
                          simulatePlayoffGame(draft, () => Math.random(), s.id);
                          if (draft.phase === 'LOTTERY') playFanfare(muted);
                        })}
                        className="flex-1 py-1.5 rounded-lg bg-[#1a2230] hover:bg-[#243044] text-xs font-semibold text-zinc-100 border border-[#2d384d]"
                      >
                        {tr.actions.simPlayoffGame}
                      </button>
                      <button
                        onClick={() => onMutate((draft) => {
                          simulateEntirePlayoffSeries(draft, () => Math.random(), s.id);
                          if (draft.phase === 'LOTTERY') playFanfare(muted);
                        })}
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
      )}

      {league.phase === 'LOTTERY' && (
        <div className="led-panel rounded-2xl p-6 text-center space-y-3 border-amber-500/40">
          <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
          <div className="text-xs font-mono uppercase tracking-widest text-amber-400">
            {tr.misc.playoffsChampion} S{league.season}
          </div>
          <div className="font-display text-4xl font-extrabold text-white">
            {(() => {
              const champ = league.teams.find((tm) => tm.id === league.history[0]?.championTeamId);
              return champ ? `${champ.city} ${champ.name}` : '-';
            })()}
          </div>
          <button
            onClick={() => {
              onMutate((draft) => { runDraftLottery(draft, () => Math.random()); });
              onGoDraft();
            }}
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm"
          >
            {tr.actions.runLottery}
          </button>
        </div>
      )}

      {(league.phase === 'DRAFT' || league.phase === 'FREE_AGENCY') && (
        <div className="led-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono uppercase text-emerald-400">{tr.phase[league.phase]}</div>
            <div className="font-display text-2xl font-bold text-white mt-0.5">
              {league.phase === 'DRAFT' ? tr.misc.draftYourPick : tr.misc.freeAgentsTitle}
            </div>
          </div>
          {league.phase === 'DRAFT' ? (
            <button onClick={onGoDraft} className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm">
              {tr.tabs.draft}
            </button>
          ) : (
            <button
              onClick={() => onMutate((draft) => { advanceToNextSeason(draft, () => Math.random()); })}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm"
            >
              {tr.actions.advanceSeason}
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {league.lastBoxScore && (
          <div className="led-panel rounded-2xl p-4">
            <div className="text-[11px] font-mono uppercase text-zinc-400 mb-2">
              Last Game • {league.lastBoxScore.home.abbr} vs {league.lastBoxScore.away.abbr}
            </div>
            <div className="font-mono text-2xl font-bold tabular-nums text-white mb-3">
              {league.lastBoxScore.home.abbr} <span className="text-amber-400">{league.lastBoxScore.home.score}</span>
              <span className="mx-2 text-zinc-600">—</span>
              <span className="text-amber-400">{league.lastBoxScore.away.score}</span> {league.lastBoxScore.away.abbr}
            </div>
            <button
              onClick={() => onOpenBox(league.lastBoxScore!)}
              className="w-full py-2 rounded-lg bg-[#1a2230] hover:bg-[#232e42] border border-[#2d384d] text-xs font-semibold text-amber-300"
            >
              {tr.live.boxScore}
            </button>
          </div>
        )}

        <div className="led-panel rounded-2xl p-4">
          <div className="text-[11px] font-mono uppercase text-zinc-400 mb-2">Arena Feed</div>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {league.news.slice(0, 6).map((n) => (
              <div key={n.id} className="text-xs text-zinc-300 border-b border-[#1c2330] pb-1.5">
                <span className="font-mono text-[10px] text-amber-400 mr-1.5">S{n.season}R{n.round}</span>
                {n.text[language]}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Franchise Infrastructure */}
      <div className="led-panel rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-display text-lg font-bold text-amber-400">
              {language === 'pt-BR' ? 'Infraestrutura da Franquia' : 'Franchise Facilities'}
            </h3>
            <div className="text-[11px] text-zinc-400">
              {language === 'pt-BR'
                ? 'Invista vitórias e bilheteria para melhorar o clube.'
                : 'Reinvest wins and ticket revenue to upgrade your franchise.'}
            </div>
          </div>
          <div className="text-right font-mono">
            <div className="text-[10px] text-zinc-500">{language === 'pt-BR' ? 'CAIXA' : 'BUDGET'}</div>
            <div className="text-base font-bold text-emerald-400 tabular-nums">{formatMoney(league.budget ?? 18)}</div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {([
            { key: 'arena' as const, label: language === 'pt-BR' ? 'Arena & Torcida' : 'Arena & Crowd', desc: language === 'pt-BR' ? 'Fator casa + receita anual' : 'Home edge + annual revenue', lvl: league.facilities?.arena ?? 1 },
            { key: 'trainingCenter' as const, label: language === 'pt-BR' ? 'CT de Treino' : 'Training Center', desc: language === 'pt-BR' ? 'Evolução extra p/ jovens' : 'Bonus growth for youth', lvl: league.facilities?.trainingCenter ?? 1 },
            { key: 'medicalLab' as const, label: language === 'pt-BR' ? 'Lab. Médico' : 'Medical Lab', desc: language === 'pt-BR' ? 'Menos lesão e fadiga' : 'Lower injury & fatigue risk', lvl: league.facilities?.medicalLab ?? 1 },
            { key: 'scouting' as const, label: language === 'pt-BR' ? 'Rede de Olheiros' : 'Scouting Dept.', desc: language === 'pt-BR' ? 'Precisão no Draft' : 'Tighter Draft fog-of-war', lvl: league.scoutingLevel },
          ]).map((fac) => {
            const cost = getFacilityUpgradeCost(fac.lvl);
            const canUpgrade = fac.lvl < 5 && (league.budget ?? 18) >= cost;
            return (
              <div key={fac.key} className="bg-[#10141c] border border-[#232a38] rounded-xl p-3 flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-white">
                    <span>{fac.label}</span>
                    <span className="font-mono text-amber-400">Lv.{fac.lvl}/5</span>
                  </div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">{fac.desc}</div>
                </div>
                <button
                  disabled={!canUpgrade}
                  onClick={() => onMutate((draft) => {
                    const res = upgradeFacility(draft, fac.key);
                    if (res.ok) onToast(`${fac.label} Lv.${fac.lvl + 1}!`);
                    else if (res.reason === 'funds') onToast(language === 'pt-BR' ? 'Caixa insuficiente.' : 'Insufficient budget.');
                  })}
                  className="w-full py-1.5 rounded-lg text-[11px] font-bold bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 text-amber-300 border border-amber-500/40"
                >
                  {fac.lvl >= 5 ? 'MAX' : `${language === 'pt-BR' ? 'Evoluir' : 'Upgrade'} (${formatMoney(cost)})`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
