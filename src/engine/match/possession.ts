import type { Team } from '../../types/game';
import { clamp, type Rng } from '../../utils/rng';
import {
  ensureFiveOnCourt,
  getOnCourt,
  isBenchQ4CloserActive,
  posPenalty,
} from './lineup';
import {
  POS_INDEX,
  addEvent,
  type LiveMatchSession,
  type LivePlayerState,
  type LiveTeamState,
} from './types';

function effectiveAttr(
  p: LivePlayerState,
  val: number,
  isClutch: boolean,
  isHome: boolean,
  quarter: number,
  homeEdgeBonus = 0,
): number {
  const fatiguePenalty = p.stamina < 48 ? (48 - p.stamina) * 0.30 : 0;
  const oopPenalty = posPenalty(p.player, p.slotPos);
  const clutchBoost = isClutch && p.player.trait === 'Clutch' ? 6 : 0;
  const microwaveBoost = p.player.trait === 'Microwave' && p.line.pts >= 10 ? 4 : 0;
  const sixthManBoost = p.player.trait === 'SixthMan' && !p.startedGame && p.line.minutes <= 26 ? 4 : 0;
  const q4CloserBoost =
    quarter >= 4 && p.player.trait === 'Q4Closer'
      ? !p.startedGame
        ? isClutch
          ? 9
          : 7
        : 2
      : 0;
  const homeBoost = isHome ? 1.5 + homeEdgeBonus : 0;
  return clamp(
    val - fatiguePenalty - oopPenalty + clutchBoost + microwaveBoost + sixthManBoost + q4CloserBoost + homeBoost,
    25,
    108,
  );
}

