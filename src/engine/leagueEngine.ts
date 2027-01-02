import type {
  BoxScore,
  Conference,
  LeagueState,
  Player,
  PlayerBoxLine,
  PlayoffSeries,
  Team,
} from '../types/game';

import {
  MAX_ROSTER_SIZE,
  MIN_ROSTER_SIZE,
  REGULAR_SEASON_ROUNDS,
  TRADE_COOLDOWN_ROUNDS,
} from '../i18n';
import {
  calcFairSalary,
  calcTeamPayroll,
  emptySeasonStats,
  getTeamRoster,
} from './playerUtils';
import {
  computeScoutedRanges,
  generateDraftClass,
  generatePlayer,
  generateSchedule,
} from './generator';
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
  runOffseasonPlayerProgression,
  runSpecificDrill,
} from './trainingEngine';
import { DEFAULT_PLAYBOOK } from './match/playbook';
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

  // Fatigue accumulation (recovers partially on rest/between rounds)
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
      // Short realistic injury risk (2-5 games), lowered by Medical Lab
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
  game.result = box;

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
    if (p) {
      applyBoxToSeasonStats(p, line);
    }
  }
  updateSingleGameRecords(state, box);

  const userWon =
    (game.homeTeamId === state.userTeamId && box.home.score > box.away.score) ||
    (game.awayTeamId === state.userTeamId && box.away.score > box.home.score);
  if (userWon) {
    const arenaLevel = state.facilities?.arena ?? 1;
    state.budget = Math.round(((state.budget ?? 18) + 0.6 + arenaLevel * 0.25) * 10) / 10;
  }

  if (game.homeTeamId === state.userTeamId || game.awayTeamId === state.userTeamId) {
    state.lastBoxScore = box;
  }
}

export function getConferenceStandings(teams: Team[], conference: Conference): Team[] {
  return teams
    .filter((t) => t.conference === conference)
    .sort((a, b) => {
      if (b.record.wins !== a.record.wins) return b.record.wins - a.record.wins;
      const diffA = a.record.ptsFor - a.record.ptsAgainst;
      const diffB = b.record.ptsFor - b.record.ptsAgainst;
      return diffB - diffA;
    });
}

