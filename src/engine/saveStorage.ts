import type { BoxScore, LeagueState } from '../types/game';
import { emptyLeagueRecords } from './recordsEngine';
import { createEmptyAllTimeRecords } from './records';
import { DEFAULT_PLAYBOOK } from './match/playbook';

export const STORAGE_KEY = 'hardwood_coach_save_v1';
const CURRENT_SAVE_VERSION = 2;

/**
 * Strips bulky play-by-play event logs from archived schedule/playoff BoxScores.
 * Full play-by-play is preserved only on `state.lastBoxScore`, preventing
 * localStorage from exceeding the browser's 5 MB quota mid-season.
 */
export function compactBoxScore(box: BoxScore, stripPlayers = false): BoxScore {
  return {
    gameId: box.gameId,
    overtimes: box.overtimes,
    mvpPlayerId: box.mvpPlayerId,
    events: [],
    home: stripPlayers ? { ...box.home, players: [] } : { ...box.home },
    away: stripPlayers ? { ...box.away, players: [] } : { ...box.away },
  };
}

export function compactLeagueForStorage(state: LeagueState, aggressive = false): LeagueState {
  for (const g of state.schedule) {
    if (g.result) {
      const involvesUser = g.homeTeamId === state.userTeamId || g.awayTeamId === state.userTeamId;
      g.result = compactBoxScore(g.result, aggressive || !involvesUser);
    }
  }
  for (const s of state.playoffs) {
    if (Array.isArray(s.games)) {
      const keepPlayers = !aggressive && s.round === 3 && !s.winnerId;
      s.games = s.games.map((g) => compactBoxScore(g, !keepPlayers));
    }
  }
  if (aggressive && state.lastBoxScore) {
    state.lastBoxScore = compactBoxScore(state.lastBoxScore, false);
  }
  if (state.news.length > 60) {
    state.news = state.news.slice(0, 60);
  }
  return state;
}

export function migrateLeagueSave(parsed: LeagueState): LeagueState {
  if (!parsed.records) {
    parsed.records = emptyLeagueRecords();
  }
  if (!parsed.allTimeRecords) {
    parsed.allTimeRecords = createEmptyAllTimeRecords();
  }
  if (!parsed.facilities) {
    parsed.facilities = { trainingCenter: 1, medicalLab: 1, arena: 1 };
  }
  if (typeof parsed.budget !== 'number') {
    parsed.budget = 18;
  }
  if (typeof parsed.scoutingLevel !== 'number') {
    parsed.scoutingLevel = 1;
  }
  if (typeof parsed.draftPickIndex !== 'number') {
    parsed.draftPickIndex = 0;
  }
  if (!Array.isArray(parsed.schedule)) parsed.schedule = [];
  if (!Array.isArray(parsed.picks)) parsed.picks = [];
  if (!Array.isArray(parsed.playoffs)) parsed.playoffs = [];
  if (!Array.isArray(parsed.draftClass)) parsed.draftClass = [];
  if (!Array.isArray(parsed.draftOrder)) parsed.draftOrder = [];
  if (!Array.isArray(parsed.history)) parsed.history = [];
  if (!Array.isArray(parsed.news)) parsed.news = [];
  if (parsed.lastBoxScore === undefined) parsed.lastBoxScore = null;
  if (typeof parsed.drillsUsedThisRound !== 'number') parsed.drillsUsedThisRound = 0;
  for (const tm of parsed.teams) {
    if (!tm.tactics.playbook || tm.tactics.playbook.length === 0) {
      tm.tactics.playbook = DEFAULT_PLAYBOOK.map((pl) => ({ ...pl }));
    }
    if (tm.tactics.activePlayId === undefined) tm.tactics.activePlayId = null;
  }
  for (const p of parsed.players) {
    if (typeof p.targetMinutes !== 'number') p.targetMinutes = p.ovr >= 80 ? 32 : 18;
    if (typeof p.fatigue !== 'number') p.fatigue = 0;
    if (typeof p.xp !== 'number') p.xp = 0;
  }
  compactLeagueForStorage(parsed, false);
  parsed.version = CURRENT_SAVE_VERSION;
  return parsed;
}

let lastSaveCorruptFlag = false;
export function consumeSaveCorruptionWarning(): boolean {
  const had = lastSaveCorruptFlag;
  lastSaveCorruptFlag = false;
  return had;
}

export function saveLeague(state: LeagueState): boolean {
  try {
    compactLeagueForStorage(state, false);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, version: CURRENT_SAVE_VERSION }));
    return true;
  } catch (err) {
    try {
      const slim = compactLeagueForStorage(structuredClone(state), true);
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...slim, version: CURRENT_SAVE_VERSION }));
      return true;
    } catch (retryErr) {
      console.error('Failed to save Hardwood Coach state even after compaction:', err, retryErr);
      return false;
    }
  }
}

export function loadLeague(): LeagueState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LeagueState;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.teams) || !Array.isArray(parsed.players)) {
      lastSaveCorruptFlag = true;
      return null;
    }
    return migrateLeagueSave(parsed);
  } catch (err) {
    console.error('Failed to load Hardwood Coach state:', err);
    lastSaveCorruptFlag = true;
    return null;
  }
}
