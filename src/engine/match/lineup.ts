import type { Player, Position } from '../../types/game';
import { clamp } from '../../utils/rng';
import {
  POS_INDEX,
  POSITIONS,
  addEvent,
  type LiveMatchSession,
  type LivePlayerState,
  type LiveTeamState,
} from './types';

export function posDistance(player: Player, slot: Position): number {
  const prim = Math.abs(POS_INDEX[player.pos] - POS_INDEX[slot]);
  if (prim === 0) return 0;
  if (player.secondaryPos === slot) return 0.4;
  return prim;
}

export function posPenalty(player: Player, slot: Position): number {
  const d = posDistance(player, slot);
  if (d <= 0.5) return 0;
  if (d === 1) return 2;
  if (d === 2) return 5.5;
  return 9;
}

export function pickStartingLineup(sorted: Player[]): Array<{ player: Player; slot: Position }> {
  const used = new Set<string>();
  const assigned: Array<{ player: Player; slot: Position }> = [];

  for (const slot of POSITIONS) {
    let best: Player | null = null;
    let bestScore = -Infinity;
    for (const p of sorted) {
      if (used.has(p.id)) continue;
      const dist = posDistance(p, slot);
      const base = p.targetMinutes * 0.48 + p.ovr * 0.52 - p.fatigue * 0.25;
      const fitPenalty = dist === 0 ? 0 : dist <= 0.5 ? 2 : dist === 1 ? 8 : dist === 2 ? 18 : 30;
      const val = base - fitPenalty;
      if (val > bestScore) {
        bestScore = val;
        best = p;
      }
    }
    if (best) {
      used.add(best.id);
      assigned.push({ player: best, slot });
    }
  }

  return assigned;
}

export function getOnCourt(state: LiveTeamState): LivePlayerState[] {
  return state.players.filter((p) => p.onCourt);
}

export function getAvailableBench(state: LiveTeamState): LivePlayerState[] {
  return state.players
    .filter((p) => !p.onCourt && !p.line.fouledOut)
    .sort((a, b) => {
      const scoreA = a.player.ovr * 0.6 + a.stamina * 0.4;
      const scoreB = b.player.ovr * 0.6 + b.stamina * 0.4;
      return scoreB - scoreA;
    });
}

function findMissingSlots(onCourt: LivePlayerState[]): Position[] {
  const occupied = new Set(onCourt.map((p) => p.slotPos));
  return POSITIONS.filter((pos) => !occupied.has(pos));
}

export function ensureFiveOnCourt(state: LiveTeamState) {
  const on = getOnCourt(state);
  if (on.length >= 5) return;
  const missingSlots = findMissingSlots(on);
  let slotCursor = 0;

  while (getOnCourt(state).length < 5) {
    const bench = getAvailableBench(state);
    if (bench.length === 0) break;
    const slot = missingSlots[slotCursor] ?? bench[0].player.pos;
    slotCursor++;
    const best = [...bench].sort((a, b) => {
      const scoreA = a.player.ovr * 0.6 + a.stamina * 0.4 - posPenalty(a.player, slot) * 4;
      const scoreB = b.player.ovr * 0.6 + b.stamina * 0.4 - posPenalty(b.player, slot) * 4;
      return scoreB - scoreA;
    })[0];
    best.onCourt = true;
    best.slotPos = slot;
    best.lastSubMin = best.line.minutes;
  }

  // Emergency NBA rule: if still < 5 due to excessive foul-outs, allow fouled-out player with lowest fouls to remain
  if (getOnCourt(state).length < 5) {
    const emergency = state.players
      .filter((p) => !p.onCourt)
      .sort((a, b) => a.line.pf - b.line.pf);
    for (let i = 0; i < emergency.length && getOnCourt(state).length < 5; i++) {
      emergency[i].onCourt = true;
      emergency[i].slotPos = missingSlots[slotCursor] ?? emergency[i].player.pos;
      slotCursor++;
    }
  }
}

