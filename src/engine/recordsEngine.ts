import type {
  AllLeagueEntry,
  BoxScore,
  LeagueRecordEntry,
  LeagueRecords,
  LeagueState,
  Player,
  Position,
} from '../types/game';

export function emptyLeagueRecords(): LeagueRecords {
  return {
    singleGamePts: null,
    singleGameReb: null,
    singleGameAst: null,
    careerPts: null,
    careerReb: null,
    careerAst: null,
    careerTripleDoubles: null,
  };
}

function maybeBeatRecord(
  current: LeagueRecordEntry | null,
  candidate: LeagueRecordEntry,
): LeagueRecordEntry {
  if (!current || candidate.value > current.value) return candidate;
  return current;
}

export function updateSingleGameRecords(state: LeagueState, box: BoxScore) {
  if (!state.records) state.records = emptyLeagueRecords();
  for (const teamBox of [box.home, box.away]) {
    for (const pl of teamBox.players) {
      state.records.singleGamePts = maybeBeatRecord(state.records.singleGamePts, {
        playerId: pl.playerId,
        name: pl.name,
        teamAbbr: teamBox.abbr,
        season: state.season,
        value: pl.pts,
      });
      state.records.singleGameReb = maybeBeatRecord(state.records.singleGameReb, {
        playerId: pl.playerId,
        name: pl.name,
        teamAbbr: teamBox.abbr,
        season: state.season,
        value: pl.reb,
      });
      state.records.singleGameAst = maybeBeatRecord(state.records.singleGameAst, {
        playerId: pl.playerId,
        name: pl.name,
        teamAbbr: teamBox.abbr,
        season: state.season,
        value: pl.ast,
      });
    }
  }
}

export function updateCareerRecords(state: LeagueState) {
  if (!state.records) state.records = emptyLeagueRecords();
  for (const p of state.players) {
    const abbr = state.teams.find((t) => t.id === p.teamId)?.abbr ?? 'FA';
    state.records.careerPts = maybeBeatRecord(state.records.careerPts, {
      playerId: p.id, name: p.name, teamAbbr: abbr, season: state.season, value: p.careerStats.pts,
    });
    state.records.careerReb = maybeBeatRecord(state.records.careerReb, {
      playerId: p.id, name: p.name, teamAbbr: abbr, season: state.season, value: p.careerStats.reb,
    });
    state.records.careerAst = maybeBeatRecord(state.records.careerAst, {
      playerId: p.id, name: p.name, teamAbbr: abbr, season: state.season, value: p.careerStats.ast,
    });
    state.records.careerTripleDoubles = maybeBeatRecord(state.records.careerTripleDoubles, {
      playerId: p.id, name: p.name, teamAbbr: abbr, season: state.season, value: p.careerStats.tripleDoubles,
    });
  }
}

export function pickAllLeagueTeams(
  state: LeagueState,
  pool: Player[],
): { first: AllLeagueEntry[]; second: AllLeagueEntry[] } {
  const positions: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
  const score = (p: Player) => {
    const g = Math.max(1, p.seasonStats.games);
    const tm = state.teams.find((t) => t.id === p.teamId);
    const winBonus = tm ? tm.record.wins * 0.25 : 0;
    return (
      (p.seasonStats.pts +
        p.seasonStats.reb * 1.1 +
        p.seasonStats.ast * 1.3 +
        (p.seasonStats.stl + p.seasonStats.blk) * 1.4 -
        p.seasonStats.tov) /
        g +
      winBonus
    );
  };
  const toEntry = (p: Player): AllLeagueEntry => {
    const g = Math.max(1, p.seasonStats.games);
    return {
      playerId: p.id,
      name: p.name,
      teamId: p.teamId ?? '',
      teamAbbr: state.teams.find((t) => t.id === p.teamId)?.abbr ?? 'FA',
      pos: p.pos,
      ppg: Math.round((p.seasonStats.pts / g) * 10) / 10,
      rpg: Math.round((p.seasonStats.reb / g) * 10) / 10,
      apg: Math.round((p.seasonStats.ast / g) * 10) / 10,
    };
  };

  const first: AllLeagueEntry[] = [];
  const second: AllLeagueEntry[] = [];
  const used = new Set<string>();

  for (const pos of positions) {
    const candidates = pool
      .filter((p) => !used.has(p.id) && p.pos === pos)
      .sort((a, b) => score(b) - score(a));
    if (candidates[0]) {
      used.add(candidates[0].id);
      first.push(toEntry(candidates[0]));
    }
    if (candidates[1]) {
      used.add(candidates[1].id);
      second.push(toEntry(candidates[1]));
    }
  }
  return { first, second };
}
