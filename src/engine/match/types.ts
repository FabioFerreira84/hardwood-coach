import type {
  PlayEvent,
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
}

export interface LiveMatchSession {
  gameId: string;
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
