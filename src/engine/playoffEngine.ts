import type { BoxScore, Conference, LeagueState, Player, PlayoffSeries, Team } from '../types/game';
import { REGULAR_SEASON_ROUNDS } from '../i18n';
import { getTeamRoster } from './playerUtils';
import { simulateMatch } from './matchEngine';
import { clamp, uid, type Rng } from '../utils/rng';
import { pickAllLeagueTeams, updateCareerRecords } from './recordsEngine';
import { evaluateGmContract, updateAllTimeRecords } from './records';
import { awardMatchAndRoundDevelopment } from './trainingEngine';
import { compactBoxScore } from './saveStorage';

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

export function createPlayoffRound1(teams: Team[]): PlayoffSeries[] {
  const east = getConferenceStandings(teams, 'East').slice(0, 4);
  const west = getConferenceStandings(teams, 'West').slice(0, 4);
  return [
    { id: 'po_e_sf1', round: 1, conference: 'East', bestOf: 5, topSeedId: east[0].id, bottomSeedId: east[3].id, topWins: 0, bottomWins: 0, winnerId: null, games: [] },
    { id: 'po_e_sf2', round: 1, conference: 'East', bestOf: 5, topSeedId: east[1].id, bottomSeedId: east[2].id, topWins: 0, bottomWins: 0, winnerId: null, games: [] },
    { id: 'po_w_sf1', round: 1, conference: 'West', bestOf: 5, topSeedId: west[0].id, bottomSeedId: west[3].id, topWins: 0, bottomWins: 0, winnerId: null, games: [] },
    { id: 'po_w_sf2', round: 1, conference: 'West', bestOf: 5, topSeedId: west[1].id, bottomSeedId: west[2].id, topWins: 0, bottomWins: 0, winnerId: null, games: [] },
  ];
}

export function advancePlayoffsBracket(state: LeagueState, rng: Rng) {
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
  series.games.push(compactBoxScore(box, series.round !== 3));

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
