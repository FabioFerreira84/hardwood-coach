import { useState } from 'react';
import { Pencil, Shield } from 'lucide-react';
import type {
  CustomPlay,
  DefensiveScheme,
  Language,
  LeagueState,
  OffensiveFocus,
  Player,
  TacticalPace,
  Team,
  TrainingFocus,
} from '../../types/game';
import { t } from '../../i18n';
import { extendPlayerContract, signFreeAgent, toggleGLeague, waivePlayer } from '../../engine/leagueEngine';
import { evaluateCandidateFit } from '../../engine/chemistry';
import { getTeamPlaybook } from '../../engine/match/playbook';
import { formatMoney, formatPct } from '../../engine/playerUtils';
import { CourtClipboard } from '../CourtClipboard';
import { ChemistryPanel } from '../ChemistryPanel';
import { TrainingLabPanel } from '../TrainingLabPanel';
import { PlayDesignerModal } from '../PlayDesignerModal';
import { PlayerAvatar } from '../PlayerAvatar';
import { TraitBadge } from '../TraitBadge';

interface RosterTabProps {
  league: LeagueState;
  userTeam: Team;
  userRoster: Player[];
  userPayroll: number;
  freeAgents: Player[];
  language: Language;
  onMutate: (fn: (draft: LeagueState) => void) => void;
  onSelectPlayer: (p: Player) => void;
  onToast: (msg: string) => void;
}

const TRAINING_OPTIONS: TrainingFocus[] = ['INS', '3PT', 'PLY', 'DEF', 'REB', 'PHY'];