export function isFoulTrouble(p: LivePlayerState, quarter: number): boolean {
  return (
    (quarter === 1 && p.line.pf >= 2) ||
    (quarter === 2 && p.line.pf >= 3) ||
    (quarter === 3 && p.line.pf >= 4) ||
    (quarter >= 4 && p.line.pf >= 5)
  );
}

export function isBenchQ4CloserActive(p: LivePlayerState, quarter: number): boolean {
  return quarter >= 4 && p.player.trait === 'Q4Closer' && !p.startedGame;
}

export function scoreLineupCandidate(
  p: LivePlayerState,
  slot: Position,
  quarter: number,
  isCrunch: boolean,
  isGarbageTime: boolean,
): number {
  const dist = posDistance(p.player, slot);
  const fitPenalty = dist === 0 ? 0 : dist <= 0.5 ? 2 : dist === 1 ? 8 : dist === 2 ? 20 : 32;

  if (isGarbageTime) {
    const minutesUnder = Math.max(0, 18 - p.line.minutes);
    const starPenalty = Math.max(0, p.player.ovr - 78) * 2.2;
    const starterPenalty = p.startedGame ? 16 : 0;
    return p.stamina * 0.55 + minutesUnder * 1.4 - starPenalty - starterPenalty - fitPenalty * 0.6;
  }

  // Earlier fatigue curve keeps stars fresh and closer to real NBA minutes (32-36 min)
  const staminaFactor =
    p.stamina < 38 ? -36 :
    p.stamina < 52 ? -22 :
    p.stamina < 64 ? -10 :
    (p.stamina - 64) * 0.25;

  const target = clamp(p.player.targetMinutes || 20, 8, 36);
  const expectedByNow = target * clamp((quarter - 0.25) / 4, 0.2, 1.0);
  const minuteDelta = expectedByNow - p.line.minutes;
  const minutesBonus = isCrunch ? clamp(minuteDelta * 0.35, -6, 6) : clamp(minuteDelta * 1.45, -18, 16);

  // Hard soft-cap to prevent 40+ minute overload in regulation
  const overCapPenalty =
    quarter <= 4 && !isCrunch
      ? Math.max(0, p.line.minutes - 32.5) * 6.5 + Math.max(0, p.line.minutes - (target + 1.5)) * 2.5
      : quarter <= 4
      ? Math.max(0, p.line.minutes - 36) * 7.5
      : 0;

  const foulPenalty = isCrunch ? (p.line.pf >= 5 ? 4 : 0) : isFoulTrouble(p, quarter) ? 28 : 0;
  const clutchBonus = isCrunch && p.player.trait === 'Clutch' ? 12 : 0;
  const q4CloserBonus = isBenchQ4CloserActive(p, quarter)
    ? (isCrunch ? 19 : 14)
    : quarter >= 4 && p.player.trait === 'Q4Closer'
    ? 3
    : 0;
  const microwaveBonus = p.player.trait === 'Microwave' && p.line.pts >= 10 ? 5 : 0;
  const starterTrust = isCrunch && p.startedGame ? 4 : 0;

  return (
    p.player.ovr +
    staminaFactor +
    minutesBonus -
    overCapPenalty -
    foulPenalty +
    clutchBonus +
    q4CloserBonus +
    microwaveBonus +
    starterTrust -
    fitPenalty
  );
}