function createPlayoffRound1(teams: Team[]): PlayoffSeries[] {
  const east = getConferenceStandings(teams, 'East').slice(0, 4);
  const west = getConferenceStandings(teams, 'West').slice(0, 4);
  const series: PlayoffSeries[] = [
    { id: 'po_e_sf1', round: 1, conference: 'East', bestOf: 5, topSeedId: east[0].id, bottomSeedId: east[3].id, topWins: 0, bottomWins: 0, winnerId: null, games: [] },
    { id: 'po_e_sf2', round: 1, conference: 'East', bestOf: 5, topSeedId: east[1].id, bottomSeedId: east[2].id, topWins: 0, bottomWins: 0, winnerId: null, games: [] },
    { id: 'po_w_sf1', round: 1, conference: 'West', bestOf: 5, topSeedId: west[0].id, bottomSeedId: west[3].id, topWins: 0, bottomWins: 0, winnerId: null, games: [] },
    { id: 'po_w_sf2', round: 1, conference: 'West', bestOf: 5, topSeedId: west[1].id, bottomSeedId: west[2].id, topWins: 0, bottomWins: 0, winnerId: null, games: [] },
  ];
  return series;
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
  // Living league: AI teams make strategic deadline moves on key rounds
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

function advancePlayoffsBracket(state: LeagueState, rng: Rng) {
  const r1 = state.playoffs.filter((s) => s.round === 1);
  const r2 = state.playoffs.filter((s) => s.round === 2);
  const r3 = state.playoffs.filter((s) => s.round === 3);

  if (r2.length === 0 && r1.length === 4 && r1.every((s) => s.winnerId)) {
    const eastWinners = r1.filter((s) => s.conference === 'East').map((s) => s.winnerId!);
    const westWinners = r1.filter((s) => s.conference === 'West').map((s) => s.winnerId!);
    state.playoffs.push(
      { id: 'po_e_cf', round: 2, conference: 'East', bestOf: 5, topSeedId: eastWinners[0], bottomSeedId: eastWinners[1], topWins: 0, bottomWins: 0, winnerId: null, games: [] },
      { id: 'po_w_cf', round: 2, conference: 'West', bestOf: 5, topSeedId: westWinners[0], bottomSeedId: westWinners[1], topWins: 0, bottomWins: 0, winnerId: null, games: [] },
    );
  } else if (r3.length === 0 && r2.length === 2 && r2.every((s) => s.winnerId)) {
    const eChamp = r2.find((s) => s.conference === 'East')!.winnerId!;
    const wChamp = r2.find((s) => s.conference === 'West')!.winnerId!;
    state.playoffs.push({
      id: 'po_finals',
      round: 3,
      conference: 'Finals',
      bestOf: 7,
      topSeedId: eChamp,
      bottomSeedId: wChamp,
      topWins: 0,
      bottomWins: 0,
      winnerId: null,
      games: [],
    });
  } else if (r3.length === 1 && r3[0].winnerId) {
    const finals = r3[0];
    const championId = finals.winnerId!;
    const runnerUpId = finals.topSeedId === championId ? finals.bottomSeedId : finals.topSeedId;
    const champTeam = state.teams.find((t) => t.id === championId);
    if (champTeam) champTeam.championships += 1;

    // Regular season MVP & Scoring leader
    const activePlayers = state.players.filter((p) => p.seasonStats.games >= 15);
    const pool = activePlayers.length > 0 ? activePlayers : state.players;
    const mvp = [...pool].sort((a, b) => {
      const score = (p: Player) => {
        const g = Math.max(1, p.seasonStats.games);
        const team = state.teams.find((t) => t.id === p.teamId);
        const winBonus = team ? team.record.wins * 0.45 : 0;
        return (
          (p.seasonStats.pts + p.seasonStats.reb * 1.1 + p.seasonStats.ast * 1.35 + (p.seasonStats.stl + p.seasonStats.blk) * 1.5 - p.seasonStats.tov) / g +
          winBonus
        );
      };
      return score(b) - score(a);
    })[0];

    const scorer = [...pool].sort((a, b) => {
      return b.seasonStats.pts / Math.max(1, b.seasonStats.games) - a.seasonStats.pts / Math.max(1, a.seasonStats.games);
    })[0];

    // Finals MVP from winning team's box scores
    const champTotals = new Map<string, { name: string; score: number }>();
    for (const g of finals.games) {
      const tb = g.home.teamId === championId ? g.home : g.away;
      for (const pl of tb.players) {
        const cur = champTotals.get(pl.playerId) ?? { name: pl.name, score: 0 };
        cur.score += pl.pts + pl.reb * 1.1 + pl.ast * 1.35 + (pl.stl + pl.blk) * 1.5 - pl.tov;
        champTotals.set(pl.playerId, cur);
      }
    }
    const fmvpEntry = [...champTotals.entries()].sort((a, b) => b[1].score - a[1].score)[0];

    const allLeague = pickAllLeagueTeams(state, pool);
    updateCareerRecords(state);

    const award = {
      season: state.season,
      championTeamId: championId,
      runnerUpTeamId: runnerUpId,
      mvpPlayerId: mvp?.id ?? '',
      mvpName: mvp?.name ?? '-',
      mvpTeamId: mvp?.teamId ?? '',
      finalsMvpPlayerId: fmvpEntry?.[0] ?? '',
      finalsMvpName: fmvpEntry?.[1].name ?? '-',
      finalsMvpTeamId: championId,
      scoringLeaderId: scorer?.id ?? '',
      scoringLeaderName: scorer?.name ?? '-',
      scoringLeaderPpg: Math.round(((scorer?.seasonStats.pts ?? 0) / Math.max(1, scorer?.seasonStats.games ?? 1)) * 10) / 10,
      allLeagueFirst: allLeague.first,
      allLeagueSecond: allLeague.second,
    };
    state.history.unshift(award);
    state.allTimeRecords = updateAllTimeRecords(state.allTimeRecords, award, state.players, state.teams);
    if (state.gmContract) {
      state.gmContract = evaluateGmContract(state.gmContract, {
        season: state.season,
        championTeamId: championId,
        runnerUpTeamId: runnerUpId,
        userTeamId: state.userTeamId,
      });
    }

    state.news.unshift({
      id: uid('n', rng),
      season: state.season,
      round: REGULAR_SEASON_ROUNDS,
      text: {
        'pt-BR': `${champTeam?.city} ${champTeam?.name} é CAMPEÃO da Temporada ${state.season}! Finals MVP: ${fmvpEntry?.[1].name ?? '-'}.`,
        en: `${champTeam?.city} ${champTeam?.name} wins the Season ${state.season} Championship! Finals MVP: ${fmvpEntry?.[1].name ?? '-'}.`,
      },
    });

    state.phase = 'LOTTERY';
    if (state.news.length > 60) state.news = state.news.slice(0, 60);
  }
}

export function simulatePlayoffGame(
  state: LeagueState,
  rng: Rng,
  seriesId: string,
  userLiveBox?: BoxScore,
): LeagueState {
  if (state.phase !== 'PLAYOFFS') return state;
  const series = state.playoffs.find((s) => s.id === seriesId);
  if (!series || series.winnerId) return state;

  const gameNum = series.topWins + series.bottomWins + 1;
  const topHome = gameNum === 1 || gameNum === 2 || gameNum === 5 || gameNum === 7;
  const homeId = topHome ? series.topSeedId : series.bottomSeedId;
  const awayId = topHome ? series.bottomSeedId : series.topSeedId;
  const home = state.teams.find((t) => t.id === homeId)!;
  const away = state.teams.find((t) => t.id === awayId)!;

  const homeArenaLevel = home.id === state.userTeamId ? (state.facilities?.arena ?? 1) : 1;
  const box =
    userLiveBox ??
    simulateMatch(
      rng,
      `${series.id}_g${gameNum}`,
      home,
      getTeamRoster(state.players, home.id),
      away,
      getTeamRoster(state.players, away.id),
      homeArenaLevel,
    );
  series.games.push(box);

  // Fix silent bug: accumulate playoff fatigue, tick injury healing, and award playoff XP
  const playedIds = new Set<string>();
  const playerMap = new Map(state.players.map((p) => [p.id, p]));
  for (const line of [...box.home.players, ...box.away.players]) {
    if (line.minutes > 0) {
      playedIds.add(line.playerId);
      const pl = playerMap.get(line.playerId);
      if (pl) {
        pl.fatigue = clamp(Math.round(pl.fatigue + Math.max(0, (line.minutes - 20) * 0.45)), 0, 100);
      }
    }
  }
  for (const pl of state.players) {
    if (pl.teamId !== homeId && pl.teamId !== awayId) continue;
    const isUser = pl.teamId === state.userTeamId;
    const medBonus = isUser ? Math.max(0, (state.facilities?.medicalLab ?? 1) - 1) * 2 : 0;
    if ((pl.injuryGamesLeft ?? 0) > 0) {
      pl.injuryGamesLeft = Math.max(0, (pl.injuryGamesLeft ?? 0) - 1);
    }
    pl.fatigue = clamp(pl.fatigue - (playedIds.has(pl.id) ? 4 + medBonus : 11 + medBonus), 0, 100);
  }
  awardMatchAndRoundDevelopment(state, [box], false, rng);

  const winnerId = box.home.score > box.away.score ? home.id : away.id;
  if (winnerId === series.topSeedId) series.topWins += 1;
  else series.bottomWins += 1;

  const needed = Math.ceil(series.bestOf / 2);
  if (series.topWins >= needed) series.winnerId = series.topSeedId;
  else if (series.bottomWins >= needed) series.winnerId = series.bottomSeedId;

  if (series.topSeedId === state.userTeamId || series.bottomSeedId === state.userTeamId) {
    state.lastBoxScore = box;
  }

  advancePlayoffsBracket(state, rng);
  return { ...state };
}

export function simulateEntirePlayoffSeries(state: LeagueState, rng: Rng, seriesId: string): LeagueState {
  let safety = 0;
  while (state.phase === 'PLAYOFFS' && safety < 10) {
    const series = state.playoffs.find((s) => s.id === seriesId);
    if (!series || series.winnerId) break;
    simulatePlayoffGame(state, rng, seriesId);
    safety++;
  }
  return { ...state };
}

export function runDraftLottery(state: LeagueState, rng: Rng): LeagueState {
  if (state.phase !== 'LOTTERY') return state;

  // Sort all 16 teams worst-to-best
  const ranked = [...state.teams].sort((a, b) => {
    if (a.record.wins !== b.record.wins) return a.record.wins - b.record.wins;
    return (a.record.ptsFor - a.record.ptsAgainst) - (b.record.ptsFor - b.record.ptsAgainst);
  });

  // Top 8 non-playoff teams enter a weighted lottery for picks 1..4
  const lottoPool = ranked.slice(0, 8).map((team, idx) => ({
    teamId: team.id,
    weight: Math.max(2, 18 - idx * 2),
  }));

  const topPicks: string[] = [];
  const pool = [...lottoPool];
  for (let p = 0; p < 4 && pool.length > 0; p++) {
    const total = pool.reduce((s, e) => s + e.weight, 0);
    let r = rng() * total;
    let pickIdx = 0;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].weight;
      if (r <= 0) {
        pickIdx = i;
        break;
      }
    }
    topPicks.push(pool[pickIdx].teamId);
    pool.splice(pickIdx, 1);
  }

  const remaining = ranked.map((t) => t.id).filter((id) => !topPicks.includes(id));
  const round1TeamOrder = [...topPicks, ...remaining];

  // Respect traded picks for current season (and honor Top-4 protection!)
  const seasonPicksR1 = state.picks.filter((p) => p.season === state.season && p.round === 1);
  const seasonPicksR2 = state.picks.filter((p) => p.season === state.season && p.round === 2);

  const resolvedR1Owners = round1TeamOrder.map((origId, slotIdx) => {
    const pk = seasonPicksR1.find((p) => p.originalTeamId === origId);
    if (!pk) return origId;
    if (pk.ownerTeamId !== origId && pk.protectedTop4 && slotIdx < 4) {
      // Top-4 protection triggered! Original team keeps pick, receiver gets next year's R1 if available.
      const receiverId = pk.ownerTeamId;
      pk.ownerTeamId = origId;
      pk.protectedTop4 = false;
      const nextYearPk = state.picks.find(
        (p) => p.season === state.season + 1 && p.round === 1 && p.originalTeamId === origId && p.ownerTeamId === origId,
      );
      if (nextYearPk) {
        nextYearPk.ownerTeamId = receiverId;
      }
      const origAbbr = state.teams.find((tm) => tm.id === origId)?.abbr ?? origId;
      const recvAbbr = state.teams.find((tm) => tm.id === receiverId)?.abbr ?? receiverId;
      state.news.unshift({
        id: uid('n', rng),
        season: state.season,
        round: REGULAR_SEASON_ROUNDS,
        text: {
          'pt-BR': `Proteção Top-4 ativada! ${origAbbr} mantém a escolha #${slotIdx + 1}; ${recvAbbr} recebe 1ª rodada de S${state.season + 1}.`,
          en: `Top-4 protection triggered! ${origAbbr} keeps pick #${slotIdx + 1}; ${recvAbbr} gets S${state.season + 1} 1st rounder.`,
        },
      });
      return origId;
    }
    return pk.ownerTeamId;
  });

  const mapOrder = (order: string[], seasonPicks: typeof seasonPicksR1) =>
    order.map((origId) => seasonPicks.find((pk) => pk.originalTeamId === origId)?.ownerTeamId ?? origId);

  const finalOrder = [
    ...resolvedR1Owners,
    ...mapOrder(round1TeamOrder, seasonPicksR2),
  ];

  state.draftOrder = finalOrder;
  state.draftPickIndex = 0;
  state.phase = 'DRAFT';

  // Auto-pick until user's turn or end
  autoAdvanceAiDraftPicks(state);
  return { ...state };
}