export function RosterTab({
  league,
  userTeam,
  userRoster,
  userPayroll,
  freeAgents,
  language,
  onMutate,
  onSelectPlayer,
  onToast,
}: RosterTabProps) {
  const tr = t(language);
  const [designerOpen, setDesignerOpen] = useState(false);
  const teamPlaybook = getTeamPlaybook(userTeam);
  const activePlayName =
    userTeam.tactics.activePlayId
      ? teamPlaybook.find((pl) => pl.id === userTeam.tactics.activePlayId)?.name ?? null
      : null;

  return (
    <div className="space-y-4">
      <CourtClipboard
        roster={userRoster}
        activePlayName={activePlayName}
        language={language}
        onSelectPlayer={onSelectPlayer}
        onOpenPlayDesigner={() => setDesignerOpen(true)}
      />

      <TrainingLabPanel
        league={league}
        roster={userRoster}
        language={language}
        onMutate={onMutate}
        onToast={onToast}
      />

      <ChemistryPanel
        roster={userRoster}
        tactics={userTeam.tactics}
        language={language}
        onApplyPlaybook={(next) => onMutate((draft) => {
          const tm = draft.teams.find((x) => x.id === draft.userTeamId);
          if (tm) tm.tactics = { ...tm.tactics, ...next };
          onToast(language === 'pt-BR' ? 'Jogada aplicada ao playbook!' : 'Playbook updated!');
        })}
      />

      {/* Tactics */}
      <div className="led-panel rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-400">
            <Shield className="w-4 h-4" />
            {tr.tactics.title}
          </div>
          <button
            onClick={() => setDesignerOpen(true)}
            className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1"
          >
            <Pencil className="w-3.5 h-3.5" />
            {language === 'pt-BR' ? 'Editar Playbook / Jogadas' : 'Edit Playbook / Plays'}
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">{tr.tactics.pace}</label>
            <select
              value={userTeam.tactics.pace}
              onChange={(e) => onMutate((draft) => {
                const tm = draft.teams.find((x) => x.id === draft.userTeamId);
                if (tm) tm.tactics.pace = e.target.value as TacticalPace;
              })}
              className="w-full bg-[#151a24] border border-[#232a38] rounded-lg px-2.5 py-2 text-xs text-white"
            >
              {(['Fast', 'Balanced', 'Slow'] as const).map((v) => <option key={v} value={v}>{tr.tactics[v]}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">{tr.tactics.defense}</label>
            <select
              value={userTeam.tactics.defense}
              onChange={(e) => onMutate((draft) => {
                const tm = draft.teams.find((x) => x.id === draft.userTeamId);
                if (tm) tm.tactics.defense = e.target.value as DefensiveScheme;
              })}
              className="w-full bg-[#151a24] border border-[#232a38] rounded-lg px-2.5 py-2 text-xs text-white"
            >
              {(['ManToMan', 'Zone', 'Switch', 'Drop'] as const).map((v) => <option key={v} value={v}>{tr.tactics[v]}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">{tr.tactics.offense}</label>
            <select
              value={userTeam.tactics.offense}
              onChange={(e) => onMutate((draft) => {
                const tm = draft.teams.find((x) => x.id === draft.userTeamId);
                if (tm) tm.tactics.offense = e.target.value as OffensiveFocus;
              })}
              className="w-full bg-[#151a24] border border-[#232a38] rounded-lg px-2.5 py-2 text-xs text-white"
            >
              {(['Balanced', 'Perimeter', 'Paint', 'Iso'] as const).map((v) => <option key={v} value={v}>{tr.tactics[v]}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Roster Table */}
      <div className="led-panel rounded-2xl p-4 overflow-x-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-xl font-bold text-white">{tr.tabs.roster} ({userRoster.length}/12)</h2>
          <div className="text-xs font-mono text-zinc-400 tabular-nums">
            {tr.payroll}: <span className={userPayroll > league.salaryCap ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'}>{formatMoney(userPayroll)}</span> / {formatMoney(league.salaryCap)}
          </div>
        </div>
        <table className="w-full text-xs tabular-nums">
          <thead>
            <tr className="text-zinc-500 border-b border-[#232a38] text-left">
              <th className="py-2 pr-2">Player</th>
              <th className="py-2 px-1.5">{tr.stats.pos}</th>
              <th className="py-2 px-1.5 text-right">{tr.stats.age}</th>
              <th className="py-2 px-1.5 text-right">{tr.stats.ovr}</th>
              <th className="py-2 px-1.5 text-right">{tr.stats.pot}</th>
              <th className="py-2 px-1.5 text-right">{tr.stats.sal}</th>
              <th className="py-2 px-1.5 text-right">{tr.stats.yrs}</th>
              <th className="py-2 px-1.5 text-right">{tr.stats.pts}</th>
              <th className="py-2 px-1.5 text-right">{tr.stats.tp}</th>
              <th className="py-2 px-1.5">{tr.stats.focus}</th>
              <th className="py-2 px-1.5 text-right">{tr.stats.min}</th>
              <th className="py-2 pl-1.5 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {userRoster.map((p) => {
              const g = Math.max(1, p.seasonStats.games);
              const injured = (p.injuryGamesLeft ?? 0) > 0;
              return (
                <tr key={p.id} className="border-b border-[#1a202d] hover:bg-[#151a24]">
                  <td className="py-2 pr-2 whitespace-nowrap">
                    <button onClick={() => onSelectPlayer(p)} className="font-semibold text-white hover:text-amber-300 text-left flex items-center gap-2">
                      <PlayerAvatar player={p} team={userTeam} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span>{p.name}</span>
                          {injured && (
                            <span className="px-1 py-0.5 rounded bg-red-500/20 text-red-300 font-mono text-[9px] font-bold">
                              DM {p.injuryGamesLeft}g
                            </span>
                          )}
                          {p.inGLeague && (
                            <span className="px-1 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-mono text-[9px] font-bold">
                              G-LEAGUE
                            </span>
                          )}
                          {!injured && p.fatigue >= 35 && (
                            <span
                              className="px-1 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono text-[9px] font-bold"
                              title={language === 'pt-BR' ? `Fadiga alta (${p.fatigue}%) — maior risco de lesão` : `High fatigue (${p.fatigue}%) — higher injury risk`}
                            >
                              {language === 'pt-BR' ? `FAD ${p.fatigue}%` : `FAT ${p.fatigue}%`}
                            </span>
                          )}
                          {p.lastGainNote && (
                            <span className="px-1 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 font-mono text-[9px] font-bold">
                              {p.lastGainNote[language]}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-zinc-500 font-normal flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span>{tr.tendencies[p.tendency]}</span>
                          <span className="font-mono text-sky-400/90">• XP {p.xp ?? 0}%</span>
                          <TraitBadge trait={p.trait} language={language} compact />
                        </div>
                      </div>
                    </button>
                  </td>
                  <td className="py-2 px-1.5 font-mono text-zinc-300">{p.pos}</td>
                  <td className="py-2 px-1.5 text-right font-mono text-zinc-400">{p.age}</td>
                  <td className="py-2 px-1.5 text-right font-mono font-bold text-amber-400">{p.ovr}</td>
                  <td className="py-2 px-1.5 text-right font-mono text-zinc-400">{p.potential}</td>
                  <td className="py-2 px-1.5 text-right font-mono text-emerald-400">{formatMoney(p.salary)}</td>
                  <td className={`py-2 px-1.5 text-right font-mono ${p.contractYears <= 1 ? 'text-amber-400 font-bold' : 'text-zinc-400'}`}>
                    {p.contractYears}a
                  </td>
                  <td className="py-2 px-1.5 text-right font-mono text-white">
                    {p.seasonStats.games > 0 ? (p.seasonStats.pts / g).toFixed(1) : '-'}
                  </td>
                  <td className="py-2 px-1.5 text-right font-mono text-zinc-400">
                    {p.seasonStats.tpa > 0 ? formatPct(p.seasonStats.tpm, p.seasonStats.tpa) : '-'}
                  </td>
                  <td className="py-2 px-1.5">
                    <select
                      value={p.trainingFocus}
                      onChange={(e) => onMutate((draft) => {
                        const target = draft.players.find((x) => x.id === p.id);
                        if (target) target.trainingFocus = e.target.value as TrainingFocus;
                      })}
                      className="bg-[#10141c] border border-[#232a38] rounded px-1.5 py-0.5 text-[10px] font-mono text-amber-300"
                    >
                      {TRAINING_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  </td>
                  <td className="py-2 px-1.5 text-right">
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={p.targetMinutes}
                      onChange={(e) => onMutate((draft) => {
                        const target = draft.players.find((x) => x.id === p.id);
                        if (target) target.targetMinutes = Math.max(0, Math.min(40, Number(e.target.value) || 0));
                      })}
                      className="w-12 bg-[#10141c] border border-[#232a38] rounded px-1 py-0.5 text-right font-mono text-[11px] text-white"
                    />
                  </td>
                  <td className="py-2 pl-1.5 text-right whitespace-nowrap space-x-1">
                    {p.age <= 23 && (
                      <button
                        onClick={() => onMutate((draft) => {
                          const res = toggleGLeague(draft, p.id, draft.userTeamId);
                          if (res.ok) {
                            onToast(p.inGLeague
                              ? (language === 'pt-BR' ? `${p.name} chamado ao elenco!` : `${p.name} recalled!`)
                              : (language === 'pt-BR' ? `${p.name} enviado p/ G-League (+evolução)` : `${p.name} sent to G-League (+growth)`));
                          } else if (res.reason === 'roster_min') {
                            onToast(tr.tradeMsg.rejectedRosterSize);
                          }
                        })}
                        className={`text-[10px] px-1.5 py-1 rounded border ${
                          p.inGLeague
                            ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                            : 'bg-[#1a2230] text-zinc-300 border-[#2d384d] hover:border-cyan-500/40'
                        }`}
                        title={language === 'pt-BR' ? 'Desenvolver jovens (≤23a) na G-League' : 'Develop youth (≤23y) in G-League'}
                      >
                        G-L
                      </button>
                    )}
                    {p.contractYears <= 2 && (
                      <button
                        onClick={() => onMutate((draft) => {
                          const res = extendPlayerContract(draft, p.id, draft.userTeamId);
                          if (res.ok) onToast(`${p.name} +2a!`);
                        })}
                        className="text-[10px] px-1.5 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35"
                      >
                        +2a
                      </button>
                    )}
                    <button
                      onClick={() => onMutate((draft) => {
                        const res = waivePlayer(draft, p.id, draft.userTeamId);
                        if (!res.ok) onToast(tr.tradeMsg.rejectedRosterSize);
                      })}
                      className="text-[10px] px-1.5 py-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30"
                    >
                      {tr.actions.waive}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Free Agents */}
      <div className="led-panel rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="font-display text-lg font-bold text-white">{tr.misc.freeAgentsTitle} ({freeAgents.length})</h3>
          <span className="text-[11px] text-zinc-400">
            {language === 'pt-BR' ? 'Ordenados pelo melhor encaixe (FIT)' : 'Sorted by best roster Fit'}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {freeAgents
            .map((fa) => ({ fa, fit: evaluateCandidateFit(fa, userRoster, userTeam.tactics, language) }))
            .sort((a, b) => b.fit.score - a.fit.score)
            .map(({ fa, fit }) => {
              const badgeClass =
                fit.color === 'emerald'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : fit.color === 'amber'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-[#1a202d] border-[#2d384d] text-zinc-400';
              return (
                <div key={fa.id} className="bg-[#10141c] border border-[#232a38] hover:border-amber-500/45 transition rounded-xl p-3 flex flex-col justify-between gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <button onClick={() => onSelectPlayer(fa)} className="min-w-0 text-left group flex items-center gap-2.5">
                      <PlayerAvatar player={fa} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white group-hover:text-amber-300 truncate">
                          <span className="font-mono text-amber-400 mr-1">{fa.pos}</span>
                          {fa.name}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span>OVR {fa.ovr} • {fa.age}y • {formatMoney(fa.salary)}</span>
                          <TraitBadge trait={fa.trait} language={language} compact />
                        </div>
                      </div>
                    </button>
                    <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] font-bold shrink-0 ${badgeClass}`}>
                      {fit.score}% FIT
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <div className="text-zinc-400 truncate">
                      <span className={fit.color === 'emerald' ? 'text-emerald-300 font-semibold' : fit.color === 'amber' ? 'text-amber-300' : 'text-zinc-500'}>
                        {fit.label[language]}
                      </span>
                      {fit.reasons[0] && <span className="ml-1 text-zinc-500">• {fit.reasons[0]}</span>}
                    </div>
                    <button
                      onClick={() => onMutate((draft) => {
                        const res = signFreeAgent(draft, fa.id, draft.userTeamId);
                        if (!res.ok) onToast(res.reason === 'cap' ? tr.tradeMsg.rejectedCap : tr.tradeMsg.rejectedRosterSize);
                        else onToast(`${fa.name} ${language === 'pt-BR' ? 'contratado!' : 'signed!'}`);
                      })}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-semibold shrink-0"
                    >
                      {tr.actions.sign}
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
      {designerOpen && (
        <PlayDesignerModal
          playbook={teamPlaybook}
          roster={userRoster}
          language={language}
          onSavePlaybook={(nextList: CustomPlay[], chosen: CustomPlay) => {
            onMutate((draft) => {
              const tm = draft.teams.find((x) => x.id === draft.userTeamId);
              if (tm) {
                tm.tactics.playbook = nextList;
                tm.tactics.activePlayId = chosen.id;
              }
            });
            setDesignerOpen(false);
            onToast(
              language === 'pt-BR'
                ? `Jogada "${chosen.name}" salva e ativada no Playbook!`
                : `Play "${chosen.name}" saved & set active!`,
            );
          }}
          onClose={() => setDesignerOpen(false)}
        />
      )}
    </div>
  );
}
