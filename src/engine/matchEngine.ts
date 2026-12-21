import type {
  BoxScore,
  PlayEvent,
  Player,
  PlayerBoxLine,
  Team,
  TeamBoxScore,
} from '../types/game';
import { clamp, type Rng } from '../utils/rng';
import { analyzeTeamChemistry } from './chemistry';

interface LivePlayerState {
  player: Player;
  line: PlayerBoxLine;
  onCourt: boolean;
  stamina: number; // 0..100 (100 = fresh)
}

interface LiveTeamState {
  team: Team;
  players: LivePlayerState[];
  quarterScores: number[];
  score: number;
  timeoutsLeft: number;
  teamFoulsQuarter: number;
  momentum: number; // positive = hot streak
  runPoints: number; // consecutive unanswered points
  autoSubs: boolean;
  homeEdgeBonus: number;
  synergyBonus: ReturnType<typeof analyzeTeamChemistry>['activeBonus'];
}

export interface LiveMatchSession {
  gameId: string;
  home: LiveTeamState;
  away: LiveTeamState;
  quarter: number; // 1..4, 5+ for OT
  finished: boolean;
  overtimes: number;
  events: PlayEvent[];
  lastScorerSide: 'home' | 'away' | null;
}

function initTeamState(team: Team, roster: Player[]): LiveTeamState {
  const available = roster.filter((p) => (p.injuryGamesLeft ?? 0) <= 0 && !p.inGLeague);
  const healthy = roster.filter((p) => (p.injuryGamesLeft ?? 0) <= 0);
  const activePool = available.length >= 5 ? available : healthy.length >= 5 ? healthy : roster;
  const sorted = [...activePool].sort((a, b) => {
    const scoreA = a.targetMinutes * 0.5 + a.ovr * 0.5 - a.fatigue * 0.25;
    const scoreB = b.targetMinutes * 0.5 + b.ovr * 0.5 - b.fatigue * 0.25;
    return scoreB - scoreA;
  });

  // Ensure positional sanity in starting 5 by picking best available (fallback pure top 5)
  const starters = new Set(sorted.slice(0, 5).map((p) => p.id));

  const players: LivePlayerState[] = sorted.map((player) => ({
    player,
    onCourt: starters.has(player.id),
    stamina: clamp(100 - player.fatigue * 0.55, 55, 100),
    line: {
      playerId: player.id,
      name: player.name,
      pos: player.pos,
      minutes: 0,
      pts: 0,
      reb: 0,
      ast: 0,
      stl: 0,
      blk: 0,
      tov: 0,
      pf: 0,
      fgm: 0,
      fga: 0,
      tpm: 0,
      tpa: 0,
      ftm: 0,
      fta: 0,
      fouledOut: false,
    },
  }));

  const chemistry = analyzeTeamChemistry(roster, team.tactics);

  return {
    team,
    players,
    quarterScores: [],
    score: 0,
    timeoutsLeft: 4,
    teamFoulsQuarter: 0,
    momentum: 0,
    runPoints: 0,
    autoSubs: true,
    homeEdgeBonus: 0,
    synergyBonus: chemistry.activeBonus,
  };
}

function getOnCourt(state: LiveTeamState): LivePlayerState[] {
  return state.players.filter((p) => p.onCourt);
}

function getAvailableBench(state: LiveTeamState): LivePlayerState[] {
  return state.players
    .filter((p) => !p.onCourt && !p.line.fouledOut)
    .sort((a, b) => {
      const scoreA = a.player.ovr * 0.6 + a.stamina * 0.4;
      const scoreB = b.player.ovr * 0.6 + b.stamina * 0.4;
      return scoreB - scoreA;
    });
}

function ensureFiveOnCourt(state: LiveTeamState) {
  const on = getOnCourt(state);
  if (on.length >= 5) return;
  const bench = getAvailableBench(state);
  for (let i = 0; i < bench.length && getOnCourt(state).length < 5; i++) {
    bench[i].onCourt = true;
  }
  // Emergency NBA rule: if still < 5 due to excessive foul-outs, allow fouled-out player with lowest fouls to remain
  if (getOnCourt(state).length < 5) {
    const emergency = state.players
      .filter((p) => !p.onCourt)
      .sort((a, b) => a.line.pf - b.line.pf);
    for (let i = 0; i < emergency.length && getOnCourt(state).length < 5; i++) {
      emergency[i].onCourt = true;
    }
  }
}

