import type {
  Player,
  PlayerAttributes,
  PlayerSeasonStats,
  Position,
  Team,
} from '../types/game';
import { clamp } from '../utils/rng';

export function emptySeasonStats(): PlayerSeasonStats {
  return {
    games: 0,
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
    tripleDoubles: 0,
    doubleDoubles: 0,
  };
}

export function calcOvr(attrs: PlayerAttributes, pos: Position): number {
  const weights: Record<Position, Record<keyof PlayerAttributes, number>> = {
    PG: { ins: 0.12, tpt: 0.22, ply: 0.30, def: 0.15, reb: 0.05, phy: 0.16 },
    SG: { ins: 0.16, tpt: 0.27, ply: 0.18, def: 0.16, reb: 0.07, phy: 0.16 },
    SF: { ins: 0.18, tpt: 0.20, ply: 0.14, def: 0.20, reb: 0.12, phy: 0.16 },
    PF: { ins: 0.24, tpt: 0.12, ply: 0.08, def: 0.20, reb: 0.22, phy: 0.14 },
    C:  { ins: 0.26, tpt: 0.06, ply: 0.06, def: 0.22, reb: 0.28, phy: 0.12 },
  };
  const w = weights[pos];
  const raw =
    attrs.ins * w.ins +
    attrs.tpt * w.tpt +
    attrs.ply * w.ply +
    attrs.def * w.def +
    attrs.reb * w.reb +
    attrs.phy * w.phy;
  return Math.round(clamp(raw, 40, 99));
}

export function calcFairSalary(ovr: number, age: number): number {
  let base = 1.5;
  if (ovr >= 92) base = 36 + (ovr - 92) * 1.8;
  else if (ovr >= 86) base = 24 + (ovr - 86) * 2.0;
  else if (ovr >= 80) base = 14 + (ovr - 80) * 1.65;
  else if (ovr >= 74) base = 7 + (ovr - 74) * 1.15;
  else if (ovr >= 68) base = 3.2 + (ovr - 68) * 0.6;
  else base = 1.2 + Math.max(0, ovr - 58) * 0.2;

  if (age >= 33) base *= 0.85;
  else if (age <= 22 && ovr >= 78) base *= 0.88; // rookie-scale discount vibe

  return Math.round(clamp(base, 1.0, 44.0) * 10) / 10;
}

export function calcTeamPayroll(players: Player[], teamId: string): number {
  const total = players
    .filter((p) => p.teamId === teamId)
    .reduce((sum, p) => sum + p.salary, 0);
  return Math.round(total * 10) / 10;
}

export function getTeamRoster(players: Player[], teamId: string): Player[] {
  return players
    .filter((p) => p.teamId === teamId)
    .sort((a, b) => b.ovr - a.ovr);
}

export function calcPlayerTradeValue(player: Player): number {
  const base = Math.pow(Math.max(45, player.ovr - 40), 1.72);
  const ageFactor =
    player.age <= 23
      ? 1.25
      : player.age <= 27
      ? 1.1
      : player.age <= 30
      ? 0.92
      : 0.65;
  const potBonus = Math.max(0, player.potential - player.ovr) * (player.age <= 24 ? 14 : 4);
  const contractPenalty =
    player.salary > calcFairSalary(player.ovr, player.age) + 4
      ? (player.salary - calcFairSalary(player.ovr, player.age)) * 12 * player.contractYears
      : 0;
  return Math.max(25, Math.round(base * ageFactor + potBonus - contractPenalty));
}

export function calcPickTradeValue(round: 1 | 2, seasonOffset: number, team: Team | undefined): number {
  const futureDiscount = Math.pow(0.9, Math.max(0, seasonOffset));
  const winPct =
    team && team.record.wins + team.record.losses > 0
      ? team.record.wins / (team.record.wins + team.record.losses)
      : 0.5;
  const badTeamBoost = 1 + (0.5 - winPct) * 0.9; // lottery team picks are much more valuable
  const base = round === 1 ? 680 : 120;
  return Math.round(base * futureDiscount * clamp(badTeamBoost, 0.7, 1.55));
}

export function formatClock(clockSec: number): string {
  const s = Math.max(0, Math.floor(clockSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function formatPct(made: number, att: number): string {
  if (att <= 0) return '0.0%';
  return `${((made / att) * 100).toFixed(1)}%`;
}

export function formatMoney(millions: number): string {
  return `$${millions.toFixed(1)}M`;
}

export function getSecondaryPos(pos: Position): Position | undefined {
  const map: Record<Position, Position> = {
    PG: 'SG',
    SG: 'SF',
    SF: 'PF',
    PF: 'C',
    C: 'PF',
  };
  return map[pos];
}

export function defaultTrainingFocusForPos(pos: Position): Player['trainingFocus'] {
  switch (pos) {
    case 'PG': return 'PLY';
    case 'SG': return '3PT';
    case 'SF': return 'DEF';
    case 'PF': return 'REB';
    case 'C': return 'INS';
  }
}
