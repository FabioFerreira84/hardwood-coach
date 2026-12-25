import type {
  BoxScore,
  Player,
  Team,
  TeamBoxScore,
} from '../types/game';
import { clamp, type Rng } from '../utils/rng';
import { analyzeTeamChemistry } from './chemistry';
import { maybeAdjustAiTactics, maybeAiTimeout } from './match/coachAI';
import { autoRotate, pickStartingLineup } from './match/lineup';
import { simulatePossession } from './match/possession';
import {
  addEvent,
  type LiveMatchSession,
  type LivePlayerState,
  type LiveTeamState,
} from './match/types';

export type { LiveMatchSession, LivePlayerState, LiveTeamState };

function initTeamState(team: Team, roster: Player[]): LiveTeamState {
  const available = roster.filter((p) => (p.injuryGamesLeft ?? 0) <= 0 && !p.inGLeague);
  const healthy = roster.filter((p) => (p.injuryGamesLeft ?? 0) <= 0);
  const activePool = available.length >= 5 ? available : healthy.length >= 5 ? healthy : roster;
  const sorted = [...activePool].sort((a, b) => {
    const scoreA = a.targetMinutes * 0.5 + a.ovr * 0.5 - a.fatigue * 0.25;
    const scoreB = b.targetMinutes * 0.5 + b.ovr * 0.5 - b.fatigue * 0.25;
    return scoreB - scoreA;
  });

  const startingPairs = pickStartingLineup(sorted);
  const starterSlotMap = new Map(startingPairs.map((item) => [item.player.id, item.slot]));

  const players: LivePlayerState[] = sorted.map((player) => {
    const startSlot = starterSlotMap.get(player.id);
    const isStarter = startSlot !== undefined;
    return {
      player,
      onCourt: isStarter,
      slotPos: startSlot ?? player.pos,
      startedGame: isStarter,
      lastSubMin: 0,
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
    };
  });

  const chemistry = analyzeTeamChemistry(roster, team.tactics);

  return {
    team: { ...team, tactics: { ...team.tactics } },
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
    clockSec: 720,
    quarterStarted: false,
    quarterPossIndex: 0,
    quarterTotalPoss: 0,
    quarterHomeStart: 0,
    quarterAwayStart: 0,
    possessionSide: 'home',
    lastActorId: null,
    lastPlayKind: 'idle',
    finished: false,
    overtimes: 0,
    events: [],
    lastScorerSide: null,
  };
}

