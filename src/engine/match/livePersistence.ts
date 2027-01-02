import type { BoxScore, TeamBoxScore } from '../../types/game';
import type { LiveMatchSession, LiveTeamState } from './types';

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

const LIVE_STORAGE_KEY = 'hardwood_coach_live_match_v1';

export function saveLiveMatch(session: LiveMatchSession): boolean {
  try {
    localStorage.setItem(LIVE_STORAGE_KEY, JSON.stringify(session));
    return true;
  } catch (err) {
    console.error('Failed to save live match session:', err);
    return false;
  }
}

export function clearLiveMatch() {
  try {
    localStorage.removeItem(LIVE_STORAGE_KEY);
  } catch (err) {
    console.error('Failed to clear live match session:', err);
  }
}

export function loadLiveMatch(): LiveMatchSession | null {
  try {
    const raw = localStorage.getItem(LIVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveMatchSession;
    if (!parsed || !parsed.home || !parsed.away || !Array.isArray(parsed.home.players) || !Array.isArray(parsed.away.players)) {
      clearLiveMatch();
      return null;
    }
    if (parsed.finished) {
      clearLiveMatch();
      return null;
    }
    parsed.home.activePlayId = parsed.home.activePlayId ?? null;
    parsed.home.atoPlay = parsed.home.atoPlay ?? null;
    parsed.home.doubleTeamPlayerId = parsed.home.doubleTeamPlayerId ?? null;
    parsed.away.activePlayId = parsed.away.activePlayId ?? null;
    parsed.away.atoPlay = parsed.away.atoPlay ?? null;
    parsed.away.doubleTeamPlayerId = parsed.away.doubleTeamPlayerId ?? null;
    parsed.lastPossession = parsed.lastPossession ?? null;
    return parsed;
  } catch (err) {
    console.error('Corrupt live match session cleared:', err);
    clearLiveMatch();
    return null;
  }
}
