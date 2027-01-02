import type { BoxScore, LeagueState, Player, PlayerBoxLine } from '../types/game';
import {
  MAX_ROSTER_SIZE,
  MIN_ROSTER_SIZE,
  REGULAR_SEASON_ROUNDS,
  TRADE_COOLDOWN_ROUNDS,
} from '../i18n';
import { calcFairSalary, calcTeamPayroll, getTeamRoster } from './playerUtils';
import { computeScoutedRanges } from './generator';
import { simulateMatch } from './matchEngine';
import { clamp, randInt, uid, type Rng } from '../utils/rng';
import {
  emptyLeagueRecords,
  pickAllLeagueTeams,
  updateCareerRecords,
  updateSingleGameRecords,
} from './recordsEngine';
import {
  createEmptyAllTimeRecords,
  evaluateGmContract,
  startGmContract,
  updateAllTimeRecords,
} from './records';
import {
  evaluateTrade,
  executeTrade,
  runAiDeadlineMoves,
  updateAiBoardProfiles,
} from './tradeEngine';
import {
  assignPlayerMentor,
  awardMatchAndRoundDevelopment,
  getMaxDrillsPerRound,
  runSpecificDrill,
} from './trainingEngine';
import {
  createPlayoffRound1,
  getConferenceStandings,
  simulateEntirePlayoffSeries,
  simulatePlayoffGame,
} from './playoffEngine';
import {
  advanceToNextSeason,
  autoAdvanceAiDraftPicks,
  autoDraftRemaining,
  pickDraftProspect,
  runDraftLottery,
} from './offseasonEngine';
import {
  compactBoxScore,
  compactLeagueForStorage,
  consumeSaveCorruptionWarning,
  loadLeague,
  migrateLeagueSave,
  saveLeague,
  STORAGE_KEY,
} from './saveStorage';

export {
  emptyLeagueRecords,
  pickAllLeagueTeams,
  updateCareerRecords,
  updateSingleGameRecords,
  createEmptyAllTimeRecords,
  evaluateGmContract,
  startGmContract,
  updateAllTimeRecords,
  evaluateTrade,
  executeTrade,
  runAiDeadlineMoves,
  updateAiBoardProfiles,
  assignPlayerMentor,
  getMaxDrillsPerRound,
  runSpecificDrill,
  getConferenceStandings,
  simulatePlayoffGame,
  simulateEntirePlayoffSeries,
  runDraftLottery,
  autoAdvanceAiDraftPicks,
  pickDraftProspect,
  autoDraftRemaining,
  advanceToNextSeason,
  compactBoxScore,
  compactLeagueForStorage,
  consumeSaveCorruptionWarning,
  loadLeague,
  migrateLeagueSave,
  saveLeague,
  STORAGE_KEY,
};

function applyBoxToSeasonStats(player: Player, line: PlayerBoxLine) {
  for (const target of [player.seasonStats, player.careerStats]) {
    target.games += 1;
    target.minutes = Math.round((target.minutes + line.minutes) * 10) / 10;
    target.pts += line.pts;
    target.reb += line.reb;
    target.ast += line.ast;
    target.stl += line.stl;
    target.blk += line.blk;
    target.tov += line.tov;
    target.pf += line.pf;
    target.fgm += line.fgm;
    target.fga += line.fga;
    target.tpm += line.tpm;
    target.tpa += line.tpa;
    target.ftm += line.ftm;
    target.fta += line.fta;

    const cats = [line.pts, line.reb, line.ast, line.stl, line.blk].filter((v) => v >= 10).length;
    if (cats >= 3) target.tripleDoubles += 1;
    else if (cats >= 2) target.doubleDoubles += 1;
  }

  player.fatigue = clamp(Math.round(player.fatigue + Math.max(0, (line.minutes - 18) * 0.55)), 0, 100);
}

export function getFacilityUpgradeCost(currentLevel: number): number {
  const costs = [0, 8, 14, 22, 32, 0];
  return costs[clamp(currentLevel, 1, 5)] ?? 0;
}

export function upgradeFacility(
  state: LeagueState,
  key: 'trainingCenter' | 'medicalLab' | 'arena' | 'scouting',
  rng: Rng = Math.random,
): { ok: boolean; reason?: 'max' | 'funds' } {
  if (!state.facilities) {
    state.facilities = { trainingCenter: 1, medicalLab: 1, arena: 1 };
  }
  if (typeof state.budget !== 'number') state.budget = 18;

  const current = key === 'scouting' ? state.scoutingLevel : state.facilities[key];
  if (current >= 5) return { ok: false, reason: 'max' };
  const cost = getFacilityUpgradeCost(current);
  if (state.budget < cost) return { ok: false, reason: 'funds' };

  state.budget = Math.round((state.budget - cost) * 10) / 10;
  if (key === 'scouting') {
    state.scoutingLevel = current + 1;
    for (const pr of state.draftClass ?? []) {
      Object.assign(pr, computeScoutedRanges(pr.ovr, pr.potential, state.scoutingLevel, rng));
    }
  } else {
    state.facilities[key] = current + 1;
  }
  return { ok: true };
}

