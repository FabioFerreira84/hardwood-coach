import type {
  BoxScore,
  Language,
  LeagueState,
  Player,
  Position,
  SpecificDrillType,
  TrainingFocus,
} from '../types/game';
import { clamp, pick, randInt, uid, type Rng } from '../utils/rng';
import { calcFairSalary, calcOvr, emptySeasonStats, getSecondaryPos } from './playerUtils';

const ATTR_KEY_MAP: Record<TrainingFocus, keyof Player['attrs']> = {
  INS: 'ins',
  '3PT': 'tpt',
  PLY: 'ply',
  DEF: 'def',
  REB: 'reb',
  PHY: 'phy',
};

const ATTR_LABEL: Record<keyof Player['attrs'], string> = {
  ins: 'INS',
  tpt: '3PT',
  ply: 'PLY',
  def: 'DEF',
  reb: 'REB',
  phy: 'PHY',
};

// Fixes silent bug where Lv.2 and Lv.4 Training Center gave 0 bonus!
export function getTrainingCenterXpMultiplier(level = 1): number {
  const mults = [1.0, 1.0, 1.18, 1.36, 1.56, 1.8];
  return mults[clamp(level, 1, 5)] ?? 1.0;
}

export function getOffseasonCampBonus(level = 1): number {
  // Smooth progression across all 5 levels: Lv1=0, Lv2=+1, Lv3=+1(+extra secondary), Lv4=+2, Lv5=+3
  const bonus = [0, 0, 1, 1, 2, 3];
  return bonus[clamp(level, 1, 5)] ?? 0;
}

export function getMaxDrillsPerRound(trainingCenterLevel = 1): number {
  const slots = [1, 1, 2, 2, 3, 4];
  return slots[clamp(trainingCenterLevel, 1, 5)] ?? 1;
}

export const DRILL_CATALOG: Array<{
  id: SpecificDrillType;
  label: Record<Language, string>;
  desc: Record<Language, string>;
  primaryAttr: keyof Player['attrs'];
  secondaryAttr?: keyof Player['attrs'];
  baseFatigue: number;
}> = [
  {
    id: 'shoot_3pt',
    label: { 'pt-BR': 'Laboratório de 3 Pontos', en: '3PT Catch & Shoot Lab' },
    desc: {
      'pt-BR': '+XP forte em 3PT e lapida arremessadores de volume (Chucker → Perímetro)',
      en: '+High 3PT XP & disciplines volume chuckers (Chucker → Perimeter)',
    },
    primaryAttr: 'tpt',
    baseFatigue: 9,
  },
  {
    id: 'post_footwork',
    label: { 'pt-BR': 'Footwork & Garrafão', en: 'Low-Post Footwork & Glass' },
    desc: {
      'pt-BR': '+XP em Finalização (INS) + Rebote (REB)',
      en: '+Inside Finishing (INS) & Rebounding (REB) XP',
    },
    primaryAttr: 'ins',
    secondaryAttr: 'reb',
    baseFatigue: 11,
  },
  {
    id: 'pnr_reads',
    label: { 'pt-BR': 'Leitura de Pick & Roll', en: 'Pick & Roll Film & Reads' },
    desc: {
      'pt-BR': '+XP em Criação (PLY) e reduz egoísmo (Chucker → Equilibrado)',
      en: '+Playmaking (PLY) XP & improves shot selection (Chucker → Balanced)',
    },
    primaryAttr: 'ply',
    baseFatigue: 8,
  },
  {
    id: 'lockdown_def',
    label: { 'pt-BR': 'Defesa Individual & Cobertura', en: 'Lockdown Defense & Closeouts' },
    desc: {
      'pt-BR': '+XP em Defesa (DEF) + Explosão Física (PHY)',
      en: '+Defense (DEF) & Physicality (PHY) XP',
    },
    primaryAttr: 'def',
    secondaryAttr: 'phy',
    baseFatigue: 12,
  },
  {
    id: 'versatility_pos',
    label: { 'pt-BR': 'Treino de 2ª Posição (Tático)', en: 'Secondary Position Clinic' },
    desc: {
      'pt-BR': 'Desbloqueia nova 2ª Posição em 2 sessões (zera penalidade fora de posição!)',
      en: 'Unlocks new Secondary Position in 2 sessions (removes out-of-position penalty!)',
    },
    primaryAttr: 'def',
    secondaryAttr: 'ply',
    baseFatigue: 10,
  },
];

