import { useRef } from 'react';
import { Target, Trophy } from 'lucide-react';
import type { Language, LeagueState } from '../../types/game';
import { t } from '../../i18n';
import {
  createLeagueFromDataPack,
  exportRosterDataPack,
  validateRosterDataPack,
} from '../../engine/dataPack';
import { startGmContract } from '../../engine/records';
import { trackEvent } from '../../engine/telemetry';
import { TeamLogo } from '../TeamLogo';

interface HistoryTabProps {
  league: LeagueState;
  language: Language;
  onReplaceLeague: (next: LeagueState) => void;
  onToast: (msg: string) => void;
}

export function HistoryTab({ league, language, onReplaceLeague, onToast }: HistoryTabProps) {
  const tr = t(language);
  const packInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-4">
      <div className="led-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-mono uppercase tracking-wider text-amber-400">Data Packs (JSON)</div>
          <div className="text-xs text-zinc-400">
            {language === 'pt-BR'
              ? 'Exporte ou importe elencos customizados (16 times, 8 Leste / 8 Oeste).'
              : 'Export or import custom rosters (16 teams, 8 East / 8 West).'}
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              const pack = exportRosterDataPack(league);
              const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `hardwood-datapack-s${league.season}.json`;
              a.click();
              URL.revokeObjectURL(url);
              onToast(language === 'pt-BR' ? 'Data Pack exportado!' : 'Data Pack exported!');
            }}
            className="px-3 py-1.5 rounded-lg bg-[#1a2230] hover:bg-[#232e42] border border-[#2d384d] text-xs font-semibold text-zinc-100"
          >
            {language === 'pt-BR' ? 'Exportar Pack' : 'Export Pack'}
          </button>
          <button
            onClick={() => packInputRef.current?.click()}
            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-black"
          >
            {language === 'pt-BR' ? 'Importar Pack' : 'Import Pack'}
          </button>
          <input
            ref={packInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                try {
                  const parsed = JSON.parse(String(reader.result));
                  const check = validateRosterDataPack(parsed);
                  if (!check.ok) {
                    onToast(check.error);
                    return;
                  }
                  const loaded = createLeagueFromDataPack(() => Math.random(), check.pack, league.userTeamId, language);
                  onReplaceLeague(loaded);
                  onToast(language === 'pt-BR' ? 'Data Pack importado!' : 'Data Pack loaded!');
                } catch {
                  onToast(tr.misc.saveInvalid);
                }
              };
              reader.readAsText(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <div className="led-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-amber-400 flex items-center gap-2">
              <Target className="w-4 h-4" />
              {language === 'pt-BR' ? 'Contrato de Reconstrução (5 Anos)' : 'GM Rebuild Contract (5-Year Goal)'}
            </h3>
            <div className="text-[11px] text-zinc-400">
              {language === 'pt-BR'
                ? 'Meta da diretoria para o seu ciclo de 5 temporadas.'
                : 'Owner mandate for your 5-season tenure.'}
            </div>
          </div>
          {league.gmContract && (
            <span
              className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase border ${
                league.gmContract.status === 'won'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : league.gmContract.status === 'failed'
                  ? 'bg-red-500/15 border-red-500/40 text-red-300'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
              }`}
            >
              {league.gmContract.status === 'won'
                ? language === 'pt-BR' ? 'Meta Cumprida' : 'Goal Achieved'
                : league.gmContract.status === 'failed'
                ? language === 'pt-BR' ? 'Contrato Expirado' : 'Contract Failed'
                : language === 'pt-BR' ? 'Ativo' : 'Active'}
            </span>
          )}
        </div>

        {league.gmContract && (
          <div className="bg-[#10141c] border border-[#232a38] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
            <div>
              <span className="text-zinc-500">{language === 'pt-BR' ? 'OBJETIVO:' : 'TARGET:'} </span>
              <span className="text-white font-bold uppercase">
                {league.gmContract.target === 'champion'
                  ? language === 'pt-BR' ? 'Campeão da Liga' : 'Championship'
                  : language === 'pt-BR' ? 'Chegar às Finais' : 'Reach the Finals'}
              </span>
            </div>
            <div>
              <span className="text-zinc-500">{language === 'pt-BR' ? 'JANELA:' : 'WINDOW:'} </span>
              <span className="text-amber-300 font-bold">
                S{league.gmContract.startSeason}–S{league.gmContract.startSeason + league.gmContract.durationYears - 1}
              </span>
              <span className="ml-2 text-zinc-400">
                ({Math.max(0, league.gmContract.startSeason + league.gmContract.durationYears - league.season)}{' '}
                {language === 'pt-BR' ? 'temp. rest.' : 'yrs left'})
              </span>
            </div>
          </div>
        )}

        {(!league.gmContract || league.gmContract.status !== 'active') && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                trackEvent('gm_contract_start', { target: 'finals', season: league.season });
                onReplaceLeague({
                  ...league,
                  gmContract: startGmContract(league.season, 'finals', 5),
                });
                onToast(
                  language === 'pt-BR'
                    ? 'Contrato de 5 anos iniciado: Chegar às Finais!'
                    : '5-year contract started: Reach the Finals!',
                );
              }}
              className="px-3 py-1.5 rounded-lg bg-[#1a2230] hover:bg-[#232e42] border border-[#2d384d] text-xs font-semibold text-zinc-100"
            >
              {language === 'pt-BR' ? 'Aceitar Meta: Finais (5 Anos)' : 'Start Goal: Finals (5 Yrs)'}
            </button>
            <button
              onClick={() => {
                trackEvent('gm_contract_start', { target: 'champion', season: league.season });
                onReplaceLeague({
                  ...league,
                  gmContract: startGmContract(league.season, 'champion', 5),
                });
                onToast(
                  language === 'pt-BR'
                    ? 'Contrato de 5 anos iniciado: Ser Campeão!'
                    : '5-year contract started: Win Championship!',
                );
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-black"
            >
              {language === 'pt-BR' ? 'Aceitar Meta: Título (5 Anos)' : 'Start Goal: Champion (5 Yrs)'}
            </button>
          </div>
        )}
      </div>

      <div className="led-panel rounded-2xl p-4">
        <h3 className="font-display text-lg font-bold text-amber-400 mb-3">
          {language === 'pt-BR' ? 'Recordes All-Time' : 'All-Time Records'}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs font-mono">
          {[
            {
              label: language === 'pt-BR' ? 'PPG (Temporada)' : 'Season PPG',
              value: league.allTimeRecords?.bestSeasonPpg?.value ?? '-',
              sub: league.allTimeRecords?.bestSeasonPpg
                ? `${league.allTimeRecords.bestSeasonPpg.name} (${league.allTimeRecords.bestSeasonPpg.teamAbbr} S${league.allTimeRecords.bestSeasonPpg.season})`
                : '-',
            },
            {
              label: language === 'pt-BR' ? 'RPG (Temporada)' : 'Season RPG',
              value: league.allTimeRecords?.bestSeasonRpg?.value ?? '-',
              sub: league.allTimeRecords?.bestSeasonRpg
                ? `${league.allTimeRecords.bestSeasonRpg.name} (${league.allTimeRecords.bestSeasonRpg.teamAbbr} S${league.allTimeRecords.bestSeasonRpg.season})`
                : '-',
            },
            {
              label: language === 'pt-BR' ? 'APG (Temporada)' : 'Season APG',
              value: league.allTimeRecords?.bestSeasonApg?.value ?? '-',
              sub: league.allTimeRecords?.bestSeasonApg
                ? `${league.allTimeRecords.bestSeasonApg.name} (${league.allTimeRecords.bestSeasonApg.teamAbbr} S${league.allTimeRecords.bestSeasonApg.season})`
                : '-',
            },
            {
              label: language === 'pt-BR' ? 'Títulos (Time)' : 'Most Titles',
              value: league.allTimeRecords?.mostChampionshipsTeam?.count ?? '-',
              sub: league.allTimeRecords?.mostChampionshipsTeam?.name ?? '-',
            },
            {
              label: language === 'pt-BR' ? 'Mais MVPs' : 'Most MVPs',
              value: league.allTimeRecords?.mostMvpsPlayer?.count ?? '-',
              sub: league.allTimeRecords?.mostMvpsPlayer?.name ?? '-',
            },
            {
              label: language === 'pt-BR' ? 'Mais FMVPs' : 'Most FMVPs',
              value: league.allTimeRecords?.mostFmvpsPlayer?.count ?? '-',
              sub: league.allTimeRecords?.mostFmvpsPlayer?.name ?? '-',
            },
          ].map((item) => (
            <div key={item.label} className="bg-[#10141c] border border-[#232a38] rounded-xl p-2.5">
              <div className="text-[10px] text-zinc-500">{item.label}</div>
              <div className="text-lg font-bold text-amber-400 tabular-nums">{item.value}</div>
              <div className="text-[10px] text-zinc-300 truncate">{item.sub}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="led-panel rounded-2xl p-4">
        <h3 className="font-display text-lg font-bold text-amber-400 mb-3">
          {language === 'pt-BR' ? 'Recordes da Liga' : 'League Records'}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
          {[
            { label: language === 'pt-BR' ? 'PTS (1 Jogo)' : 'PTS (Game)', rec: league.records?.singleGamePts },
            { label: language === 'pt-BR' ? 'REB (1 Jogo)' : 'REB (Game)', rec: league.records?.singleGameReb },
            { label: language === 'pt-BR' ? 'AST (1 Jogo)' : 'AST (Game)', rec: league.records?.singleGameAst },
            { label: language === 'pt-BR' ? 'PTS (Carreira)' : 'PTS (Career)', rec: league.records?.careerPts },
            { label: language === 'pt-BR' ? 'REB (Carreira)' : 'REB (Career)', rec: league.records?.careerReb },
            { label: language === 'pt-BR' ? 'AST (Carreira)' : 'AST (Career)', rec: league.records?.careerAst },
            { label: language === 'pt-BR' ? 'Triplos-Duplos' : 'Triple-Doubles', rec: league.records?.careerTripleDoubles },
          ].map((item) => (
            <div key={item.label} className="bg-[#10141c] border border-[#232a38] rounded-xl p-2.5">
              <div className="text-[10px] text-zinc-500">{item.label}</div>
              <div className="text-lg font-bold text-amber-400 tabular-nums">{item.rec?.value ?? '-'}</div>
              <div className="text-[10px] text-zinc-300 truncate">
                {item.rec ? `${item.rec.name} (${item.rec.teamAbbr} S${item.rec.season})` : '-'}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="led-panel rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-3">
          <img
            src="./assets/images/championship-trophy.webp"
            alt={tr.tabs.history}
            className="w-11 h-11 rounded-xl object-cover border border-amber-500/40 shadow"
          />
          <div>
            <h2 className="font-display text-2xl font-bold text-amber-400 flex items-center gap-2">
              <Trophy className="w-5 h-5" />
              {tr.tabs.history}
            </h2>
            <div className="text-[11px] text-zinc-400">
              {language === 'pt-BR' ? 'Galeria dos Campeões, MVPs e Dinastias' : 'Hall of Champions, MVPs & Dynasties'}
            </div>
          </div>
        </div>
        {league.history.length === 0 ? (
          <div className="text-sm text-zinc-400 py-8 text-center">{tr.misc.noHistory}</div>
        ) : (
          <div className="space-y-3">
            {league.history.map((h) => {
              const champ = league.teams.find((tm) => tm.id === h.championTeamId);
              const runner = league.teams.find((tm) => tm.id === h.runnerUpTeamId);
              return (
                <div key={h.season} className="bg-[#10141c] border border-[#232a38] rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-amber-400">S{h.season}</span>
                      {champ && <TeamLogo team={champ} size="sm" />}
                      <div>
                        <div className="text-sm font-bold text-white">
                          {champ ? `${champ.city} ${champ.name}` : '-'}
                          <span className="ml-2 text-[10px] font-mono text-amber-400">{tr.misc.championBanner}</span>
                        </div>
                        <div className="text-[11px] text-zinc-400">vs {runner ? `${runner.city} ${runner.name}` : '-'}</div>
                      </div>
                    </div>
                    <div className="text-right text-[11px] font-mono text-zinc-300">
                      <div>FMVP: <span className="text-amber-300">{h.finalsMvpName}</span></div>
                      <div>MVP: <span className="text-white">{h.mvpName}</span></div>
                      <div>PPG: {h.scoringLeaderName} ({h.scoringLeaderPpg})</div>
                    </div>
                  </div>
                  {h.allLeagueFirst && h.allLeagueFirst.length > 0 && (
                    <div className="border-t border-[#1c2330] pt-2 grid grid-cols-1 md:grid-cols-2 gap-2 text-[10px] font-mono">
                      <div>
                        <div className="text-amber-400 mb-1">All-League 1st Team</div>
                        <div className="flex flex-wrap gap-1.5">
                          {h.allLeagueFirst.map((e) => (
                            <span key={e.playerId} className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-zinc-200">
                              {e.pos} {e.name} ({e.ppg}p/{e.rpg}r/{e.apg}a)
                            </span>
                          ))}
                        </div>
                      </div>
                      {h.allLeagueSecond && h.allLeagueSecond.length > 0 && (
                        <div>
                          <div className="text-zinc-400 mb-1">All-League 2nd Team</div>
                          <div className="flex flex-wrap gap-1.5">
                            {h.allLeagueSecond.map((e) => (
                              <span key={e.playerId} className="px-1.5 py-0.5 rounded bg-[#151a24] border border-[#232a38] text-zinc-300">
                                {e.pos} {e.name} ({e.ppg}p)
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