export function extendPlayerContract(
  state: LeagueState,
  playerId: string,
  teamId: string,
): { ok: boolean; reason?: 'not_found' | 'max_years' } {
  const player = state.players.find((p) => p.id === playerId && p.teamId === teamId);
  if (!player) return { ok: false, reason: 'not_found' };
  if (player.contractYears >= 4) return { ok: false, reason: 'max_years' };
  player.contractYears = Math.min(4, player.contractYears + 2);
  player.salary = calcFairSalary(player.ovr, player.age);
  player.morale = clamp(player.morale + 10, 0, 100);
  return { ok: true };
}

function recoverLeagueFatigue(state: LeagueState, playedIds: Set<string>, rng?: Rng) {
  const medLevel = state.facilities?.medicalLab ?? 1;
  const medBonus = Math.max(0, medLevel - 1);
  for (const p of state.players) {
    const isUser = p.teamId === state.userTeamId;
    const bonus = isUser ? medBonus * 2 : 0;

    if ((p.injuryGamesLeft ?? 0) > 0) {
      p.injuryGamesLeft = Math.max(0, (p.injuryGamesLeft ?? 0) - 1);
    } else if (rng && playedIds.has(p.id) && p.fatigue >= 35) {
      const risk = Math.max(0.002, 0.011 - (isUser ? medBonus * 0.002 : 0));
      if (rng() < risk) {
        p.injuryGamesLeft = randInt(rng, 2, 5);
        if (isUser) {
          state.news.unshift({
            id: uid('n', rng),
            season: state.season,
            round: state.round,
            text: {
              'pt-BR': `DM: ${p.name} sofreu uma torção e fica fora por ${p.injuryGamesLeft} jogos.`,
              en: `Injury Report: ${p.name} sprained an ankle — out ${p.injuryGamesLeft} games.`,
            },
          });
        }
      }
    }

    if (!playedIds.has(p.id)) {
      p.fatigue = clamp(p.fatigue - (10 + bonus), 0, 100);
    } else {
      p.fatigue = clamp(p.fatigue - (3 + bonus), 0, 100);
    }
  }
}

export function applyRegularGameResult(state: LeagueState, gameId: string, box: BoxScore) {
  const game = state.schedule.find((g) => g.id === gameId);
  if (!game || game.played) return;
  game.played = true;
  const involvesUser = game.homeTeamId === state.userTeamId || game.awayTeamId === state.userTeamId;
  game.result = compactBoxScore(box, !involvesUser);

  const home = state.teams.find((t) => t.id === game.homeTeamId);
  const away = state.teams.find((t) => t.id === game.awayTeamId);
  if (!home || !away) return;

  home.record.ptsFor += box.home.score;
  home.record.ptsAgainst += box.away.score;
  away.record.ptsFor += box.away.score;
  away.record.ptsAgainst += box.home.score;

  if (box.home.score > box.away.score) {
    home.record.wins += 1;
    home.record.homeWins += 1;
    home.record.streak = home.record.streak > 0 ? home.record.streak + 1 : 1;
    away.record.losses += 1;
    away.record.awayLosses += 1;
    away.record.streak = away.record.streak < 0 ? away.record.streak - 1 : -1;
  } else {
    away.record.wins += 1;
    away.record.awayWins += 1;
    away.record.streak = away.record.streak > 0 ? away.record.streak + 1 : 1;
    home.record.losses += 1;
    home.record.homeLosses += 1;
    home.record.streak = home.record.streak < 0 ? home.record.streak - 1 : -1;
  }

  const playerMap = new Map(state.players.map((p) => [p.id, p]));
  for (const line of [...box.home.players, ...box.away.players]) {
    if (line.minutes <= 0) continue;
    const p = playerMap.get(line.playerId);
    if (p) applyBoxToSeasonStats(p, line);
  }
  updateSingleGameRecords(state, box);

  const userWon =
    (game.homeTeamId === state.userTeamId && box.home.score > box.away.score) ||
    (game.awayTeamId === state.userTeamId && box.away.score > box.home.score);
  if (userWon) {
    const arenaLevel = state.facilities?.arena ?? 1;
    state.budget = Math.round(((state.budget ?? 18) + 0.6 + arenaLevel * 0.25) * 10) / 10;
  }

  if (involvesUser) {
    state.lastBoxScore = box;
  }
}