function applyXpAndMaybeLevelUp(
  state: LeagueState,
  player: Player,
  attrKey: keyof Player['attrs'],
  xpGain: number,
  rng: Rng,
  notifyNews = true,
): boolean {
  if (xpGain <= 0 || player.attrs[attrKey] >= 99) return false;

  // Players past potential cap still can refine individual technical flaws slowly up to age 31,
  // while young/prime players below potential progress at full speed.
  const headroom = player.potential - player.ovr;
  const capFactor =
    headroom >= 4 ? 1.0 :
    headroom >= 1 ? 0.85 :
    player.age <= 29 ? 0.45 : 0.22;

  const currentXp = player.xp ?? 0;
  const nextXp = currentXp + xpGain * capFactor;

  if (nextXp >= 100) {
    player.xp = Math.round(nextXp - 100);
    const prevAttr = player.attrs[attrKey];
    const prevOvr = player.ovr;
    player.attrs[attrKey] = clamp(prevAttr + 1, 35, 99);
    player.ovr = calcOvr(player.attrs, player.pos);
    if (player.ovr > player.potential) {
      player.potential = player.ovr;
    }
    const label = ATTR_LABEL[attrKey];
    const ovrTag = player.ovr > prevOvr ? ` (OVR ${prevOvr}→${player.ovr})` : '';
    player.lastGainNote = {
      'pt-BR': `+1 ${label} (${prevAttr}→${player.attrs[attrKey]})${ovrTag}`,
      en: `+1 ${label} (${prevAttr}→${player.attrs[attrKey]})${ovrTag}`,
    };

    if (notifyNews && player.teamId === state.userTeamId) {
      state.news.unshift({
        id: uid('n', rng),
        season: state.season,
        round: state.round,
        text: {
          'pt-BR': `Evolução no CT: ${player.name} subiu +1 em ${label} (${prevAttr} → ${player.attrs[attrKey]})${ovrTag}!`,
          en: `Training Breakthrough: ${player.name} gained +1 ${label} (${prevAttr} → ${player.attrs[attrKey]})${ovrTag}!`,
        },
      });
      if (state.news.length > 60) state.news = state.news.slice(0, 60);
    }
    return true;
  }

  player.xp = Math.round(nextXp);
  return false;
}

export function assignPlayerMentor(
  state: LeagueState,
  menteeId: string,
  mentorId: string | null,
): { ok: boolean; reason?: 'invalid' | 'age' | 'no_trait' } {
  const mentee = state.players.find((p) => p.id === menteeId && p.teamId === state.userTeamId);
  if (!mentee) return { ok: false, reason: 'invalid' };
  if (!mentorId) {
    mentee.mentorId = null;
    return { ok: true };
  }
  if (mentee.age > 25) return { ok: false, reason: 'age' };
  const mentor = state.players.find(
    (p) => p.id === mentorId && p.teamId === state.userTeamId && p.id !== mentee.id,
  );
  if (!mentor || mentor.age < 27) return { ok: false, reason: 'age' };
  if (!mentor.trait) return { ok: false, reason: 'no_trait' };

  mentee.mentorId = mentor.id;
  mentee.mentorProgress = mentee.mentorProgress ?? 0;
  return { ok: true };
}

