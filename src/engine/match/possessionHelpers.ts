import type { CustomPlay, PlayZone, Team } from '../../types/game';
import { clamp, type Rng } from '../../utils/rng';
import { ensureFiveOnCourt, getOnCourt, isBenchQ4CloserActive, posPenalty } from './lineup';
import { POS_INDEX, addEvent, type LiveMatchSession, type LivePlayerState, type LiveTeamState } from './types';

export function effectiveAttr(
  p: LivePlayerState,
  val: number,
  isClutch: boolean,
  isHome: boolean,
  quarter: number,
  homeEdgeBonus = 0,
): number {
  const fatiguePenalty = p.stamina < 48 ? (48 - p.stamina) * 0.3 : 0;
  const oopPenalty = posPenalty(p.player, p.slotPos);
  const clutchBoost = isClutch && p.player.trait === 'Clutch' ? 6 : 0;
  const microwaveBoost = p.player.trait === 'Microwave' && p.line.pts >= 10 ? 4 : 0;
  const sixthManBoost = p.player.trait === 'SixthMan' && !p.startedGame && p.line.minutes <= 26 ? 4 : 0;
  const q4CloserBoost =
    quarter >= 4 && p.player.trait === 'Q4Closer'
      ? !p.startedGame
        ? isClutch ? 9 : 7
        : 2
      : 0;
  const homeBoost = isHome ? 1.5 + homeEdgeBonus : 0;
  return clamp(
    val - fatiguePenalty - oopPenalty + clutchBoost + microwaveBoost + sixthManBoost + q4CloserBoost + homeBoost,
    25,
    108,
  );
}

export function calcUsageWeight(
  p: LivePlayerState,
  quarter: number,
  calledPlay: CustomPlay | null,
  isAto: boolean,
  doubleTeamedId: string | null,
): number {
  const base = Math.max(10, p.player.ovr - 35);
  const t = p.player.tendency;
  let mult =
    t === 'Chucker' ? 1.45 :
    t === 'Perimeter' ? 1.15 :
    t === 'Interior' ? 1.15 :
    t === 'PassFirst' ? 0.78 :
    1.0;
  if (isBenchQ4CloserActive(p, quarter)) mult *= 1.32;
  if (calledPlay) {
    if (p.slotPos === calledPlay.targetSlot) mult *= isAto ? 4.2 : 2.35;
    else if (p.slotPos === calledPlay.initiatorSlot) mult *= 1.1;
    else mult *= 0.72;
  }
  if (doubleTeamedId && p.player.id === doubleTeamedId) mult *= 0.72;
  return base * mult;
}

export function weightedPick<T>(rng: Rng, items: T[], weights: number[]): T {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function pickRebounder(rng: Rng, team: LiveTeamState, isHome: boolean, quarter: number): LivePlayerState {
  const on = getOnCourt(team);
  const rebMult = 1 + team.synergyBonus.rebBoost;
  const weights = on.map((p) => {
    let w = effectiveAttr(p, p.player.attrs.reb, false, isHome, quarter, team.homeEdgeBonus);
    if (p.player.trait === 'GlassCleaner') w *= 1.35;
    return Math.pow(Math.max(15, w * rebMult), 1.45);
  });
  return weightedPick(rng, on, weights);
}

export function pickDefender(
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

export function teamSchemeMod(off: Team, def: Team): { threeRate: number; threePct: number; twoPct: number; tovRate: number } {
  let threeRate = 0.38;
  let threePct = 0;
  let twoPct = 0;
  let tovRate = 0;

  if (off.tactics.offense === 'Perimeter') {
    threeRate += 0.11; threePct += 0.015; twoPct -= 0.01;
  } else if (off.tactics.offense === 'Paint') {
    threeRate -= 0.1; twoPct += 0.025;
  } else if (off.tactics.offense === 'Iso') {
    threeRate -= 0.03; tovRate += 0.015;
  }

  if (def.tactics.defense === 'Zone') {
    twoPct -= 0.025; threePct += 0.03;
  } else if (def.tactics.defense === 'Drop') {
    twoPct -= 0.03; threePct += 0.022;
  } else if (def.tactics.defense === 'Switch') {
    threePct -= 0.022; twoPct += 0.012;
  }

  return { threeRate, threePct, twoPct, tovRate };
}

export function awardRunCheck(session: LiveMatchSession, scoringSide: 'home' | 'away', pts: number, clockSec: number) {
  const scorer = scoringSide === 'home' ? session.home : session.away;
  const other = scoringSide === 'home' ? session.away : session.home;

  if (session.lastScorerSide === scoringSide) scorer.runPoints += pts;
  else {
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

export function calcFtPct(shooterIns: number, shooterTpt: number): number {
  return clamp(0.56 + (shooterTpt * 0.65 + shooterIns * 0.35) * 0.0029, 0.5, 0.92);
}

export function shootFreeThrows(rng: Rng, shooter: LivePlayerState, off: LiveTeamState, count: number, ftPct: number): number {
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

export function applyFoulAndHandleFoulOut(
  session: LiveMatchSession,
  def: LiveTeamState,
  defender: LivePlayerState,
  clockSec: number,
): boolean {
  defender.line.pf++;
  def.teamFoulsQuarter++;
  if (defender.line.pf >= 6) {
    defender.line.fouledOut = true;
    defender.onCourt = false;
    ensureFiveOnCourt(def);
    addEvent(session, {
      quarter: session.quarter,
      clockSec,
      teamId: def.team.id,
      type: 'FOUL',
      text: {
        'pt-BR': `6ª falta! ${defender.player.name} (${def.team.abbr}) está excluído da partida.`,
        en: `6th foul! ${defender.player.name} (${def.team.abbr}) fouls out of the game.`,
      },
    });
    return true;
  }
  return false;
}

export function isZoneThree(zone: PlayZone): boolean {
  return zone === 'top3' || zone === 'wing3' || zone === 'corner3';
}
