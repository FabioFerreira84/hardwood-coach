import type { LeagueState, Player } from '../types/game';
import { MIN_ROSTER_SIZE, REGULAR_SEASON_ROUNDS } from '../i18n';
import { emptySeasonStats, getTeamRoster } from './playerUtils';
import { generateDraftClass, generatePlayer, generateSchedule } from './generator';
import { randInt, uid, type Rng } from '../utils/rng';
import { updateAiBoardProfiles } from './tradeEngine';
import { runOffseasonPlayerProgression } from './trainingEngine';

export function runDraftLottery(state: LeagueState, rng: Rng): LeagueState {
  if (state.phase !== 'LOTTERY') return state;

  const ranked = [...state.teams].sort((a, b) => {
    if (a.record.wins !== b.record.wins) return a.record.wins - b.record.wins;
    return (a.record.ptsFor - a.record.ptsAgainst) - (b.record.ptsFor - b.record.ptsAgainst);
  });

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

  const seasonPicksR1 = state.picks.filter((p) => p.season === state.season && p.round === 1);
  const seasonPicksR2 = state.picks.filter((p) => p.season === state.season && p.round === 2);

  const resolvedR1Owners = round1TeamOrder.map((origId, slotIdx) => {
    const pk = seasonPicksR1.find((p) => p.originalTeamId === origId);
    if (!pk) return origId;
    if (pk.ownerTeamId !== origId && pk.protectedTop4 && slotIdx < 4) {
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

  state.draftOrder = [
    ...resolvedR1Owners,
    ...mapOrder(round1TeamOrder, seasonPicksR2),
  ];
  state.draftPickIndex = 0;
  state.phase = 'DRAFT';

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
    pickDraftProspect(state, available[0].id, teamId);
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

export function advanceToNextSeason(state: LeagueState, rng: Rng): LeagueState {
  runOffseasonPlayerProgression(state, rng);
  state.drillsUsedThisRound = 0;

  state.players = state.players.filter((p) => p.age < 38 || p.ovr >= 78);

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

  const usedNames = new Set(state.players.map((p) => p.name));
  const faCount = state.players.filter((p) => p.teamId === null).length;
  const positions: Player['pos'][] = ['PG', 'SG', 'SF', 'PF', 'C'];
  for (let i = faCount; i < 16; i++) {
    const pos = positions[i % 5];
    const p = generatePlayer(rng, pos, randInt(rng, 64, 77), randInt(rng, 22, 31), null, 16, usedNames);
    p.contractYears = 1;
    state.players.push(p);
  }

  updateAiBoardProfiles(state);

  const arenaLvl = state.facilities?.arena ?? 1;
  state.budget = Math.round(((state.budget ?? 18) + 8 + arenaLvl * 4) * 10) / 10;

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