export function runSpecificDrill(
  state: LeagueState,
  playerId: string,
  drillId: SpecificDrillType,
  targetPos?: Position,
  rng: Rng = Math.random,
): { ok: boolean; reason?: 'not_found' | 'injured' | 'exhausted' | 'limit' | 'same_pos'; leveledUp?: boolean; unlockedNote?: Record<Language, string> } {
  const tcLvl = state.facilities?.trainingCenter ?? 1;
  const medLvl = state.facilities?.medicalLab ?? 1;
  const maxDrills = getMaxDrillsPerRound(tcLvl);
  const used = state.drillsUsedThisRound ?? 0;
  if (used >= maxDrills) return { ok: false, reason: 'limit' };

  const player = state.players.find((p) => p.id === playerId && p.teamId === state.userTeamId);
  if (!player) return { ok: false, reason: 'not_found' };
  if ((player.injuryGamesLeft ?? 0) > 0) return { ok: false, reason: 'injured' };
  if (player.fatigue >= 82) return { ok: false, reason: 'exhausted' };

  const drill = DRILL_CATALOG.find((d) => d.id === drillId);
  if (!drill) return { ok: false, reason: 'not_found' };

  if (drillId === 'versatility_pos') {
    const desired = targetPos ?? getSecondaryPos(player.pos) ?? 'SF';
    if (desired === player.pos || desired === player.secondaryPos) {
      return { ok: false, reason: 'same_pos' };
    }
    if (player.posDrillTarget !== desired) {
      player.posDrillTarget = desired;
      player.posDrillProgress = 0;
    }
  }

  state.drillsUsedThisRound = used + 1;
  const fatigueCost = Math.max(4, drill.baseFatigue - Math.max(0, medLvl - 1));
  player.fatigue = clamp(player.fatigue + fatigueCost, 0, 100);

  const mult = getTrainingCenterXpMultiplier(tcLvl);
  const mentorBonus = player.mentorId ? 1.2 : 1.0;
  const ageFactor = player.age <= 23 ? 1.18 : player.age <= 28 ? 1.0 : 0.78;
  const primaryXp = Math.round(46 * mult * mentorBonus * ageFactor);

  let leveledUp = applyXpAndMaybeLevelUp(state, player, drill.primaryAttr, primaryXp, rng, true);
  if (drill.secondaryAttr && !leveledUp) {
    // Secondary attribute gets direct micro-boost chance on high CT levels
    if (tcLvl >= 3 && rng() < 0.25 && player.attrs[drill.secondaryAttr] < 99) {
      player.attrs[drill.secondaryAttr] += 1;
      player.ovr = calcOvr(player.attrs, player.pos);
      leveledUp = true;
    }
  }

  let unlockedNote: Record<Language, string> | undefined;

  // Discipline track: reforms selfish 'Chucker' tendency
  if ((drillId === 'shoot_3pt' || drillId === 'pnr_reads') && player.tendency === 'Chucker') {
    player.disciplineProgress = clamp((player.disciplineProgress ?? 0) + 50, 0, 100);
    if (player.disciplineProgress >= 100) {
      const nextTendency = drillId === 'shoot_3pt' ? 'Perimeter' : 'Balanced';
      player.tendency = nextTendency;
      player.disciplineProgress = 0;
      unlockedNote = {
        'pt-BR': `${player.name} evoluiu leitura tática: deixou de ser Volume Alto (Chucker)!`,
        en: `${player.name} improved shot discipline: no longer a Chucker!`,
      };
      player.lastGainNote = unlockedNote;
      state.news.unshift({
        id: uid('n', rng),
        season: state.season,
        round: state.round,
        text: unlockedNote,
      });
    }
  }

  // Secondary position track
  if (drillId === 'versatility_pos' && player.posDrillTarget) {
    const step = tcLvl >= 4 ? 60 : 50;
    player.posDrillProgress = clamp((player.posDrillProgress ?? 0) + step, 0, 100);
    if (player.posDrillProgress >= 100) {
      const newSec = player.posDrillTarget;
      player.secondaryPos = newSec;
      player.posDrillTarget = null;
      player.posDrillProgress = 0;
      unlockedNote = {
        'pt-BR': `${player.name} agora domina a 2ª posição ${newSec} (${player.pos}/${newSec}) sem penalidade!`,
        en: `${player.name} unlocked secondary position ${newSec} (${player.pos}/${newSec}) with zero penalty!`,
      };
      player.lastGainNote = unlockedNote;
      state.news.unshift({
        id: uid('n', rng),
        season: state.season,
        round: state.round,
        text: unlockedNote,
      });
    }
  }

  return { ok: true, leveledUp, unlockedNote };
}