export function autoAdvanceAiDraftPicks(state: LeagueState) {
  while (
    state.phase === 'DRAFT' &&
    state.draftPickIndex < state.draftOrder.length &&
    state.draftOrder[state.draftPickIndex] !== state.userTeamId
  ) {
    const teamId = state.draftOrder[state.draftPickIndex];
    const available = state.draftClass.filter((p) => !p.draftedByTeamId);
    if (available.length === 0) break;
    const choice = available[0];
    pickDraftProspect(state, choice.id, teamId);
  }
  if (state.draftPickIndex >= state.draftOrder.length) {
    state.phase = 'FREE_AGENCY';
  }
}

export function pickDraftProspect(state: LeagueState, prospectId: string, teamId?: string): LeagueState {
  if (state.phase !== 'DRAFT') return state;
  const activeTeamId = teamId ?? state.draftOrder[state.draftPickIndex];
  if (!activeTeamId) return state;
  const prospect = state.draftClass.find((p) => p.id === prospectId && !p.draftedByTeamId);
  if (!prospect) return state;

  prospect.draftedByTeamId = activeTeamId;
  const newPlayer: Player = {
    id: prospect.id,
    name: prospect.name,
    age: prospect.age,
    pos: prospect.pos,
    secondaryPos: prospect.secondaryPos,
    teamId: activeTeamId,
    ovr: prospect.ovr,
    potential: prospect.potential,
    attrs: { ...prospect.attrs },
    trait: prospect.trait,
    tendency: prospect.tendency,
    salary: prospect.salary,
    contractYears: 3,
    fatigue: 0,
    morale: 85,
    targetMinutes: state.draftPickIndex < 10 ? 22 : 14,
    trainingFocus: prospect.trainingFocus,
    seasonStats: emptySeasonStats(),
    careerStats: emptySeasonStats(),
  };
  state.players.push(newPlayer);
  state.draftPickIndex += 1;

  if (state.draftPickIndex >= state.draftOrder.length) {
    state.phase = 'FREE_AGENCY';
  }
  return { ...state };
}