function calcUsageWeight(p: LivePlayerState, quarter: number): number {
  const base = Math.max(10, p.player.ovr - 35);
  const t = p.player.tendency;
  let mult =
    t === 'Chucker' ? 1.45 :
    t === 'Perimeter' ? 1.15 :
    t === 'Interior' ? 1.15 :
    t === 'PassFirst' ? 0.78 :
    1.0;
  if (isBenchQ4CloserActive(p, quarter)) mult *= 1.32;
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

function pickRebounder(rng: Rng, team: LiveTeamState, isHome: boolean, quarter: number): LivePlayerState {
  const on = getOnCourt(team);
  const rebMult = 1 + team.synergyBonus.rebBoost;
  const weights = on.map((p) => {
    let w = effectiveAttr(p, p.player.attrs.reb, false, isHome, quarter, team.homeEdgeBonus);
    if (p.player.trait === 'GlassCleaner') w *= 1.35;
    return Math.pow(Math.max(15, w * rebMult), 1.45);
  });
  return weightedPick(rng, on, weights);
}

// Matchup-aware defender selection using court slot (primary defender guards same slot most possessions)
function pickDefender(
  rng: Rng,
  defTeam: LiveTeamState,
  shooter: LivePlayerState,
  isHome: boolean,
  quarter: number,
): LivePlayerState {
  const on = getOnCourt(defTeam);
  const shooterSlotIdx = POS_INDEX[shooter.slotPos];
  const weights = on.map((p) => {
    const slotGap = Math.abs(POS_INDEX[p.slotPos] - shooterSlotIdx);
    const matchupWeight = slotGap === 0 ? 4.2 : slotGap === 1 ? 1.15 : 0.35;
    let w = effectiveAttr(p, p.player.attrs.def, false, isHome, quarter, defTeam.homeEdgeBonus);
    if (p.player.trait === '3&D' || p.player.trait === 'RimProtector') w *= 1.2;
    return Math.max(10, w) * matchupWeight;
  });
  return weightedPick(rng, on, weights);
}

function teamSchemeMod(off: Team, def: Team): { threeRate: number; threePct: number; twoPct: number; tovRate: number } {
  let threeRate = 0.38;
  let threePct = 0;
  let twoPct = 0;
  let tovRate = 0;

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

  if (def.tactics.defense === 'Zone') {
    twoPct -= 0.025;
    threePct += 0.03;
  } else if (def.tactics.defense === 'Drop') {
    twoPct -= 0.03;
    threePct += 0.022;
  } else if (def.tactics.defense === 'Switch') {
    threePct -= 0.022;
    twoPct += 0.012;
  }

  return { threeRate, threePct, twoPct, tovRate };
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
  scorer.momentum = clamp(scorer.momentum + pts * 0.13, -3.5, 3.5);
  other.momentum = clamp(other.momentum - pts * 0.09, -3.5, 3.5);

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

function calcFtPct(shooterIns: number, shooterTpt: number): number {
  const blended = shooterTpt * 0.65 + shooterIns * 0.35;
  return clamp(0.56 + blended * 0.0029, 0.50, 0.92);
}

function shootFreeThrows(
  rng: Rng,
  shooter: LivePlayerState,
  off: LiveTeamState,
  count: number,
  ftPct: number,
): number {
  let made = 0;
  for (let i = 0; i < count; i++) {
    shooter.line.fta++;
    if (rng() < ftPct) {
      shooter.line.ftm++;
      made++;
    }
  }
  if (made > 0) {
    shooter.line.pts += made;
    off.score += made;
  }
  return made;
}

export function simulatePossession(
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

  // Natural momentum decay each possession so runs don't snowball forever
  off.momentum *= 0.92;
  def.momentum *= 0.92;

  ensureFiveOnCourt(off);
  ensureFiveOnCourt(def);

  const onOff = getOnCourt(off);
  const onDef = getOnCourt(def);

  const shooter = weightedPick(rng, onOff, onOff.map((p) => calcUsageWeight(p, session.quarter)));
  const defender = pickDefender(rng, def, shooter, defHome, session.quarter);
  const mod = teamSchemeMod(off.team, def.team);

  session.possessionSide = offSide;
  session.lastActorId = shooter.player.id;

  const clutchSyn = isClutch ? off.synergyBonus.clutchBoost : 0;
  const shooterPly = effectiveAttr(shooter, shooter.player.attrs.ply, isClutch, offHome, session.quarter, off.homeEdgeBonus) + clutchSyn;
  const shooterIns = effectiveAttr(shooter, shooter.player.attrs.ins, isClutch, offHome, session.quarter, off.homeEdgeBonus) + clutchSyn;
  const shooterTpt = effectiveAttr(shooter, shooter.player.attrs.tpt, isClutch, offHome, session.quarter, off.homeEdgeBonus) + clutchSyn;
  const defVal = effectiveAttr(defender, defender.player.attrs.def, isClutch, defHome, session.quarter, def.homeEdgeBonus) + def.synergyBonus.defBoost;
  const teamDefAvg =
    onDef.reduce((s, p) => s + effectiveAttr(p, p.player.attrs.def, isClutch, defHome, session.quarter, def.homeEdgeBonus) + def.synergyBonus.defBoost, 0) / onDef.length;

  // Competitive balance modifier: trailing teams push harder, huge leaders relax slightly (keeps blowout/OT rates realistic)
  const scoreDiff = off.score - def.score;
  const lateTightBonus = session.quarter >= 4 && clockSec <= 180 && Math.abs(scoreDiff) <= 10 ? 0.0014 : 0;
  const rubberBandMod = clamp(-scoreDiff * (0.0021 + lateTightBonus), -0.048, 0.048);

  // Tactical foul in the final 40s of Q4/OT when trailing by 1-5 points
  const defDiff = def.score - off.score;
  const isIntentionalFoul =
    session.quarter >= 4 &&
    clockSec <= 40 &&
    defDiff >= -5 &&
    defDiff <= -1 &&
    rng() < 0.80;
  if (isIntentionalFoul) {
    defender.line.pf++;
    def.teamFoulsQuarter++;
    if (defender.line.pf >= 6) {
      defender.line.fouledOut = true;
      defender.onCourt = false;
      ensureFiveOnCourt(def);
    }
    session.lastPlayKind = 'foul';
    const made = shootFreeThrows(rng, shooter, off, 2, calcFtPct(shooterIns, shooterTpt));
    if (made > 0) awardRunCheck(session, offSide, made, clockSec);
    addEvent(session, {
      quarter: session.quarter,
      clockSec,
      teamId: def.team.id,
      type: 'FOUL',
      text: {
        'pt-BR': `Falta tática de ${defender.player.name} (${def.team.abbr})! ${shooter.player.name}: ${made}/2 LL.`,
        en: `Intentional foul by ${defender.player.name} (${def.team.abbr})! ${shooter.player.name}: ${made}/2 FT.`,
      },
    });
    return;
  }

  // Non-shooting foul check (brings team fouls & penalty bonus into realistic NBA range ~18-20 PF/team)
  if (rng() < 0.085) {
    defender.line.pf++;
    def.teamFoulsQuarter++;
    if (defender.line.pf >= 6) {
      defender.line.fouledOut = true;
      defender.onCourt = false;
      ensureFiveOnCourt(def);
    }
    if (def.teamFoulsQuarter >= 5) {
      session.lastPlayKind = 'foul';
      const made = shootFreeThrows(rng, shooter, off, 2, calcFtPct(shooterIns, shooterTpt));
      if (made > 0) awardRunCheck(session, offSide, made, clockSec);
      addEvent(session, {
        quarter: session.quarter,
        clockSec,
        teamId: off.team.id,
        type: 'FT_MAKE',
        text: {
          'pt-BR': `Bônus (${def.team.abbr} estourou faltas)! ${shooter.player.name} converte ${made}/2 LL.`,
          en: `Bonus (${def.team.abbr} in penalty)! ${shooter.player.name} hits ${made}/2 FT.`,
        },
      });
      return;
    }
  }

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
      session.lastActorId = defender.player.id;
      session.lastPlayKind = 'steal';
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
      session.lastPlayKind = 'tov';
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
  const momentumBoost = off.momentum * 0.005;

  const foulProb = isThree ? 0.035 : 0.16;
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
      0.322 + (shooterTpt - 72) * 0.0038 - (defVal - 72) * 0.0018 + mod.threePct + off.synergyBonus.threePct + momentumBoost + rubberBandMod,
      0.16,
      0.54,
    );
    if (fouled && rng() > makeProb) {
      session.lastPlayKind = 'foul';
      const made = shootFreeThrows(rng, shooter, off, 3, calcFtPct(shooterIns, shooterTpt));
      if (made > 0) awardRunCheck(session, offSide, made, clockSec);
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
      session.lastPlayKind = '3pt';
      const passer = maybeAssist();
      const isAndOne = fouled && rng() < 0.50;
      const andOneMade = isAndOne ? shootFreeThrows(rng, shooter, off, 1, calcFtPct(shooterIns, shooterTpt)) : 0;
      awardRunCheck(session, offSide, 3 + andOneMade, clockSec);
      const isBuzzer = session.quarter >= 4 && clockSec <= 12 && Math.abs(session.home.score - session.away.score) <= 4;
      const q4Tag = isBenchQ4CloserActive(shooter, session.quarter) ? ' 🔥[4ºQ]' : '';
      const andOneTag = isAndOne ? (andOneMade ? ' + E A FALTA (4 pts)!' : ' + falta (errou LL)') : '';
      const andOneTagEn = isAndOne ? (andOneMade ? ' + AND-1 (4 pts)!' : ' + foul (missed FT)') : '';
      addEvent(session, {
        quarter: session.quarter,
        clockSec,
        teamId: off.team.id,
        type: isBuzzer ? 'BUZZER' : '3PT_MAKE',
        text: {
          'pt-BR': isBuzzer
            ? `BOLA DE 3 DECISIVA de ${shooter.player.name} (${off.team.abbr})${q4Tag}${andOneTag}!`
            : `${shooter.player.name} (${off.team.abbr})${q4Tag} crava de 3${passer ? ` (ast: ${passer.player.name})` : ''}${andOneTag}!`,
          en: isBuzzer
            ? `CLUTCH 3-POINTER by ${shooter.player.name} (${off.team.abbr})${q4Tag}${andOneTagEn}!`
            : `${shooter.player.name} (${off.team.abbr})${q4Tag} drains a 3${passer ? ` (ast: ${passer.player.name})` : ''}${andOneTagEn}!`,
        },
      });
    } else {
      session.lastPlayKind = '3pt';
      const oreb = rng() < 0.21;
      const rebber = pickRebounder(rng, oreb ? off : def, oreb ? offHome : defHome, session.quarter);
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
    const rimBonus = defender.player.trait === 'RimProtector' ? 0.035 : 0;
    const makeProb = clamp(
      0.482 + (shooterIns - 72) * 0.0040 - (defVal - 72) * 0.0022 + mod.twoPct + off.synergyBonus.twoPct - rimBonus + momentumBoost + rubberBandMod,
      0.26,
      0.70,
    );

    if (fouled && rng() > makeProb) {
      session.lastPlayKind = 'foul';
      const made = shootFreeThrows(rng, shooter, off, 2, calcFtPct(shooterIns, shooterTpt));
      if (made > 0) awardRunCheck(session, offSide, made, clockSec);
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
      session.lastPlayKind = '2pt';
      const passer = maybeAssist();
      const isAndOne = fouled && rng() < 0.50;
      const andOneMade = isAndOne ? shootFreeThrows(rng, shooter, off, 1, calcFtPct(shooterIns, shooterTpt)) : 0;
      awardRunCheck(session, offSide, 2 + andOneMade, clockSec);
      const q4Tag = isBenchQ4CloserActive(shooter, session.quarter) ? ' 🔥[4ºQ]' : '';
      const andOneTag = isAndOne ? (andOneMade ? ' + E A FALTA (3 pts)!' : ' + falta (errou LL)') : '';
      const andOneTagEn = isAndOne ? (andOneMade ? ' + AND-1 (3 pts)!' : ' + foul (missed FT)') : '';
      if (isAndOne || rng() < 0.45 || isClutch) {
        addEvent(session, {
          quarter: session.quarter,
          clockSec,
          teamId: off.team.id,
          type: '2PT_MAKE',
          text: {
            'pt-BR': `${shooter.player.name} (${off.team.abbr})${q4Tag} converte de 2${passer ? ` (ast: ${passer.player.name})` : ''}${andOneTag}.`,
            en: `${shooter.player.name} (${off.team.abbr})${q4Tag} scores 2${passer ? ` (ast: ${passer.player.name})` : ''}${andOneTagEn}.`,
          },
        });
      }
    } else {
      const blocked = rng() < (defender.player.trait === 'RimProtector' ? 0.14 : 0.085);
      session.lastPlayKind = blocked ? 'block' : '2pt';
      if (blocked) {
        defender.line.blk++;
        session.lastActorId = defender.player.id;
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
      const rebber = pickRebounder(rng, oreb ? off : def, oreb ? offHome : defHome, session.quarter);
      rebber.line.reb++;
    }
  }
}