export function awardMatchAndRoundDevelopment(
  state: LeagueState,
  boxes: BoxScore[],
  isFullRoundTick: boolean,
  rng: Rng,
) {
  const playerMap = new Map(state.players.map((p) => [p.id, p]));
  const userTcMult = getTrainingCenterXpMultiplier(state.facilities?.trainingCenter ?? 1);

  for (const box of boxes) {
    for (const line of [...box.home.players, ...box.away.players]) {
      if (line.minutes <= 0) continue;
      const p = playerMap.get(line.playerId);
      if (!p) continue;

      const isUser = p.teamId === state.userTeamId;
      const ageMult =
        p.age <= 22 ? 1.25 :
        p.age <= 25 ? 1.05 :
        p.age <= 29 ? 0.78 :
        p.age <= 32 ? 0.42 : 0.15;

      const minFactor = clamp(line.minutes / 26, 0.2, 1.35);
      const impact = Math.max(0, line.pts * 0.35 + line.reb * 0.4 + line.ast * 0.5 + (line.stl + line.blk) * 0.8 - line.tov * 0.4);
      const perfBonus = clamp(impact / 18, 0.6, 1.45);
      const mentorMult = isUser && p.mentorId ? 1.25 : 1.0;
      const tcMult = isUser ? userTcMult : 1.08;

      const xpEarned = 8.5 * minFactor * perfBonus * ageMult * tcMult * mentorMult;
      const attrKey = ATTR_KEY_MAP[p.trainingFocus];
      applyXpAndMaybeLevelUp(state, p, attrKey, xpEarned, rng, isUser);
    }
  }

  if (!isFullRoundTick) return;

  // Reset per-round drill quota & advance G-League + Mentorship tracks
  state.drillsUsedThisRound = 0;

  for (const p of state.players) {
    const isUser = p.teamId === state.userTeamId;
    if (p.inGLeague && p.age <= 23) {
      const glXp = 22 * (isUser ? userTcMult : 1.05);
      applyXpAndMaybeLevelUp(state, p, ATTR_KEY_MAP[p.trainingFocus], glXp, rng, isUser);
    }

    if (isUser && p.mentorId) {
      const mentor = playerMap.get(p.mentorId);
      if (!mentor || mentor.teamId !== state.userTeamId || !mentor.trait) {
        p.mentorId = null;
      } else if (p.trait !== mentor.trait) {
        const gain = Math.round(9 * userTcMult);
        p.mentorProgress = clamp((p.mentorProgress ?? 0) + gain, 0, 100);
        if (p.mentorProgress >= 100 && !p.trait) {
          p.trait = mentor.trait;
          p.mentorProgress = 0;
          const note = {
            'pt-BR': `Mentoria concluída! ${p.name} herdou a trait "${mentor.trait}" de ${mentor.name}!`,
            en: `Mentorship complete! ${p.name} inherited trait "${mentor.trait}" from ${mentor.name}!`,
          };
          p.lastGainNote = note;
          state.news.unshift({
            id: uid('n', rng),
            season: state.season,
            round: state.round,
            text: note,
          });
        }
      }
    }
  }
}

