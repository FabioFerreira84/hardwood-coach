import type {
  CustomPlay,
  Language,
  PlayActionType,
  PlayEvent,
  PlayZone,
  Player,
  PlayerBoxLine,
  Position,
  Team,
} from '../../types/game';
import type { analyzeTeamChemistry } from '../chemistry';

export const POSITIONS: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
export const POS_INDEX: Record<Position, number> = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 };

export interface LivePlayerState {
  player: Player;
  line: PlayerBoxLine;
  onCourt: boolean;
  slotPos: Position;
  startedGame: boolean;
  lastSubMin: number;
  stamina: number; // 0..100 (100 = fresh)
}

export interface LiveTeamState {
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
  activePlayId: string | null; // sideline play called continuously (null = free flow)
  atoPlay: CustomPlay | null;  // one-shot After-Timeout play with execution boost
  doubleTeamPlayerId: string | null; // defensive double-team target on rival team
}

export type PossessionOutcome =
  | '2pt_make'
  | '2pt_miss'
  | '3pt_make'
  | '3pt_miss'
  | 'ft'
  | 'steal'
  | 'block'
  | 'tov';

export interface PossessionVisual {
  seq: number;
  offSide: 'home' | 'away';
  playName: string | null;
  action: PlayActionType | null;
  zone: PlayZone;
  isAto: boolean;
  initiatorId: string;
  screenerId: string | null;
  passerId: string | null;
  shooterId: string;
  defenderId: string;
  rebounderId: string | null;
  doubleTeamedId: string | null;
  shotSpot: { x: number; y: number };
  screenSpot: { x: number; y: number } | null;
  outcome: PossessionOutcome;
  points: number;
  caption: Record<Language, string>;
}

export interface LiveMatchSession {
  gameId: string;
  playoffSeriesId?: string;
  home: LiveTeamState;
  away: LiveTeamState;
  quarter: number; // 1..4, 5+ for OT
  clockSec: number; // live clock remaining in current quarter
  quarterStarted: boolean;
  quarterPossIndex: number;
  quarterTotalPoss: number;
  quarterHomeStart: number;
  quarterAwayStart: number;
  possessionSide: 'home' | 'away';
  lastActorId: string | null;
  lastPlayKind: 'idle' | '2pt' | '3pt' | 'steal' | 'block' | 'foul' | 'tov' | 'timeout' | 'sub' | 'end';
  lastPossession: PossessionVisual | null;
  finished: boolean;
  overtimes: number;
  events: PlayEvent[];
  lastScorerSide: 'home' | 'away' | null;
}

export function addEvent(session: LiveMatchSession, event: Omit<PlayEvent, 'homeScore' | 'awayScore'>) {
  session.events.push({
    ...event,
    homeScore: session.home.score,
    awayScore: session.away.score,
  });
}
