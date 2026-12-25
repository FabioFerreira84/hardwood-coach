import type {
  DraftPick,
  DraftProspect,
  Language,
  LeagueState,
  Player,
  PlayerAttributes,
  Position,
  ScheduledGame,
  Team,
  Tendency,
  Trait,
} from '../types/game';
import {
  FIRST_NAMES,
  LAST_NAMES,
  SALARY_CAP,
} from '../i18n';
import { createInitialTeams } from '../data/teams';
import {
  calcFairSalary,
  calcOvr,
  defaultTrainingFocusForPos,
  emptySeasonStats,
  getSecondaryPos,
} from './playerUtils';
import { clamp, pick, randInt, shuffle, uid, type Rng } from '../utils/rng';

const POSITIONS: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
const TRAITS: Trait[] = [
  '3&D',
  'RimProtector',
  'FloorGeneral',
  'Clutch',
  'SixthMan',
  'GlassCleaner',
  'Slasher',
  'Microwave',
  'Q4Closer',
];
const TENDENCIES: Tendency[] = ['Balanced', 'Balanced', 'Perimeter', 'Interior', 'PassFirst', 'Chucker'];

function generateAttrsForPos(rng: Rng, pos: Position, targetOvr: number): PlayerAttributes {
  const base: Record<Position, PlayerAttributes> = {
    PG: { ins: -4, tpt: 3, ply: 9, def: -1, reb: -11, phy: 2 },
    SG: { ins: -1, tpt: 6, ply: 2, def: 0, reb: -7, phy: 2 },
    SF: { ins: 1, tpt: 2, ply: -2, def: 3, reb: -2, phy: 2 },
    PF: { ins: 4, tpt: -5, ply: -7, def: 2, reb: 6, phy: 0 },
    C:  { ins: 7, tpt: -12, ply: -10, def: 4, reb: 10, phy: -2 },
  };
  const b = base[pos];
  const noise = () => randInt(rng, -7, 7);
  return {
    ins: clamp(targetOvr + b.ins + noise(), 40, 99),
    tpt: clamp(targetOvr + b.tpt + noise(), 35, 99),
    ply: clamp(targetOvr + b.ply + noise(), 35, 99),
    def: clamp(targetOvr + b.def + noise(), 40, 99),
    reb: clamp(targetOvr + b.reb + noise(), 35, 99),
    phy: clamp(targetOvr + b.phy + noise(), 45, 99),
  };
}

function pickTraitForPos(rng: Rng, pos: Position, ovr: number): Trait | null {
  const chance = ovr >= 82 ? 0.85 : ovr >= 75 ? 0.55 : 0.25;
  if (rng() > chance) return null;
  // Rare specialist trait for bench scorers (keeps Q4Closer special instead of flooding every bench)
  if (pos !== 'C' && ovr >= 74 && ovr <= 86 && rng() < 0.08) {
    return 'Q4Closer';
  }
  if (pos === 'PG') return pick(rng, ['FloorGeneral', 'Clutch', 'Microwave', 'Slasher'] as const);
  if (pos === 'SG') return pick(rng, ['3&D', 'Microwave', 'Clutch', 'SixthMan', 'Slasher'] as const);
  if (pos === 'SF') return pick(rng, ['3&D', 'Slasher', 'Clutch', 'SixthMan'] as const);
  if (pos === 'PF') return pick(rng, ['GlassCleaner', '3&D', 'RimProtector', 'SixthMan'] as const);
  return pick(rng, ['RimProtector', 'GlassCleaner', 'SixthMan', 'Clutch'] as const);
}

function pickTendencyForPos(rng: Rng, pos: Position): Tendency {
  if (pos === 'PG') return pick(rng, ['PassFirst', 'PassFirst', 'Balanced', 'Perimeter', 'Chucker'] as const);
  if (pos === 'C' || pos === 'PF') return pick(rng, ['Interior', 'Interior', 'Balanced', 'Perimeter'] as const);
  return pick(rng, TENDENCIES);
}

