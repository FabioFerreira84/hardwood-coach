import type {
  AllTimeRecords,
  CountRecord,
  GmContract,
  Player,
  SeasonAward,
  SeasonStatRecord,
  Team,
} from '../types/game';

export function createEmptyAllTimeRecords(): AllTimeRecords {
  return {
    bestSeasonPpg: null,
    bestSeasonRpg: null,
    bestSeasonApg: null,
    mostChampionshipsTeam: null,
    mostMvpsPlayer: null,
    mostFmvpsPlayer: null,
    championshipsByTeam: {},
    mvpsByPlayer: {},
    fmvpsByPlayer: {},
  };
}

function maybeBeatSeasonStat(
  current: SeasonStatRecord | null,
  candidate: SeasonStatRecord,
): SeasonStatRecord {
  if (!current || candidate.value > current.value) return candidate;
  return current;
}

function pickCountLeader(
  currentLeader: CountRecord | null,
  counts: Record<string, { name: string; count: number }>,
): CountRecord | null {
  let leader = currentLeader;
  for (const [id, entry] of Object.entries(counts)) {
    if (!leader || entry.count > leader.count) {
      leader = { id, name: entry.name, count: entry.count };
    }
  }
  return leader;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function updateAllTimeRecords(
  current: AllTimeRecords | undefined,
  award: SeasonAward,
  players: Player[],
  teams: Team[],
): AllTimeRecords {
  const base = current ?? createEmptyAllTimeRecords();
  const next: AllTimeRecords = {
    bestSeasonPpg: base.bestSeasonPpg,
    bestSeasonRpg: base.bestSeasonRpg,
    bestSeasonApg: base.bestSeasonApg,
    mostChampionshipsTeam: base.mostChampionshipsTeam,
    mostMvpsPlayer: base.mostMvpsPlayer,
    mostFmvpsPlayer: base.mostFmvpsPlayer,
    championshipsByTeam: { ...base.championshipsByTeam },
    mvpsByPlayer: { ...base.mvpsByPlayer },
    fmvpsByPlayer: { ...base.fmvpsByPlayer },
  };

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const qualified = players.filter((p) => p.seasonStats.games >= 15);
  const pool = qualified.length > 0 ? qualified : players.filter((p) => p.seasonStats.games > 0);

  for (const p of pool) {
    const g = p.seasonStats.games;
    const teamAbbr = teamMap.get(p.teamId ?? '')?.abbr ?? 'FA';
    next.bestSeasonPpg = maybeBeatSeasonStat(next.bestSeasonPpg, {
      playerId: p.id,
      name: p.name,
      teamAbbr,
      season: award.season,
      value: round1(p.seasonStats.pts / g),
    });
    next.bestSeasonRpg = maybeBeatSeasonStat(next.bestSeasonRpg, {
      playerId: p.id,
      name: p.name,
      teamAbbr,
      season: award.season,
      value: round1(p.seasonStats.reb / g),
    });
    next.bestSeasonApg = maybeBeatSeasonStat(next.bestSeasonApg, {
      playerId: p.id,
      name: p.name,
      teamAbbr,
      season: award.season,
      value: round1(p.seasonStats.ast / g),
    });
  }

  if (award.championTeamId) {
    const champTeam = teamMap.get(award.championTeamId);
    const prev = next.championshipsByTeam[award.championTeamId];
    const teamName = champTeam ? `${champTeam.city} ${champTeam.name}` : (prev?.name ?? award.championTeamId);
    const incremented = (prev?.count ?? 0) + 1;
    next.championshipsByTeam[award.championTeamId] = {
      name: teamName,
      count: champTeam ? Math.max(incremented, champTeam.championships) : incremented,
    };
  }

  if (award.mvpPlayerId) {
    const prev = next.mvpsByPlayer[award.mvpPlayerId];
    next.mvpsByPlayer[award.mvpPlayerId] = {
      name: award.mvpName && award.mvpName !== '-' ? award.mvpName : (prev?.name ?? award.mvpPlayerId),
      count: (prev?.count ?? 0) + 1,
    };
  }

  if (award.finalsMvpPlayerId) {
    const prev = next.fmvpsByPlayer[award.finalsMvpPlayerId];
    next.fmvpsByPlayer[award.finalsMvpPlayerId] = {
      name:
        award.finalsMvpName && award.finalsMvpName !== '-'
          ? award.finalsMvpName
          : (prev?.name ?? award.finalsMvpPlayerId),
      count: (prev?.count ?? 0) + 1,
    };
  }

  next.mostChampionshipsTeam = pickCountLeader(next.mostChampionshipsTeam, next.championshipsByTeam);
  next.mostMvpsPlayer = pickCountLeader(next.mostMvpsPlayer, next.mvpsByPlayer);
  next.mostFmvpsPlayer = pickCountLeader(next.mostFmvpsPlayer, next.fmvpsByPlayer);

  return next;
}

export function startGmContract(
  startSeason: number,
  target: 'finals' | 'champion',
  durationYears = 5,
): GmContract {
  return {
    startSeason,
    durationYears,
    target,
    status: 'active',
  };
}

export function evaluateGmContract(
  contract: GmContract | undefined,
  result: {
    season: number;
    championTeamId: string;
    runnerUpTeamId: string;
    userTeamId: string;
  },
): GmContract | undefined {
  if (!contract || contract.status !== 'active') return contract;

  const reachedTarget =
    contract.target === 'champion'
      ? result.championTeamId === result.userTeamId
      : result.championTeamId === result.userTeamId || result.runnerUpTeamId === result.userTeamId;

  if (reachedTarget) {
    return { ...contract, status: 'won' };
  }

  const endSeason = contract.startSeason + contract.durationYears - 1;
  if (result.season >= endSeason) {
    return { ...contract, status: 'failed' };
  }

  return contract;
}