export function callTimeout(
  session: LiveMatchSession,
  side: 'home' | 'away',
  clockSec = session.clockSec,
  isAi = false,
): boolean {
  const teamState = side === 'home' ? session.home : session.away;
  const other = side === 'home' ? session.away : session.home;
  if (teamState.timeoutsLeft <= 0 || session.finished) return false;
  teamState.timeoutsLeft--;
  other.momentum = Math.min(0, other.momentum);
  other.runPoints = 0;
  session.lastPlayKind = 'timeout';
  for (const p of teamState.players) {
    p.stamina = clamp(p.stamina + (p.onCourt ? 11 : 16), 0, 100);
  }
  addEvent(session, {
    quarter: session.quarter,
    clockSec,
    teamId: teamState.team.id,
    type: 'TIMEOUT',
    text: {
      'pt-BR': isAi
        ? `Tempo pedido pela IA (${teamState.team.abbr}) para esfriar a sequência!`
        : `Tempo pedido por ${teamState.team.abbr}! Fôlego recuperado e sequência rival esfriada.`,
      en: isAi
        ? `AI timeout called by ${teamState.team.abbr} to ice the run!`
        : `Timeout called by ${teamState.team.abbr}! Stamina boosted and rival run iced.`,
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
  const slot = outP.slotPos;
  outP.onCourt = false;
  outP.lastSubMin = outP.line.minutes;
  inP.onCourt = true;
  inP.slotPos = slot;
  inP.lastSubMin = inP.line.minutes;
  session.lastPlayKind = 'sub';
  session.lastActorId = inP.player.id;
  addEvent(session, {
    quarter: session.quarter,
    clockSec: session.clockSec,
    teamId: teamState.team.id,
    type: 'SUB',
    text: {
      'pt-BR': `Troca (${teamState.team.abbr}): entra ${inP.player.name} (${slot}), sai ${outP.player.name}.`,
      en: `Sub (${teamState.team.abbr}): ${inP.player.name} (${slot}) in for ${outP.player.name}.`,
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

function beginQuarterIfNeeded(session: LiveMatchSession) {
  if (session.quarterStarted || session.finished) return;
  const isOT = session.quarter >= 5;
  const durationSec = isOT ? 300 : 720;

  if (session.quarter > 1) {
    const restBoost = session.quarter === 3 ? 16 : 6;
    for (const side of [session.home, session.away]) {
      for (const p of side.players) {
        p.stamina = clamp(p.stamina + (p.onCourt ? restBoost : restBoost + 4), 0, 100);
      }
    }
    if (session.quarter === 3) {
      maybeAdjustAiTactics(session.home, session.away, session.home.score - session.away.score, session.quarter);
      maybeAdjustAiTactics(session.away, session.home, session.away.score - session.home.score, session.quarter);
    }
  }

  if (isOT) {
    session.overtimes++;
    // NBA rule: each team receives 2 timeouts per overtime period
    session.home.timeoutsLeft = Math.min(4, session.home.timeoutsLeft + 2);
    session.away.timeoutsLeft = Math.min(4, session.away.timeoutsLeft + 2);
    addEvent(session, {
      quarter: session.quarter,
      clockSec: 300,
      teamId: null,
      type: 'OT_START',
      text: {
        'pt-BR': `Prorrogação ${session.overtimes}! (+2 tempos para cada time)`,
        en: `Overtime ${session.overtimes}! (+2 timeouts each)`,
      },
    });
  }

  session.home.teamFoulsQuarter = 0;
  session.away.teamFoulsQuarter = 0;
  session.quarterHomeStart = session.home.score;
  session.quarterAwayStart = session.away.score;
  const avgPoss = Math.round(
    (getTeamPacePossessions(session.home.team, isOT) + getTeamPacePossessions(session.away.team, isOT)) / 2,
  );
  session.quarterTotalPoss = avgPoss * 2;
  session.quarterPossIndex = 0;
  session.clockSec = durationSec;
  session.quarterStarted = true;

  autoRotate(session, session.home, session.quarter, durationSec, true);
  autoRotate(session, session.away, session.quarter, durationSec, true);
}

function finishQuarter(session: LiveMatchSession) {
  const isOT = session.quarter >= 5;
  session.home.quarterScores.push(session.home.score - session.quarterHomeStart);
  session.away.quarterScores.push(session.away.score - session.quarterAwayStart);
  session.clockSec = 0;
  session.lastPlayKind = 'end';
  session.quarterStarted = false;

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
    session.clockSec = session.quarter >= 5 ? 300 : 720;
  }
}

export function stepLivePossession(rng: Rng, session: LiveMatchSession): boolean {
  if (session.finished) return true;
  beginQuarterIfNeeded(session);

  const isOT = session.quarter >= 5;
  const durationSec = isOT ? 300 : 720;
  const totalPoss = session.quarterTotalPoss;
  const secPerPoss = durationSec / totalPoss;
  const i = session.quarterPossIndex;

  const clockSec = Math.max(0, Math.round(durationSec - i * secPerPoss));
  session.clockSec = clockSec;
  const isClutch = session.quarter >= 4 && clockSec <= 120 && Math.abs(session.home.score - session.away.score) <= 8;
  // Alternating quarter tip/possession (Q1/Q4 home first, Q2/Q3 away first)
  const quarterFirst: 'home' | 'away' = session.quarter === 2 || session.quarter === 3 ? 'away' : 'home';
  const offSide: 'home' | 'away' = i % 2 === 0 ? quarterFirst : quarterFirst === 'home' ? 'away' : 'home';

  simulatePossession(rng, session, offSide, clockSec, isClutch);

  const dtMin = secPerPoss / 60;
  for (const side of [session.home, session.away]) {
    for (const p of side.players) {
      if (p.onCourt) {
        p.line.minutes += dtMin;
        const drain = 1.75 - (p.player.attrs.phy - 70) * 0.015;
        p.stamina = clamp(p.stamina - drain * dtMin, 0, 100);
      } else {
        p.stamina = clamp(p.stamina + 2.8 * dtMin, 0, 100);
      }
    }
  }

  maybeAiTimeout(session, 'home', clockSec, callTimeout);
  maybeAiTimeout(session, 'away', clockSec, callTimeout);

  if (i % 4 === 3) {
    autoRotate(session, session.home, session.quarter, clockSec);
    autoRotate(session, session.away, session.quarter, clockSec);
  }

  session.quarterPossIndex++;
  if (session.quarterPossIndex >= totalPoss) {
    finishQuarter(session);
    return true;
  }
  return false;
}

export function stepLiveQuarter(rng: Rng, session: LiveMatchSession): void {
  if (session.finished) return;
  let guard = 0;
  while (!session.finished && guard < 120) {
    const ended = stepLivePossession(rng, session);
    guard++;
    if (ended) break;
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
  homeArenaLevel = 1,
): BoxScore {
  const session = createLiveMatch(gameId, homeTeam, homeRoster, awayTeam, awayRoster, homeArenaLevel);
  let safety = 0;
  while (!session.finished && safety < 10) {
    stepLiveQuarter(rng, session);
    safety++;
  }
  return finalizeLiveMatch(session);
}

const LIVE_STORAGE_KEY = 'hardwood_coach_live_match_v1';

export function saveLiveMatch(session: LiveMatchSession) {
  try {
    localStorage.setItem(LIVE_STORAGE_KEY, JSON.stringify(session));
  } catch (err) {
    console.error('Failed to save live match session:', err);
  }
}

export function loadLiveMatch(): LiveMatchSession | null {
  try {
    const raw = localStorage.getItem(LIVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveMatchSession;
    if (!parsed || !parsed.home || !parsed.away || !Array.isArray(parsed.home.players) || !Array.isArray(parsed.away.players)) {
      return null;
    }
    if (parsed.finished) return null;
    return parsed;
  } catch (err) {
    console.error('Failed to load live match session:', err);
    return null;
  }
}

export function clearLiveMatch() {
  try {
    localStorage.removeItem(LIVE_STORAGE_KEY);
  } catch (err) {
    console.error('Failed to clear live match session:', err);
  }
}