export function generatePlayer(
  rng: Rng,
  pos: Position,
  targetOvr: number,
  age: number,
  teamId: string | null,
  targetMinutes: number,
  usedNames: Set<string>,
): Player {
  let name = `${pick(rng, FIRST_NAMES)} ${pick(rng, LAST_NAMES)}`;
  let tries = 0;
  while (usedNames.has(name) && tries < 20) {
    name = `${pick(rng, FIRST_NAMES)} ${pick(rng, LAST_NAMES)}`;
    tries++;
  }
  usedNames.add(name);

  const attrs = generateAttrsForPos(rng, pos, targetOvr);
  const ovr = calcOvr(attrs, pos);
  const potential = clamp(
    age <= 22 ? ovr + randInt(rng, 4, 15) : age <= 26 ? ovr + randInt(rng, 0, 7) : ovr + randInt(rng, 0, 2),
    ovr,
    99,
  );
  const trait = rng() < 0.05 ? pick(rng, TRAITS) : pickTraitForPos(rng, pos, ovr);
  const salary = calcFairSalary(ovr, age);
  const contractYears = age >= 32 ? randInt(rng, 1, 2) : randInt(rng, 1, 4);

  return {
    id: uid('p', rng),
    name,
    age,
    pos,
    secondaryPos: rng() < 0.65 ? getSecondaryPos(pos) : undefined,
    teamId,
    ovr,
    potential,
    attrs,
    trait,
    tendency: pickTendencyForPos(rng, pos),
    salary,
    contractYears,
    fatigue: 0,
    morale: randInt(rng, 68, 92),
    targetMinutes,
    trainingFocus: defaultTrainingFocusForPos(pos),
    seasonStats: emptySeasonStats(),
    careerStats: emptySeasonStats(),
    noTradeClause: ovr >= 90 && age >= 27,
  };
}

export function generateTeamRoster(rng: Rng, team: Team, usedNames: Set<string>): Player[] {
  // 10 players per team: 5 starters + 5 bench (leaves room up to 12 for FA/trades/draft)
  const tierShift =
    team.boardProfile === 'Contender' ? 2 : team.boardProfile === 'Rebuilder' ? -3 : 0;

  const starterSlots: { pos: Position; ovr: number; min: number }[] = [
    { pos: 'PG', ovr: randInt(rng, 78, 88) + tierShift, min: 32 },
    { pos: 'SG', ovr: randInt(rng, 76, 86) + tierShift, min: 31 },
    { pos: 'SF', ovr: randInt(rng, 75, 85) + tierShift, min: 30 },
    { pos: 'PF', ovr: randInt(rng, 74, 84) + tierShift, min: 29 },
    { pos: 'C',  ovr: randInt(rng, 75, 85) + tierShift, min: 28 },
  ];

  // Give each team 1 true franchise star
  const starIdx = randInt(rng, 0, 4);
  starterSlots[starIdx].ovr = clamp(starterSlots[starIdx].ovr + 5, 82, 94);
  starterSlots[starIdx].min = 35;

  const benchSlots: { pos: Position; ovr: number; min: number }[] = [
    { pos: 'PG', ovr: randInt(rng, 68, 76) + Math.floor(tierShift / 2), min: 18 },
    { pos: 'SG', ovr: randInt(rng, 68, 76) + Math.floor(tierShift / 2), min: 19 },
    { pos: 'SF', ovr: randInt(rng, 67, 75) + Math.floor(tierShift / 2), min: 18 },
    { pos: 'PF', ovr: randInt(rng, 67, 74) + Math.floor(tierShift / 2), min: 18 },
    { pos: 'C',  ovr: randInt(rng, 66, 74) + Math.floor(tierShift / 2), min: 17 },
  ];

  const allSlots = [...starterSlots, ...benchSlots];
  const players = allSlots.map((slot, idx) => {
    const age =
      team.boardProfile === 'Rebuilder'
        ? randInt(rng, 20, 27)
        : idx < 5
        ? randInt(rng, 23, 30)
        : randInt(rng, 21, 32);
    return generatePlayer(rng, slot.pos, clamp(slot.ovr, 62, 95), age, team.id, slot.min, usedNames);
  });

  // Ensure initial payroll stays healthy around cap (max $106M at start)
  const totalSal = players.reduce((s, p) => s + p.salary, 0);
  if (totalSal > SALARY_CAP + 4) {
    const scale = (SALARY_CAP - 4) / totalSal;
    for (const p of players) {
      p.salary = Math.max(1.2, Math.round(p.salary * scale * 10) / 10);
    }
  }
  return players;
}

