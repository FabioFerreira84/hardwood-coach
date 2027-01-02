import { useState } from 'react';
import { Award, Dumbbell, Sparkles, Users } from 'lucide-react';
import type {
  Language,
  LeagueState,
  Player,
  Position,
  SpecificDrillType,
} from '../types/game';
import { t } from '../i18n';
import {
  assignPlayerMentor,
  DRILL_CATALOG,
  getMaxDrillsPerRound,
  getTrainingCenterXpMultiplier,
  runSpecificDrill,
} from '../engine/trainingEngine';
import { getSecondaryPos } from '../engine/playerUtils';

interface TrainingLabPanelProps {
  league: LeagueState;
  roster: Player[];
  language: Language;
  onMutate: (fn: (draft: LeagueState) => void) => void;
  onToast: (msg: string) => void;
}

const POSITIONS: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

export function TrainingLabPanel({
  league,
  roster,
  language,
  onMutate,
  onToast,
}: TrainingLabPanelProps) {
  const tr = t(language);
  const tcLvl = league.facilities?.trainingCenter ?? 1;
  const medLvl = league.facilities?.medicalLab ?? 1;
  const maxDrills = getMaxDrillsPerRound(tcLvl);
  const usedDrills = league.drillsUsedThisRound ?? 0;
  const drillsLeft = Math.max(0, maxDrills - usedDrills);
  const xpMult = getTrainingCenterXpMultiplier(tcLvl);

  const healthyRoster = roster.filter((p) => (p.injuryGamesLeft ?? 0) <= 0);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(() => healthyRoster[0]?.id ?? roster[0]?.id ?? '');
  const [selectedDrill, setSelectedDrill] = useState<SpecificDrillType>('shoot_3pt');
  const [targetSecPos, setTargetSecPos] = useState<Position>('SF');

  const activePlayer =
    roster.find((p) => p.id === selectedPlayerId) ?? healthyRoster[0] ?? roster[0] ?? null;
  const drillMeta = DRILL_CATALOG.find((d) => d.id === selectedDrill) ?? DRILL_CATALOG[0];
  const estFatigue = Math.max(4, drillMeta.baseFatigue - Math.max(0, medLvl - 1));

  const eligibleMentors = roster.filter((p) => p.age >= 27 && p.trait !== null);
  const youngPlayers = roster.filter((p) => p.age <= 25);

  const handleRunDrill = () => {
    if (!activePlayer) return;
    const desiredPos =
      selectedDrill === 'versatility_pos'
        ? targetSecPos !== activePlayer.pos
          ? targetSecPos
          : getSecondaryPos(activePlayer.pos) ?? 'SF'
        : undefined;

    onMutate((draft) => {
      const res = runSpecificDrill(draft, activePlayer.id, selectedDrill, desiredPos);
      if (!res.ok) {
        const msg =
          res.reason === 'limit'
            ? language === 'pt-BR'
              ? 'Limite de treinos específicos desta rodada atingido (evolua o CT p/ mais vagas).'
              : 'Drill limit reached for this round (upgrade Training Center for more slots).'
            : res.reason === 'exhausted'
            ? language === 'pt-BR'
              ? 'Jogador exausto (FAD ≥ 82%)! Poupe-o para evitar lesão.'
              : 'Player exhausted (FAT ≥ 82%)! Rest him to avoid injury.'
            : res.reason === 'injured'
            ? language === 'pt-BR'
              ? 'Jogador no Departamento Médico.'
              : 'Player is injured.'
            : res.reason === 'same_pos'
            ? language === 'pt-BR'
              ? 'Escolha uma posição diferente da posição atual dele.'
              : 'Choose a position different from his current ones.'
            : 'Invalid drill.';
        onToast(msg);
        return;
      }
      const updated = draft.players.find((x) => x.id === activePlayer.id);
      if (res.unlockedNote) {
        onToast(res.unlockedNote[language]);
      } else if (res.leveledUp && updated?.lastGainNote) {
        onToast(`${updated.name}: ${updated.lastGainNote[language]}!`);
      } else if (updated) {
        onToast(
          language === 'pt-BR'
            ? `Treino concluído! ${updated.name}: XP ${updated.xp ?? 0}/100 (+${estFatigue}% FAD)`
            : `Drill complete! ${updated.name}: XP ${updated.xp ?? 0}/100 (+${estFatigue}% FAT)`,
        );
      }
    });
  };

  return (
    <div className="led-panel rounded-2xl p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-amber-400" />
            {language === 'pt-BR'
              ? 'Centro de Desenvolvimento & Treinos Específicos'
              : 'Player Development & Specific Drills Lab'}
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            {language === 'pt-BR'
              ? `CT Lv.${tcLvl}/5 (${xpMult.toFixed(2)}x XP) • Atletas evoluem a cada jogo conforme minutos, foco e sessões extras.`
              : `Training Center Lv.${tcLvl}/5 (${xpMult.toFixed(2)}x XP) • Players gain live XP every game + targeted drills.`}
          </p>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-[#101520] border border-amber-500/40 font-mono text-xs">
          <span className="text-zinc-400">
            {language === 'pt-BR' ? 'Sessões na Rodada:' : 'Round Drill Slots:'}
          </span>{' '}
          <span className={drillsLeft > 0 ? 'text-emerald-400 font-extrabold' : 'text-zinc-500 font-bold'}>
            {drillsLeft}/{maxDrills}
          </span>
        </div>
      </div>

      {/* Individual Specific Drill Runner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 bg-[#0e131c] border border-[#232c3d] rounded-xl p-3">
        <div className="lg:col-span-4">
          <label className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
            {language === 'pt-BR' ? '1. Escolher Atleta' : '1. Select Player'}
          </label>
          <select
            value={activePlayer?.id ?? ''}
            onChange={(e) => setSelectedPlayerId(e.target.value)}
            className="w-full bg-[#151a24] border border-[#2a3345] rounded-lg px-2.5 py-2 text-xs text-white"
          >
            {roster.map((p) => (
              <option key={p.id} value={p.id}>
                {p.pos}{p.secondaryPos ? `/${p.secondaryPos}` : ''} {p.name} ({p.age}a • OVR {p.ovr}/{p.potential} • XP {p.xp ?? 0}% • FAD {p.fatigue}%)
              </option>
            ))}
          </select>
          {activePlayer && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-mono text-zinc-400">
              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                XP: {activePlayer.xp ?? 0}/100 ({activePlayer.trainingFocus})
              </span>
              <span className={activePlayer.fatigue >= 45 ? 'text-red-300' : 'text-emerald-300'}>
                {language === 'pt-BR' ? 'Fadiga' : 'Fatigue'}: {activePlayer.fatigue}%
              </span>
              {activePlayer.posDrillTarget && (
                <span className="text-sky-300">
                  2ª Pos ({activePlayer.posDrillTarget}): {activePlayer.posDrillProgress ?? 0}%
                </span>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <label className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
            {language === 'pt-BR' ? '2. Treino Específico (Drill)' : '2. Specific Skill Drill'}
          </label>
          <div className="flex gap-2">
            <select
              value={selectedDrill}
              onChange={(e) => setSelectedDrill(e.target.value as SpecificDrillType)}
              className="flex-1 bg-[#151a24] border border-[#2a3345] rounded-lg px-2.5 py-2 text-xs text-white"
            >
              {DRILL_CATALOG.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label[language]}
                </option>
              ))}
            </select>

            {selectedDrill === 'versatility_pos' && (
              <select
                value={targetSecPos}
                onChange={(e) => setTargetSecPos(e.target.value as Position)}
                className="w-20 bg-[#151a24] border border-sky-500/40 rounded-lg px-2 py-2 text-xs font-mono text-sky-300"
              >
                {POSITIONS.filter((pos) => pos !== activePlayer?.pos).map((pos) => (
                  <option key={pos} value={pos}>
                    → {pos}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="mt-1.5 text-[11px] text-zinc-400">{drillMeta.desc[language]}</div>
        </div>

        <div className="lg:col-span-3 flex flex-col justify-between gap-2">
          <div className="text-[10px] font-mono text-zinc-400">
            {language === 'pt-BR' ? 'Custo físico:' : 'Load cost:'}{' '}
            <span className="text-amber-300 font-bold">+{estFatigue}% FAD</span>
          </div>
          <button
            disabled={drillsLeft <= 0 || !activePlayer || (activePlayer.injuryGamesLeft ?? 0) > 0}
            onClick={handleRunDrill}
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <Sparkles className="w-4 h-4" />
            {language === 'pt-BR' ? 'Executar Treino' : 'Run Specific Drill'}
          </button>
        </div>
      </div>

      {/* Veteran -> Youth Mentorship Pairing */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            {language === 'pt-BR'
              ? 'Mentoria Técnica (Veterano 27+ c/ Trait → Jovem ≤25a: +25% XP e herda Trait)'
              : 'Veteran Mentorship (Vet 27+ w/ Trait → Youth ≤25y: +25% XP & Trait inheritance)'}
          </div>
          {eligibleMentors.length === 0 && (
            <span className="text-[10px] text-zinc-500">
              {language === 'pt-BR'
                ? 'Contrate um veterano (27+ anos com Trait) para destravar mentoria.'
                : 'Sign a veteran (27+ with a Trait) to unlock mentorship.'}
            </span>
          )}
        </div>

        {youngPlayers.length > 0 && eligibleMentors.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {youngPlayers.map((yp) => {
              const currentMentor = eligibleMentors.find((m) => m.id === yp.mentorId) ?? null;
              return (
                <div
                  key={yp.id}
                  className="rounded-xl p-2.5 bg-[#10141c] border border-[#232a38] flex flex-col justify-between gap-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-white truncate">
                      <span className="font-mono text-amber-400 mr-1">{yp.pos}</span>
                      {yp.name} <span className="text-zinc-500 font-mono text-[10px]">({yp.age}a)</span>
                    </div>
                    {currentMentor?.trait && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-[9px] font-bold flex items-center gap-0.5 shrink-0">
                        <Award className="w-2.5 h-2.5" />
                        {yp.mentorProgress ?? 0}%
                      </span>
                    )}
                  </div>

                  <select
                    value={yp.mentorId ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value || null;
                      onMutate((draft) => {
                        const res = assignPlayerMentor(draft, yp.id, nextId);
                        if (res.ok) {
                          onToast(
                            nextId
                              ? language === 'pt-BR'
                                ? `Mentoria ativa para ${yp.name}!`
                                : `Mentor assigned to ${yp.name}!`
                              : language === 'pt-BR'
                              ? 'Mentoria removida.'
                              : 'Mentorship cleared.',
                          );
                        }
                      });
                    }}
                    className="w-full bg-[#151a24] border border-[#2a3345] rounded-lg px-2 py-1 text-[11px] text-zinc-200"
                  >
                    <option value="">
                      {language === 'pt-BR' ? 'Sem Mentor' : 'No Mentor'}
                    </option>
                    {eligibleMentors.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.pos} • {tr.traits[m.trait!]})
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