function autoRotate(session: LiveMatchSession, state: LiveTeamState, quarter: number, clockSec: number) {
  if (!state.autoSubs) {
    ensureFiveOnCourt(state);
    return;
  }
  const isCrunch = quarter >= 4 && clockSec <= 180;
  const bench = getAvailableBench(state);
  if (bench.length === 0) return;

  for (const onP of getOnCourt(state)) {
    const foulRisk =
      (quarter === 1 && onP.line.pf >= 2) ||
      (quarter === 2 && onP.line.pf >= 3) ||
      (quarter === 3 && onP.line.pf >= 4);
    const tired = onP.stamina < (isCrunch ? 22 : 42);
    const wantsBench =
      !isCrunch &&
      onP.player.targetMinutes < 24 &&
      onP.line.minutes >= onP.player.targetMinutes * 0.85;

    if (onP.line.fouledOut || foulRisk || tired || wantsBench) {
      const candidate = bench.find((b) => b.stamina >= onP.stamina + 8 && !b.onCourt);
      if (candidate) {
        onP.onCourt = false;
        candidate.onCourt = true;
        addEvent(session, {
          quarter,
          clockSec,
          teamId: state.team.id,
          type: 'SUB',
          text: {
            'pt-BR': `Auto-Sub (${state.team.abbr}): entra ${candidate.player.name}, sai ${onP.player.name}.`,
            en: `Auto-Sub (${state.team.abbr}): ${candidate.player.name} in for ${onP.player.name}.`,
          },
        });
      }
    }
  }
  ensureFiveOnCourt(state);
}

function effectiveAttr(p: LivePlayerState, val: number, isClutch: boolean, isHome: boolean, homeEdgeBonus = 0): number {
  const fatiguePenalty = p.stamina < 45 ? (45 - p.stamina) * 0.28 : 0;
  const clutchBoost = isClutch && p.player.trait === 'Clutch' ? 6 : 0;
  const microwaveBoost = p.player.trait === 'Microwave' && p.line.pts >= 10 ? 4 : 0;
  const sixthManBoost = p.player.trait === 'SixthMan' && p.line.minutes <= 24 ? 3.5 : 0;
  const homeBoost = isHome ? 1.8 + homeEdgeBonus : 0;
  return clamp(val - fatiguePenalty + clutchBoost + microwaveBoost + sixthManBoost + homeBoost, 25, 105);
}

function calcUsageWeight(p: LivePlayerState): number {
  const base = Math.max(10, p.player.ovr - 35);
  const t = p.player.tendency;
  const mult =
    t === 'Chucker' ? 1.45 :
    t === 'Perimeter' ? 1.15 :
    t === 'Interior' ? 1.15 :
    t === 'PassFirst' ? 0.78 :
    1.0;
  return base * mult;
}