export function runOffseasonPlayerProgression(state: LeagueState, rng: Rng) {
  const tcLevel = state.facilities?.trainingCenter ?? 1;
  const campBonus = getOffseasonCampBonus(tcLevel);
  const userGains: string[] = [];

  for (const p of state.players) {
    const prevOvr = p.ovr;
    p.age += 1;
    p.fatigue = 0;
    p.injuryGamesLeft = 0;
    p.tradeCooldownUntilRound = 0;
    p.contractYears -= 1;
    p.lastGainNote = null;

    const isUser = p.teamId === state.userTeamId;
    const focusedKey = ATTR_KEY_MAP[p.trainingFocus];
    const userCamp = isUser ? campBonus : 0;

    if (p.age <= 25 && p.ovr < p.potential) {
      const gLeagueBonus = p.inGLeague ? 2 : 0;
      const playedGamesBonus = p.seasonStats.games >= 12 && p.seasonStats.minutes / Math.max(1, p.seasonStats.games) >= 18 ? 1 : 0;
      const growth = randInt(rng, 1, 2) + userCamp + gLeagueBonus + playedGamesBonus;
      p.attrs[focusedKey] = clamp(p.attrs[focusedKey] + growth, 35, 99);

      const archetypeKey: keyof Player['attrs'] =
        p.trait === '3&D' ? (rng() < 0.5 ? 'tpt' : 'def') :
        p.trait === 'RimProtector' ? (rng() < 0.5 ? 'def' : 'reb') :
        p.trait === 'FloorGeneral' ? 'ply' :
        p.trait === 'GlassCleaner' ? 'reb' :
        p.trait === 'Slasher' ? 'ins' :
        p.tendency === 'Perimeter' ? 'tpt' :
        p.tendency === 'Interior' ? 'ins' :
        p.tendency === 'PassFirst' ? 'ply' :
        pick(rng, (Object.keys(p.attrs) as (keyof Player['attrs'])[]).filter((k) => k !== focusedKey));
      const secExtra = isUser && tcLevel >= 3 ? 1 : 0;
      p.attrs[archetypeKey] = clamp(p.attrs[archetypeKey] + randInt(rng, 1, p.inGLeague ? 3 : 2) + secExtra, 35, 99);
    } else if (p.age >= 26 && p.age <= 29 && p.ovr < p.potential) {
      // Prime technical refinement (fixes age 26 hard cliff!)
      const refine = randInt(rng, 1, 2) + (isUser && tcLevel >= 4 ? 1 : 0);
      p.attrs[focusedKey] = clamp(p.attrs[focusedKey] + refine, 35, 99);
    } else if (p.age >= 31) {
      const decline = p.age >= 34 ? randInt(rng, 2, 4) : randInt(rng, 1, 2);
      p.attrs.phy = clamp(p.attrs.phy - decline, 40, 99);
      p.attrs.def = clamp(p.attrs.def - Math.floor(decline / 2), 40, 99);
      if (p.age >= 35) {
        p.attrs.ins = clamp(p.attrs.ins - 1, 40, 99);
      }
    }

    if (p.age > 23) p.inGLeague = false;

    p.ovr = calcOvr(p.attrs, p.pos);
    if (p.ovr > p.potential) p.potential = p.ovr;

    const delta = p.ovr - prevOvr;
    if (isUser && delta > 0) {
      userGains.push(`${p.name.split(' ').slice(-1)[0]} (+${delta} OVR → ${p.ovr})`);
      p.lastGainNote = {
        'pt-BR': `Pré-Temporada: +${delta} OVR`,
        en: `Training Camp: +${delta} OVR`,
      };
    }

    if (p.contractYears <= 0) {
      p.teamId = null;
      p.salary = calcFairSalary(p.ovr, p.age);
      p.contractYears = 2;
      p.mentorId = null;
    }
    p.seasonStats = emptySeasonStats();
  }

  if (userGains.length > 0) {
    const summary = userGains.slice(0, 4).join(', ');
    state.news.unshift({
      id: uid('n', rng),
      season: state.season + 1,
      round: 1,
      text: {
        'pt-BR': `Relatório do CT (Lv.${tcLevel}): destaques da evolução — ${summary}.`,
        en: `Training Camp Report (Lv.${tcLevel}): top improvers — ${summary}.`,
      },
    });
  }
}