export function autoDraftRemaining(state: LeagueState): LeagueState {
  while (state.phase === 'DRAFT' && state.draftPickIndex < state.draftOrder.length) {
    const teamId = state.draftOrder[state.draftPickIndex];
    const available = state.draftClass.filter((p) => !p.draftedByTeamId);
    if (available.length === 0) break;
    pickDraftProspect(state, available[0].id, teamId);
  }
  state.phase = 'FREE_AGENCY';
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

export function advanceToNextSeason(state: LeagueState, rng: Rng): LeagueState {
  // 1. Focused player progression & aging (delegated to trainingEngine)
  runOffseasonPlayerProgression(state, rng);
  state.drillsUsedThisRound = 0;

  // Remove retired veterans (38+)
  state.players = state.players.filter((p) => p.age < 38 || p.ovr >= 78);

  // Ensure every team (including user's emergency fill) has at least MIN_ROSTER_SIZE players
  for (const team of state.teams) {
    const minNeeded = team.id === state.userTeamId ? MIN_ROSTER_SIZE : 9;
    let roster = getTeamRoster(state.players, team.id);
    while (roster.length < minNeeded) {
      const fa = state.players
        .filter((p) => p.teamId === null)
        .sort((a, b) => b.ovr - a.ovr)[0];
      if (!fa) break;
      fa.teamId = team.id;
      fa.contractYears = randInt(rng, 1, 3);
      roster = getTeamRoster(state.players, team.id);
    }
  }

  // Ensure healthy FA pool
  const usedNames = new Set(state.players.map((p) => p.name));
  const faCount = state.players.filter((p) => p.teamId === null).length;
  const positions: Player['pos'][] = ['PG', 'SG', 'SF', 'PF', 'C'];
  for (let i = faCount; i < 16; i++) {
    const pos = positions[i % 5];
    const p = generatePlayer(rng, pos, randInt(rng, 64, 77), randInt(rng, 22, 31), null, 16, usedNames);
    p.contractYears = 1;
    state.players.push(p);
  }

  // Update AI board profiles cyclically before resetting records
  updateAiBoardProfiles(state);

  // Seasonal arena ticket revenue
  const arenaLvl = state.facilities?.arena ?? 1;
  state.budget = Math.round(((state.budget ?? 18) + 8 + arenaLvl * 4) * 10) / 10;

  // Advance season counters
  state.season += 1;
  state.round = 1;
  state.phase = 'REGULAR';
  state.playoffs = [];
  state.draftOrder = [];
  state.draftPickIndex = 0;

  for (const team of state.teams) {
    team.record = {
      wins: 0,
      losses: 0,
      ptsFor: 0,
      ptsAgainst: 0,
      streak: 0,
      homeWins: 0,
      homeLosses: 0,
      awayWins: 0,
      awayLosses: 0,
    };
  }

  // Generate new schedule, future picks (season + 2), and new draft class
  state.schedule = generateSchedule(rng, state.teams);
  const targetFutureSeason = state.season + 2;
  if (!state.picks.some((pk) => pk.season === targetFutureSeason)) {
    for (const round of [1, 2] as const) {
      for (const team of state.teams) {
        state.picks.push({
          id: `pk_${targetFutureSeason}_r${round}_${team.id}`,
          season: targetFutureSeason,
          round,
          originalTeamId: team.id,
          ownerTeamId: team.id,
        });
      }
    }
  }
  state.picks = state.picks.filter((pk) => pk.season >= state.season);
  state.draftClass = generateDraftClass(rng, state.scoutingLevel, usedNames);

  state.news.unshift({
    id: uid('n', rng),
    season: state.season,
    round: 1,
    text: {
      'pt-BR': `Temporada ${state.season} iniciada! Elencos evoluídos e nova classe de Draft pronta.`,
      en: `Season ${state.season} tips off! Rosters progressed and a new Draft class is ready.`,
    },
  });
  if (state.news.length > 60) {
    state.news = state.news.slice(0, 60);
  }

  return { ...state };
}

export const STORAGE_KEY = 'hardwood_coach_save_v1';
const CURRENT_SAVE_VERSION = 2;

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
  parsed.version = CURRENT_SAVE_VERSION;
  return parsed;
}

let lastSaveCorruptFlag = false;
export function consumeSaveCorruptionWarning(): boolean {
  const had = lastSaveCorruptFlag;
  lastSaveCorruptFlag = false;
  return had;
}

export function saveLeague(state: LeagueState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, version: CURRENT_SAVE_VERSION }));
  } catch (err) {
    console.error('Failed to save Hardwood Coach state:', err);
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
