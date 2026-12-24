import { autoRotate } from './lineup';
import type { LiveMatchSession, LiveTeamState } from './types';

export function maybeAdjustAiTactics(
  state: LiveTeamState,
  rival: LiveTeamState,
  diff: number,
  quarter = 1,
) {
  // Protect comfortable lead in Q4 by slowing the pace
  if (quarter >= 4 && diff >= 10 && state.team.tactics.pace !== 'Slow') {
    state.team.tactics = { ...state.team.tactics, pace: 'Slow' };
    return;
  }
  if (diff > -8) return;

  const rivalFga = Math.max(1, rival.players.reduce((s, p) => s + p.line.fga, 0));
  const rivalTpa = rival.players.reduce((s, p) => s + p.line.tpa, 0);
  const rivalThreeRate = rivalTpa / rivalFga;

  const teamReb = state.players.reduce((s, p) => s + p.line.reb, 0);
  const rivalReb = rival.players.reduce((s, p) => s + p.line.reb, 0);
  const teamTov = state.players.reduce((s, p) => s + p.line.tov, 0);

  let nextDefense = state.team.tactics.defense;
  let nextOffense = state.team.tactics.offense;
  let nextPace = state.team.tactics.pace;

  // Perimeter pressure vs interior protection
  if (rivalThreeRate > 0.44 && (nextDefense === 'Zone' || nextDefense === 'Drop')) {
    nextDefense = 'Switch';
  } else if (rivalReb - teamReb >= 6 && nextDefense === 'Switch') {
    nextDefense = 'Drop';
  } else if (rivalThreeRate < 0.30 && nextDefense === 'Switch') {
    nextDefense = 'Zone';
  }

  // Fix high turnover ISO offense
  if (teamTov >= 10 && nextOffense === 'Iso') {
    nextOffense = 'Balanced';
  } else if (diff <= -14) {
    nextPace = 'Fast';
    nextOffense = nextOffense === 'Paint' ? 'Balanced' : 'Perimeter';
  }

  state.team.tactics = {
    ...state.team.tactics,
    defense: nextDefense,
    offense: nextOffense,
    pace: nextPace,
  };
}

export function maybeAiTimeout(
  session: LiveMatchSession,
  side: 'home' | 'away',
  clockSec: number,
  callTimeoutFn: (session: LiveMatchSession, side: 'home' | 'away', clockSec?: number, isAi?: boolean) => boolean,
) {
  const teamState = side === 'home' ? session.home : session.away;
  const other = side === 'home' ? session.away : session.home;
  if (!teamState.autoSubs || teamState.timeoutsLeft <= 0 || session.finished) return;
  const diff = teamState.score - other.score;
  if (Math.abs(diff) >= 26) return;
  if (other.runPoints >= 8 && (session.quarter >= 2 || other.runPoints >= 10)) {
    const called = callTimeoutFn(session, side, clockSec, true);
    if (called) {
      maybeAdjustAiTactics(teamState, other, diff, session.quarter);
      autoRotate(session, teamState, session.quarter, clockSec, true);
    }
  }
}