export function autoRotate(
  session: LiveMatchSession,
  state: LiveTeamState,
  quarter: number,
  clockSec: number,
  isQuarterStart = false,
) {
  if (!state.autoSubs) {
    ensureFiveOnCourt(state);
    return;
  }

  const scoreDiff = state.team.id === session.home.team.id
    ? session.home.score - session.away.score
    : session.away.score - session.home.score;
  const absDiff = Math.abs(scoreDiff);
  const isGarbageTime = (quarter >= 4 && absDiff >= 20) || (quarter === 3 && absDiff >= 28);
  const isCrunch = !isGarbageTime && quarter >= 4 && clockSec <= 180 && absDiff <= 10;

  ensureFiveOnCourt(state);
  const onCourt = [...getOnCourt(state)].sort((a, b) => a.stamina - b.stamina);
  const minStint = isQuarterStart ? 0 : 3.2;
  let subsMade = 0;
  const maxSubsThisStop = isQuarterStart || isGarbageTime ? 5 : 2;

  for (const onP of onCourt) {
    if (subsMade >= maxSubsThisStop) break;
    const bench = getAvailableBench(state);
    if (bench.length === 0) break;

    const slot = onP.slotPos;
    const foulRisk = !isCrunch && isFoulTrouble(onP, quarter);
    const overMinutesCap = quarter <= 4 && !isCrunch && onP.line.minutes >= 34.5;
    const emergencyTired = onP.stamina < (isCrunch ? 30 : 40);
    const normalTired = onP.stamina < (isCrunch ? 38 : 54);
    const stintPlayed = onP.line.minutes - onP.lastSubMin;
    const canSub =
      onP.line.fouledOut ||
      foulRisk ||
      overMinutesCap ||
      emergencyTired ||
      isGarbageTime ||
      isQuarterStart ||
      stintPlayed >= minStint;
    if (!canSub) continue;

    const currentVal = scoreLineupCandidate(onP, slot, quarter, isCrunch, isGarbageTime);
    const mustExit = onP.line.fouledOut || foulRisk || emergencyTired || overMinutesCap;

    let bestCandidate: LivePlayerState | null = null;
    let bestGain = -Infinity;

    for (const b of bench) {
      if (!onP.line.fouledOut && !isGarbageTime && b.stamina < (isCrunch ? 38 : 56)) continue;
      if (!isGarbageTime && normalTired && !foulRisk && !overMinutesCap && !onP.line.fouledOut && b.stamina < onP.stamina + 6) continue;
      if (isGarbageTime && b.player.ovr >= 85 && onP.player.ovr < 80) continue;

      const candVal = scoreLineupCandidate(b, slot, quarter, isCrunch, isGarbageTime);
      const gain = candVal - currentVal;
      const minGain = mustExit ? -18 : isGarbageTime ? 4 : isCrunch ? 7 : 10.5;

      if (gain > minGain && gain > bestGain) {
        bestGain = gain;
        bestCandidate = b;
      }
    }

    if (bestCandidate) {
      onP.onCourt = false;
      onP.lastSubMin = onP.line.minutes;
      bestCandidate.onCourt = true;
      bestCandidate.slotPos = slot;
      bestCandidate.lastSubMin = bestCandidate.line.minutes;
      subsMade++;

      const reason = isGarbageTime
        ? { 'pt-BR': ' [rotação]', en: ' [bench]' }
        : isBenchQ4CloserActive(bestCandidate, quarter)
        ? { 'pt-BR': ' [Terror 4ºQ]', en: ' [Q4 Closer]' }
        : foulRisk
        ? { 'pt-BR': ' [faltas]', en: ' [foul trouble]' }
        : overMinutesCap
        ? { 'pt-BR': ' [limite min]', en: ' [min cap]' }
        : normalTired
        ? { 'pt-BR': ' [descanso]', en: ' [rest]' }
        : { 'pt-BR': '', en: '' };

      addEvent(session, {
        quarter,
        clockSec,
        teamId: state.team.id,
        type: 'SUB',
        text: {
          'pt-BR': `Troca IA (${state.team.abbr}): entra ${bestCandidate.player.name} (${slot})${reason['pt-BR']}, sai ${onP.player.name}.`,
          en: `AI Sub (${state.team.abbr}): ${bestCandidate.player.name} (${slot})${reason.en} in for ${onP.player.name}.`,
        },
      });
    }
  }
  ensureFiveOnCourt(state);
}