function weightedPick<T>(rng: Rng, items: T[], weights: number[]): T {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function pickRebounder(rng: Rng, team: LiveTeamState, isHome: boolean): LivePlayerState {
  const on = getOnCourt(team);
  const rebMult = 1 + team.synergyBonus.rebBoost;
  const weights = on.map((p) => {
    let w = effectiveAttr(p, p.player.attrs.reb, false, isHome, team.homeEdgeBonus);
    if (p.player.trait === 'GlassCleaner') w *= 1.35;
    return Math.pow(Math.max(15, w * rebMult), 1.45);
  });
  return weightedPick(rng, on, weights);
}

function pickDefender(rng: Rng, defTeam: LiveTeamState, isHome: boolean): LivePlayerState {
  const on = getOnCourt(defTeam);
  const weights = on.map((p) => {
    let w = effectiveAttr(p, p.player.attrs.def, false, isHome);
    if (p.player.trait === '3&D' || p.player.trait === 'RimProtector') w *= 1.25;
    return Math.max(10, w);
  });
  return weightedPick(rng, on, weights);
}

function teamSchemeMod(off: Team, def: Team): { threeRate: number; threePct: number; twoPct: number; tovRate: number } {
  let threeRate = 0.38;
  let threePct = 0;
  let twoPct = 0;
  let tovRate = 0;

  // Offense focus
  if (off.tactics.offense === 'Perimeter') {
    threeRate += 0.11;
    threePct += 0.015;
    twoPct -= 0.01;
  } else if (off.tactics.offense === 'Paint') {
    threeRate -= 0.10;
    twoPct += 0.025;
  } else if (off.tactics.offense === 'Iso') {
    threeRate -= 0.03;
    tovRate += 0.015;
  }

  // Defense matchup counters (fit matters!)
  if (def.tactics.defense === 'Zone') {
    twoPct -= 0.025;
    threePct += 0.03; // zone leaves corner 3s open
  } else if (def.tactics.defense === 'Drop') {
    twoPct -= 0.03; // protects paint
    threePct += 0.022;
  } else if (def.tactics.defense === 'Switch') {
    threePct -= 0.022;
    twoPct += 0.012; // mismatches inside
  }

  return { threeRate, threePct, twoPct, tovRate };
}

function addEvent(session: LiveMatchSession, event: Omit<PlayEvent, 'homeScore' | 'awayScore'>) {
  session.events.push({
    ...event,
    homeScore: session.home.score,
    awayScore: session.away.score,
  });
}

function awardRunCheck(session: LiveMatchSession, scoringSide: 'home' | 'away', pts: number, clockSec: number) {
  const scorer = scoringSide === 'home' ? session.home : session.away;
  const other = scoringSide === 'home' ? session.away : session.home;

  if (session.lastScorerSide === scoringSide) {
    scorer.runPoints += pts;
  } else {
    scorer.runPoints = pts;
    other.runPoints = 0;
    session.lastScorerSide = scoringSide;
  }
  scorer.momentum = clamp(scorer.momentum + pts * 0.18, -4, 4);
  other.momentum = clamp(other.momentum - pts * 0.12, -4, 4);

  if (scorer.runPoints >= 8 && scorer.runPoints - pts < 8) {
    addEvent(session, {
      quarter: session.quarter,
      clockSec,
      teamId: scorer.team.id,
      type: 'RUN',
      text: {
        'pt-BR': `Sequência quente do ${scorer.team.abbr}: ${scorer.runPoints}-0!`,
        en: `${scorer.team.abbr} on a ${scorer.runPoints}-0 scoring run!`,
      },
    });
  }
}

function simulatePossession(
  rng: Rng,
  session: LiveMatchSession,
  offSide: 'home' | 'away',
  clockSec: number,
  isClutch: boolean,
) {
  const off = offSide === 'home' ? session.home : session.away;
  const def = offSide === 'home' ? session.away : session.home;
  const offHome = offSide === 'home';
  const defHome = !offHome;

  ensureFiveOnCourt(off);
  ensureFiveOnCourt(def);

  const onOff = getOnCourt(off);
  const onDef = getOnCourt(def);

  const shooter = weightedPick(rng, onOff, onOff.map(calcUsageWeight));
  const defender = pickDefender(rng, def, defHome);
  const mod = teamSchemeMod(off.team, def.team);

  const clutchSyn = isClutch ? off.synergyBonus.clutchBoost : 0;
  const shooterPly = effectiveAttr(shooter, shooter.player.attrs.ply, isClutch, offHome, off.homeEdgeBonus) + clutchSyn;
  const shooterIns = effectiveAttr(shooter, shooter.player.attrs.ins, isClutch, offHome, off.homeEdgeBonus) + clutchSyn;
  const shooterTpt = effectiveAttr(shooter, shooter.player.attrs.tpt, isClutch, offHome, off.homeEdgeBonus) + clutchSyn;
  const defVal = effectiveAttr(defender, defender.player.attrs.def, isClutch, defHome, def.homeEdgeBonus) + def.synergyBonus.defBoost;
  const teamDefAvg =
    onDef.reduce((s, p) => s + effectiveAttr(p, p.player.attrs.def, isClutch, defHome, def.homeEdgeBonus) + def.synergyBonus.defBoost, 0) / onDef.length;

  // Turnover check
  const passBonus = onOff.some((p) => p.player.trait === 'FloorGeneral') ? -0.02 : 0;
  const tovProb = clamp(
    0.132 + mod.tovRate + passBonus + (teamDefAvg - shooterPly) * 0.0014,
    0.065,
    0.22,
  );
  if (rng() < tovProb) {
    shooter.line.tov++;
    const isSteal = rng() < 0.56;
    if (isSteal) {
      defender.line.stl++;
      addEvent(session, {
        quarter: session.quarter,
        clockSec,
        teamId: def.team.id,
        type: 'STEAL',
        text: {
          'pt-BR': `${defender.player.name} (${def.team.abbr}) rouba a bola de ${shooter.player.name}!`,
          en: `${defender.player.name} (${def.team.abbr}) steals it from ${shooter.player.name}!`,
        },
      });
    } else {
      addEvent(session, {
        quarter: session.quarter,
        clockSec,
        teamId: off.team.id,
        type: 'TOV',
        text: {
          'pt-BR': `Turnover de ${shooter.player.name} (${off.team.abbr}).`,
          en: `Turnover by ${shooter.player.name} (${off.team.abbr}).`,
        },
      });
    }
    return;
  }

  // Decide 3PT vs 2PT based on team scheme + shooter tendency
  let threeProb = mod.threeRate;
  if (shooter.player.tendency === 'Perimeter') threeProb += 0.16;
  else if (shooter.player.tendency === 'Interior') threeProb -= 0.22;
  else if (shooter.player.tendency === 'Chucker') threeProb += 0.06;
  if (shooter.player.trait === '3&D') threeProb += 0.14;
  if (shooter.player.trait === 'Slasher') threeProb -= 0.16;
  if (shooter.player.attrs.tpt >= 82) threeProb += 0.08;
  if (shooter.player.attrs.tpt <= 58) threeProb -= 0.18;
  threeProb = clamp(threeProb, 0.05, 0.72);

  const isThree = rng() < threeProb;
  const momentumBoost = off.momentum * 0.008;

  // Foul check
  const foulProb = isThree ? 0.045 : 0.19;
  const fouled = rng() < foulProb;
  if (fouled) {
    defender.line.pf++;
    def.teamFoulsQuarter++;
    if (defender.line.pf >= 6) {
      defender.line.fouledOut = true;
      defender.onCourt = false;
      ensureFiveOnCourt(def);
    }
  }

  // Assist helper
  const maybeAssist = () => {
    const teammates = onOff.filter((p) => p.player.id !== shooter.player.id);
    if (teammates.length === 0) return null;
    const astChance = onOff.some((p) => p.player.trait === 'FloorGeneral') ? 0.68 : 0.56;
    if (rng() > astChance) return null;
    const passer = weightedPick(
      rng,
      teammates,
      teammates.map((p) => Math.max(15, p.player.attrs.ply) + (p.player.tendency === 'PassFirst' ? 28 : 0)),
    );
    passer.line.ast++;
    return passer;
  };

  if (isThree) {
    const makeProb = clamp(
      0.345 + (shooterTpt - 72) * 0.0042 - (defVal - 72) * 0.0018 + mod.threePct + off.synergyBonus.threePct + momentumBoost,
      0.18,
      0.56,
    );
    if (fouled && rng() > makeProb) {
      // Shooting foul on 3PT -> 3 free throws
      const ftPct = clamp(0.68 + shooterTpt * 0.0022, 0.55, 0.94);
      let made = 0;
      for (let i = 0; i < 3; i++) {
        shooter.line.fta++;
        if (rng() < ftPct) {
          shooter.line.ftm++;
          made++;
        }
      }
      if (made > 0) {
        shooter.line.pts += made;
        off.score += made;
        awardRunCheck(session, offSide, made, clockSec);
      }
      addEvent(session, {
        quarter: session.quarter,
        clockSec,
        teamId: off.team.id,
        type: 'FOUL',
        text: {
          'pt-BR': `Falta no chute de 3! ${shooter.player.name} converte ${made}/3 lances livres.`,
          en: `3PT shooting foul! ${shooter.player.name} hits ${made}/3 free throws.`,
        },
      });
      return;
    }

    shooter.line.fga++;
    shooter.line.tpa++;
    if (rng() < makeProb) {
      shooter.line.fgm++;
      shooter.line.tpm++;
      shooter.line.pts += 3;
      off.score += 3;
      const passer = maybeAssist();
      awardRunCheck(session, offSide, 3, clockSec);
      const isBuzzer = session.quarter >= 4 && clockSec <= 12 && Math.abs(session.home.score - session.away.score) <= 3;
      addEvent(session, {
        quarter: session.quarter,
        clockSec,
        teamId: off.team.id,
        type: isBuzzer ? 'BUZZER' : '3PT_MAKE',
        text: {
          'pt-BR': isBuzzer
            ? `BOLA DE 3 DECISIVA de ${shooter.player.name} (${off.team.abbr})!`
            : `${shooter.player.name} (${off.team.abbr}) crava de 3${passer ? ` (ast: ${passer.player.name})` : ''}!`,
          en: isBuzzer
            ? `CLUTCH 3-POINTER by ${shooter.player.name} (${off.team.abbr})!`
            : `${shooter.player.name} (${off.team.abbr}) drains a 3${passer ? ` (ast: ${passer.player.name})` : ''}!`,
        },
      });
    } else {
      const oreb = rng() < 0.21;
      const rebber = pickRebounder(rng, oreb ? off : def, oreb ? offHome : defHome);
      rebber.line.reb++;
      if (rng() < 0.35 || isClutch) {
        addEvent(session, {
          quarter: session.quarter,
          clockSec,
          teamId: off.team.id,
          type: '3PT_MISS',
          text: {
            'pt-BR': `${shooter.player.name} erra de 3. Rebote de ${rebber.player.name}.`,
            en: `${shooter.player.name} misses a 3. Board by ${rebber.player.name}.`,
          },
        });
      }
    }
  } else {
    // 2PT attempt
    const rimBonus = defender.player.trait === 'RimProtector' ? 0.035 : 0;
    const makeProb = clamp(
      0.505 + (shooterIns - 72) * 0.0044 - (defVal - 72) * 0.0024 + mod.twoPct + off.synergyBonus.twoPct - rimBonus + momentumBoost,
      0.28,
      0.72,
    );

    if (fouled && rng() > makeProb) {
      const ftPct = clamp(0.65 + (shooterIns * 0.001 + shooterTpt * 0.0018), 0.50, 0.92);
      let made = 0;
      for (let i = 0; i < 2; i++) {
        shooter.line.fta++;
        if (rng() < ftPct) {
          shooter.line.ftm++;
          made++;
        }
      }
      if (made > 0) {
        shooter.line.pts += made;
        off.score += made;
        awardRunCheck(session, offSide, made, clockSec);
      }
      addEvent(session, {
        quarter: session.quarter,
        clockSec,
        teamId: off.team.id,
        type: 'FT_MAKE',
        text: {
          'pt-BR': `Falta em ${shooter.player.name} (${off.team.abbr}) — ${made}/2 lances livres.`,
          en: `Foul on ${shooter.player.name} (${off.team.abbr}) — ${made}/2 free throws.`,
        },
      });
      return;
    }

    shooter.line.fga++;
    if (rng() < makeProb) {
      shooter.line.fgm++;
      shooter.line.pts += 2;
      off.score += 2;
      const passer = maybeAssist();
      awardRunCheck(session, offSide, 2, clockSec);
      if (rng() < 0.45 || isClutch) {
        addEvent(session, {
          quarter: session.quarter,
          clockSec,
          teamId: off.team.id,
          type: '2PT_MAKE',
          text: {
            'pt-BR': `${shooter.player.name} (${off.team.abbr}) converte de 2${passer ? ` (ast: ${passer.player.name})` : ''}.`,
            en: `${shooter.player.name} (${off.team.abbr}) scores 2${passer ? ` (ast: ${passer.player.name})` : ''}.`,
          },
        });
      }
    } else {
      const blocked = rng() < (defender.player.trait === 'RimProtector' ? 0.14 : 0.085);
      if (blocked) {
        defender.line.blk++;
        addEvent(session, {
          quarter: session.quarter,
          clockSec,
          teamId: def.team.id,
          type: 'BLOCK',
          text: {
            'pt-BR': `TOCO de ${defender.player.name} (${def.team.abbr}) em ${shooter.player.name}!`,
            en: `BLOCK by ${defender.player.name} (${def.team.abbr}) on ${shooter.player.name}!`,
          },
        });
      }
      const oreb = rng() < 0.24;
      const rebber = pickRebounder(rng, oreb ? off : def, oreb ? offHome : defHome);
      rebber.line.reb++;
    }
  }
}

export function setLiveAutoSubs(session: LiveMatchSession, side: 'home' | 'away', enabled: boolean) {
  const teamState = side === 'home' ? session.home : session.away;
  teamState.autoSubs = enabled;
}

export function setLiveTactics(
  session: LiveMatchSession,
  side: 'home' | 'away',
  tactics: Partial<Team['tactics']>,
) {
  const teamState = side === 'home' ? session.home : session.away;
  teamState.team.tactics = { ...teamState.team.tactics, ...tactics };
}

export function createLiveMatch(
  gameId: string,
  homeTeam: Team,
  homeRoster: Player[],
  awayTeam: Team,
  awayRoster: Player[],
  homeArenaLevel = 1,
): LiveMatchSession {
  const home = initTeamState(homeTeam, homeRoster);
  home.homeEdgeBonus = Math.max(0, homeArenaLevel - 1) * 0.65;
  return {
    gameId,
    home,
    away: initTeamState(awayTeam, awayRoster),
    quarter: 1,
    finished: false,
    overtimes: 0,
    events: [],
    lastScorerSide: null,
  };
}

export function callTimeout(session: LiveMatchSession, side: 'home' | 'away'): boolean {
  const teamState = side === 'home' ? session.home : session.away;
  const other = side === 'home' ? session.away : session.home;
  if (teamState.timeoutsLeft <= 0 || session.finished) return false;
  teamState.timeoutsLeft--;
  other.momentum = Math.min(0, other.momentum);
  other.runPoints = 0;
  for (const p of teamState.players) {
    p.stamina = clamp(p.stamina + (p.onCourt ? 11 : 16), 0, 100);
  }
  addEvent(session, {
    quarter: session.quarter,
    clockSec: 0,
    teamId: teamState.team.id,
    type: 'TIMEOUT',
    text: {
      'pt-BR': `Tempo pedido por ${teamState.team.abbr}! Fôlego recuperado e sequência rival esfriada.`,
      en: `Timeout called by ${teamState.team.abbr}! Stamina boosted and rival run iced.`,
    },
  });
  return true;
}

export function substituteLivePlayer(
  session: LiveMatchSession,
  side: 'home' | 'away',
  outPlayerId: string,
  inPlayerId: string,
): boolean {
  const teamState = side === 'home' ? session.home : session.away;
  const outP = teamState.players.find((p) => p.player.id === outPlayerId && p.onCourt);
  const inP = teamState.players.find((p) => p.player.id === inPlayerId && !p.onCourt && !p.line.fouledOut);
  if (!outP || !inP) return false;
  outP.onCourt = false;
  inP.onCourt = true;
  addEvent(session, {
    quarter: session.quarter,
    clockSec: 0,
    teamId: teamState.team.id,
    type: 'SUB',
    text: {
      'pt-BR': `Troca (${teamState.team.abbr}): entra ${inP.player.name}, sai ${outP.player.name}.`,
      en: `Sub (${teamState.team.abbr}): ${inP.player.name} in for ${outP.player.name}.`,
    },
  });
  return true;
}

function getTeamPacePossessions(team: Team, isOT: boolean): number {
  const base = isOT ? 10 : 24.5;
  if (team.tactics.pace === 'Fast') return base + (isOT ? 1.0 : 1.8);
  if (team.tactics.pace === 'Slow') return base - (isOT ? 0.8 : 1.6);
  return base;
}

export function stepLiveQuarter(rng: Rng, session: LiveMatchSession): void {
  if (session.finished) return;

  const isOT = session.quarter >= 5;
  if (isOT) {
    session.overtimes++;
    addEvent(session, {
      quarter: session.quarter,
      clockSec: 300,
      teamId: null,
      type: 'OT_START',
      text: {
        'pt-BR': `Prorrogação ${session.overtimes}!`,
        en: `Overtime ${session.overtimes}!`,
      },
    });
  }

  session.home.teamFoulsQuarter = 0;
  session.away.teamFoulsQuarter = 0;

  const homeStart = session.home.score;
  const awayStart = session.away.score;
  const durationSec = isOT ? 300 : 720;
  const avgPoss = Math.round(
    (getTeamPacePossessions(session.home.team, isOT) + getTeamPacePossessions(session.away.team, isOT)) / 2,
  );
  const totalPoss = avgPoss * 2;
  const secPerPoss = durationSec / totalPoss;

  for (let i = 0; i < totalPoss; i++) {
    const clockSec = Math.max(0, Math.round(durationSec - i * secPerPoss));
    const isClutch = session.quarter >= 4 && clockSec <= 120 && Math.abs(session.home.score - session.away.score) <= 8;
    const offSide: 'home' | 'away' = i % 2 === 0 ? 'home' : 'away';

    simulatePossession(rng, session, offSide, clockSec, isClutch);

    // Update minutes & stamina for on-court/bench players
    const dtMin = secPerPoss / 60;
    for (const side of [session.home, session.away]) {
      for (const p of side.players) {
        if (p.onCourt) {
          p.line.minutes += dtMin;
          const drain = 1.65 - (p.player.attrs.phy - 70) * 0.015;
          p.stamina = clamp(p.stamina - drain * dtMin, 0, 100);
        } else {
          p.stamina = clamp(p.stamina + 2.4 * dtMin, 0, 100);
        }
      }
    }

    if (i % 6 === 5) {
      autoRotate(session, session.home, session.quarter, clockSec);
      autoRotate(session, session.away, session.quarter, clockSec);
    }
  }

  session.home.quarterScores.push(session.home.score - homeStart);
  session.away.quarterScores.push(session.away.score - awayStart);

  addEvent(session, {
    quarter: session.quarter,
    clockSec: 0,
    teamId: null,
    type: 'QUARTER_END',
    text: {
      'pt-BR': `Fim do ${isOT ? `PR${session.overtimes}` : `${session.quarter}ºQ`}: ${session.home.team.abbr} ${session.home.score} × ${session.away.score} ${session.away.team.abbr}.`,
      en: `End of ${isOT ? `OT${session.overtimes}` : `Q${session.quarter}`}: ${session.home.team.abbr} ${session.home.score} – ${session.away.score} ${session.away.team.abbr}.`,
    },
  });

  if (session.quarter >= 4 && session.home.score !== session.away.score) {
    session.finished = true;
  } else {
    session.quarter++;
  }
}

function summarizeTeamBox(state: LiveTeamState): TeamBoxScore {
  const players = state.players.map((p) => ({
    ...p.line,
    minutes: Math.round(p.line.minutes * 10) / 10,
  }));
  return {
    teamId: state.team.id,
    abbr: state.team.abbr,
    score: state.score,
    quarterScores: [...state.quarterScores],
    players,
    reb: players.reduce((s, p) => s + p.reb, 0),
    ast: players.reduce((s, p) => s + p.ast, 0),
    stl: players.reduce((s, p) => s + p.stl, 0),
    blk: players.reduce((s, p) => s + p.blk, 0),
    tov: players.reduce((s, p) => s + p.tov, 0),
    pf: players.reduce((s, p) => s + p.pf, 0),
    fgm: players.reduce((s, p) => s + p.fgm, 0),
    fga: players.reduce((s, p) => s + p.fga, 0),
    tpm: players.reduce((s, p) => s + p.tpm, 0),
    tpa: players.reduce((s, p) => s + p.tpa, 0),
    ftm: players.reduce((s, p) => s + p.ftm, 0),
    fta: players.reduce((s, p) => s + p.fta, 0),
    timeoutsLeft: state.timeoutsLeft,
  };
}

export function finalizeLiveMatch(session: LiveMatchSession): BoxScore {
  const home = summarizeTeamBox(session.home);
  const away = summarizeTeamBox(session.away);
  const winningPlayers = home.score >= away.score ? home.players : away.players;
  const mvp = [...winningPlayers].sort((a, b) => {
    const scoreA = a.pts + a.reb * 1.15 + a.ast * 1.35 + (a.stl + a.blk) * 1.8 - a.tov * 1.2;
    const scoreB = b.pts + b.reb * 1.15 + b.ast * 1.35 + (b.stl + b.blk) * 1.8 - b.tov * 1.2;
    return scoreB - scoreA;
  })[0];

  return {
    gameId: session.gameId,
    home,
    away,
    overtimes: session.overtimes,
    events: session.events,
    mvpPlayerId: mvp?.playerId ?? '',
  };
}

export function simulateMatch(
  rng: Rng,
  gameId: string,
  homeTeam: Team,
  homeRoster: Player[],
  awayTeam: Team,
  awayRoster: Player[],
): BoxScore {
  const session = createLiveMatch(gameId, homeTeam, homeRoster, awayTeam, awayRoster);
  let safety = 0;
  while (!session.finished && safety < 10) {
    stepLiveQuarter(rng, session);
    safety++;
  }
  return finalizeLiveMatch(session);
}