export function maybeAdvanceRegularPhase(state: LeagueState, rng: Rng) {
  if (state.phase !== 'REGULAR') return;
  if (state.round > REGULAR_SEASON_ROUNDS || state.schedule.every((g) => g.played)) {
    state.phase = 'PLAYOFFS';
    state.playoffs = createPlayoffRound1(state.teams);
    state.news.unshift({
      id: uid('n', rng),
      season: state.season,
      round: REGULAR_SEASON_ROUNDS,
      text: {
        'pt-BR': `Playoffs da Temporada ${state.season} definidos! 4 do Leste e 4 do Oeste na disputa.`,
        en: `Season ${state.season} Playoffs set! Top 4 East and West battle for the ring.`,
      },
    });
  }
}

export function simulateCurrentRound(state: LeagueState, rng: Rng, userLiveBox?: BoxScore): LeagueState {
  if (state.phase !== 'REGULAR') return state;
  const roundGames = state.schedule.filter((g) => g.round === state.round && !g.played);
  const roundPlayedIds = new Set<string>();
  const roundBoxes: BoxScore[] = [];
  for (const game of roundGames) {
    const isUserGame = game.homeTeamId === state.userTeamId || game.awayTeamId === state.userTeamId;
    let box: BoxScore;
    if (isUserGame && userLiveBox) {
      box = userLiveBox;
    } else {
      const home = state.teams.find((t) => t.id === game.homeTeamId)!;
      const away = state.teams.find((t) => t.id === game.awayTeamId)!;
      const homeArenaLevel = home.id === state.userTeamId ? (state.facilities?.arena ?? 1) : 1;
      box = simulateMatch(
        rng,
        game.id,
        home,
        getTeamRoster(state.players, home.id),
        away,
        getTeamRoster(state.players, away.id),
        homeArenaLevel,
      );
    }
    applyRegularGameResult(state, game.id, box);
    roundBoxes.push(box);
    for (const line of [...box.home.players, ...box.away.players]) {
      if (line.minutes > 0) roundPlayedIds.add(line.playerId);
    }
  }
  if (roundGames.length > 0) {
    recoverLeagueFatigue(state, roundPlayedIds, rng);
    awardMatchAndRoundDevelopment(state, roundBoxes, true, rng);
  }
  state.round += 1;
  if (state.phase === 'REGULAR' && (state.round === 9 || state.round === 15 || state.round === 19)) {
    runAiDeadlineMoves(state, rng);
  }
  maybeAdvanceRegularPhase(state, rng);
  if (state.news.length > 60) state.news = state.news.slice(0, 60);
  return { ...state };
}

export function simulateMultipleRounds(state: LeagueState, rng: Rng, count: number): LeagueState {
  for (let i = 0; i < count; i++) {
    if (state.phase !== 'REGULAR') break;
    simulateCurrentRound(state, rng);
  }
  return { ...state };
}

export function signFreeAgent(state: LeagueState, playerId: string, teamId: string): { ok: boolean; reason?: string } {
  const player = state.players.find((p) => p.id === playerId && p.teamId === null);
  if (!player) return { ok: false, reason: 'not_found' };
  const roster = getTeamRoster(state.players, teamId);
  if (roster.length >= MAX_ROSTER_SIZE) return { ok: false, reason: 'roster_full' };
  const payroll = calcTeamPayroll(state.players, teamId);
  if (payroll + player.salary > state.salaryCap + 6 && player.salary > 2.5) {
    return { ok: false, reason: 'cap' };
  }
  player.teamId = teamId;
  player.contractYears = 2;
  player.morale = 80;
  if (state.phase === 'REGULAR') {
    player.tradeCooldownUntilRound = state.round + TRADE_COOLDOWN_ROUNDS;
  }
  return { ok: true };
}

export function toggleGLeague(
  state: LeagueState,
  playerId: string,
  teamId: string,
): { ok: boolean; reason?: 'age' | 'roster_min' | 'not_found' } {
  const player = state.players.find((p) => p.id === playerId && p.teamId === teamId);
  if (!player) return { ok: false, reason: 'not_found' };
  if (player.inGLeague) {
    player.inGLeague = false;
    return { ok: true };
  }
  if (player.age > 23) return { ok: false, reason: 'age' };
  const activeCount = getTeamRoster(state.players, teamId).filter((p) => !p.inGLeague).length;
  if (activeCount <= MIN_ROSTER_SIZE) return { ok: false, reason: 'roster_min' };
  player.inGLeague = true;
  return { ok: true };
}

export function waivePlayer(state: LeagueState, playerId: string, teamId: string): { ok: boolean } {
  const roster = getTeamRoster(state.players, teamId);
  if (roster.length <= MIN_ROSTER_SIZE) return { ok: false };
  const player = state.players.find((p) => p.id === playerId && p.teamId === teamId);
  if (!player) return { ok: false };
  player.teamId = null;
  player.contractYears = 1;
  return { ok: true };
}