export function computeScoutedRanges(
  ovr: number,
  potential: number,
  scoutingLevel: number,
  rng: Rng,
): Pick<DraftProspect, 'scoutedOvrMin' | 'scoutedOvrMax' | 'scoutedPotMin' | 'scoutedPotMax'> {
  // Fog of war based on scoutingLevel (1..5)
  const fog = Math.max(1, 7 - scoutingLevel); // L1: ±6, L5: ±2
  const err1 = randInt(rng, -fog, fog);
  const err2 = randInt(rng, -fog, fog);
  const scoutedOvrMin = clamp(ovr + Math.min(err1, 0) - Math.floor(fog / 2), 45, 95);
  const scoutedOvrMax = clamp(ovr + Math.max(err1, 0) + Math.floor(fog / 2), scoutedOvrMin, 99);
  const scoutedPotMin = clamp(potential + Math.min(err2, 0) - fog, 55, 96);
  const scoutedPotMax = clamp(potential + Math.max(err2, 0) + fog, scoutedPotMin, 99);
  return { scoutedOvrMin, scoutedOvrMax, scoutedPotMin, scoutedPotMax };
}

export function generateDraftClass(
  rng: Rng,
  scoutingLevel: number,
  usedNames: Set<string>,
  size = 36,
): DraftProspect[] {
  const classStrength = pick(rng, [-3, 0, 0, 2, 4] as const); // real variance between draft classes!
  const prospects: DraftProspect[] = [];

  for (let i = 0; i < size; i++) {
    const pos = POSITIONS[i % POSITIONS.length];
    const isUnicorn = i === 0 && rng() < 0.35;
    const baseTarget = isUnicorn
      ? randInt(rng, 77, 82)
      : i < 4
      ? randInt(rng, 72, 77)
      : i < 12
      ? randInt(rng, 67, 73)
      : i < 24
      ? randInt(rng, 63, 69)
      : randInt(rng, 58, 65);
    const targetOvr = clamp(baseTarget + classStrength, 55, 83);
    const age = randInt(rng, 19, 22);
    const p = generatePlayer(rng, pos, targetOvr, age, null, 18, usedNames);
    p.potential = clamp(
      isUnicorn ? randInt(rng, 91, 98) : p.ovr + randInt(rng, 6, 18) + (rng() < 0.12 ? 6 : 0),
      p.ovr + 4,
      98,
    );
    p.contractYears = 3;
    p.salary = Math.round(clamp(4.8 - i * 0.11, 1.4, 5.2) * 10) / 10;

    const scouted = computeScoutedRanges(p.ovr, p.potential, scoutingLevel, rng);

    prospects.push({
      ...p,
      ...scouted,
      projectedRank: i + 1,
      draftedByTeamId: null,
    });
  }

  // Sort by perceived midpoint + noise so hidden gems & busts exist
  prospects.sort((a, b) => {
    const scoreA = (a.scoutedOvrMin + a.scoutedOvrMax) * 0.6 + (a.scoutedPotMin + a.scoutedPotMax) * 0.4;
    const scoreB = (b.scoutedOvrMin + b.scoutedOvrMax) * 0.6 + (b.scoutedPotMin + b.scoutedPotMax) * 0.4;
    return scoreB - scoreA;
  });

  prospects.forEach((p, idx) => {
    p.projectedRank = idx + 1;
  });

  return prospects;
}

/**
 * Generates a balanced 30-round schedule for 16 teams:
 * 15 unique opponents × 2 games (1 home, 1 away) = 30 games per team, 240 total games.
 * Uses the circle method (round-robin) so every team plays exactly once per round.
 */
export function generateSchedule(rng: Rng, teams: Team[]): ScheduledGame[] {
  const ids = shuffle(rng, teams.map((t) => t.id));
  const n = ids.length; // 16
  const halfRounds = n - 1; // 15
  const schedule: ScheduledGame[] = [];

  const rotating = [...ids];
  for (let r = 0; r < halfRounds; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = rotating[i];
      const b = rotating[n - 1 - i];
      const swap = (r + i) % 2 === 1;
      const home = swap ? b : a;
      const away = swap ? a : b;

      schedule.push({
        id: `g_${r + 1}_${i}`,
        round: r + 1,
        homeTeamId: home,
        awayTeamId: away,
        played: false,
      });

      schedule.push({
        id: `g_${r + 1 + halfRounds}_${i}`,
        round: r + 1 + halfRounds,
        homeTeamId: away,
        awayTeamId: home,
        played: false,
      });
    }

    // Rotate all except index 0
    const last = rotating.pop()!;
    rotating.splice(1, 0, last);
  }

  schedule.sort((a, b) => a.round - b.round);
  return schedule;
}

export function generateInitialPicks(teams: Team[], startSeason: number): DraftPick[] {
  const picks: DraftPick[] = [];
  for (let s = startSeason; s <= startSeason + 2; s++) {
    for (const round of [1, 2] as const) {
      for (const team of teams) {
        picks.push({
          id: `pk_${s}_r${round}_${team.id}`,
          season: s,
          round,
          originalTeamId: team.id,
          ownerTeamId: team.id,
        });
      }
    }
  }
  return picks;
}

export function createNewLeague(rng: Rng, userTeamId: string, language: Language = 'pt-BR'): LeagueState {
  const teams = createInitialTeams();
  const usedNames = new Set<string>();
  const players: Player[] = [];

  for (const team of teams) {
    players.push(...generateTeamRoster(rng, team, usedNames));
  }

  // Add 18 Free Agents
  for (let i = 0; i < 18; i++) {
    const pos = POSITIONS[i % POSITIONS.length];
    const ovr = randInt(rng, 65, 79);
    const age = randInt(rng, 22, 33);
    const fa = generatePlayer(rng, pos, ovr, age, null, 18, usedNames);
    fa.contractYears = 1;
    players.push(fa);
  }

  const schedule = generateSchedule(rng, teams);
  const picks = generateInitialPicks(teams, 1);
  const draftClass = generateDraftClass(rng, 2, usedNames);

  return {
    version: 2,
    language,
    season: 1,
    phase: 'REGULAR',
    round: 1,
    userTeamId,
    salaryCap: SALARY_CAP,
    scoutingLevel: 2,
    budget: 18,
    facilities: {
      trainingCenter: 1,
      medicalLab: 1,
      arena: 1,
    },
    teams,
    players,
    schedule,
    picks,
    playoffs: [],
    draftClass,
    draftOrder: [],
    draftPickIndex: 0,
    history: [],
    records: {
      singleGamePts: null,
      singleGameReb: null,
      singleGameAst: null,
      careerPts: null,
      careerReb: null,
      careerAst: null,
      careerTripleDoubles: null,
    },
    lastBoxScore: null,
    news: [
      {
        id: uid('n', rng),
        season: 1,
        round: 1,
        text: {
          'pt-BR': 'Temporada 1 aberta! 16 franquias disputam o título da Hardwood Coach.',
          en: 'Season 1 tips off! 16 franchises chase the Hardwood Coach title.',
        },
      },
    ],
  };
}
