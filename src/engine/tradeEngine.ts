import type {
  LeagueState,
  Player,
  TradeEvaluation,
  TradePackage,
} from '../types/game';
import {
  MAX_ROSTER_SIZE,
  MIN_ROSTER_SIZE,
  TRADE_COOLDOWN_ROUNDS,
  TRADE_DEADLINE_ROUND,
} from '../i18n';
import {
  calcPickTradeValue,
  calcPlayerTradeValue,
  calcTeamPayroll,
  getTeamRoster,
} from './playerUtils';
import { pick, uid, type Rng } from '../utils/rng';

export function updateAiBoardProfiles(state: LeagueState) {
  for (const team of state.teams) {
    const roster = getTeamRoster(state.players, team.id);
    if (roster.length === 0) continue;
    const top5 = roster.slice(0, 5);
    const avgTop5 = top5.reduce((s, p) => s + p.ovr, 0) / top5.length;
    const youngCore = roster.filter((p) => p.age <= 23 && p.potential >= 80).length;

    if (team.record.wins <= 11 || (avgTop5 < 76 && youngCore >= 2)) {
      team.boardProfile = 'Rebuilder';
    } else if (avgTop5 >= 81 || (team.record.wins >= 19 && avgTop5 >= 78)) {
      team.boardProfile = 'Contender';
    } else {
      team.boardProfile = 'Balanced';
    }
  }
}

export function runAiDeadlineMoves(state: LeagueState, rng: Rng) {
  if (state.phase !== 'REGULAR' || state.round > TRADE_DEADLINE_ROUND) return;
  const contenders = state.teams.filter(
    (tm) => tm.id !== state.userTeamId && tm.boardProfile === 'Contender',
  );
  const rebuilders = state.teams.filter(
    (tm) => tm.id !== state.userTeamId && tm.boardProfile === 'Rebuilder',
  );
  if (contenders.length === 0 || rebuilders.length === 0) return;

  const buyer = pick(rng, contenders);
  const seller = pick(rng, rebuilders);

  const targetVet = getTeamRoster(state.players, seller.id).find(
    (p) =>
      p.age >= 27 &&
      p.ovr >= 78 &&
      !p.noTradeClause &&
      (p.tradeCooldownUntilRound ?? 0) <= state.round,
  );
  if (!targetVet) return;

  const buyerRoster = getTeamRoster(state.players, buyer.id);
  const matchPlayer = buyerRoster.find(
    (p) =>
      p.ovr < targetVet.ovr - 2 &&
      !p.noTradeClause &&
      (p.tradeCooldownUntilRound ?? 0) <= state.round &&
      Math.abs(p.salary - targetVet.salary) <= Math.max(4, targetVet.salary * 0.3),
  );
  const buyerPick = state.picks.find(
    (pk) => pk.ownerTeamId === buyer.id && pk.round === 1 && pk.season === state.season + 1,
  );
  if (!matchPlayer) return;

  const pkg: TradePackage = {
    fromTeamId: buyer.id,
    toTeamId: seller.id,
    fromPlayerIds: [matchPlayer.id],
    toPlayerIds: [targetVet.id],
    fromPickIds: buyerPick ? [buyerPick.id] : [],
    toPickIds: [],
  };

  if (evaluateTrade(state, pkg).accepted) {
    executeTrade(state, pkg);
    state.news.unshift({
      id: uid('n', rng),
      season: state.season,
      round: state.round,
      text: {
        'pt-BR': `TROCA IA: ${buyer.abbr} adquire ${targetVet.name} (${targetVet.ovr}) do ${seller.abbr} por ${matchPlayer.name}${buyerPick ? ` + 1ª rodada S${buyerPick.season}` : ''}.`,
        en: `AI TRADE: ${buyer.abbr} acquires ${targetVet.name} (${targetVet.ovr}) from ${seller.abbr} for ${matchPlayer.name}${buyerPick ? ` + S${buyerPick.season} 1st` : ''}.`,
      },
    });
  }
}

export function evaluateTrade(state: LeagueState, pkg: TradePackage): TradeEvaluation {
  // 1. Trade Deadline check (open R1..R20 and during Free Agency)
  if (
    (state.phase === 'REGULAR' && state.round > TRADE_DEADLINE_ROUND) ||
    state.phase === 'PLAYOFFS' ||
    state.phase === 'LOTTERY' ||
    state.phase === 'DRAFT'
  ) {
    return { accepted: false, capValid: true, valueDelta: 0, reasonKey: 'rejectedDeadline' };
  }

  if (
    (pkg.fromPlayerIds.length === 0 && pkg.fromPickIds.length === 0) ||
    (pkg.toPlayerIds.length === 0 && pkg.toPickIds.length === 0)
  ) {
    return { accepted: false, capValid: true, valueDelta: 0, reasonKey: 'rejectedEmpty' };
  }

  const fromTeam = state.teams.find((t) => t.id === pkg.fromTeamId);
  const toTeam = state.teams.find((t) => t.id === pkg.toTeamId);
  if (!fromTeam || !toTeam || pkg.fromTeamId === pkg.toTeamId) {
    return { accepted: false, capValid: false, valueDelta: 0, reasonKey: 'rejectedEmpty' };
  }

  // Reject duplicate player/pick IDs
  const hasDuplicates =
    new Set(pkg.fromPlayerIds).size !== pkg.fromPlayerIds.length ||
    new Set(pkg.toPlayerIds).size !== pkg.toPlayerIds.length ||
    new Set(pkg.fromPickIds).size !== pkg.fromPickIds.length ||
    new Set(pkg.toPickIds).size !== pkg.toPickIds.length;
  if (hasDuplicates) {
    return { accepted: false, capValid: false, valueDelta: 0, reasonKey: 'rejectedEmpty' };
  }

  const rawFromPlayers = pkg.fromPlayerIds.map((id) => state.players.find((p) => p.id === id && p.teamId === pkg.fromTeamId));
  const rawToPlayers = pkg.toPlayerIds.map((id) => state.players.find((p) => p.id === id && p.teamId === pkg.toTeamId));
  const rawFromPicks = pkg.fromPickIds.map((id) => state.picks.find((pk) => pk.id === id && pk.ownerTeamId === pkg.fromTeamId));
  const rawToPicks = pkg.toPickIds.map((id) => state.picks.find((pk) => pk.id === id && pk.ownerTeamId === pkg.toTeamId));
  if (
    rawFromPlayers.some((p) => !p) ||
    rawToPlayers.some((p) => !p) ||
    rawFromPicks.some((pk) => !pk) ||
    rawToPicks.some((pk) => !pk)
  ) {
    return { accepted: false, capValid: false, valueDelta: 0, reasonKey: 'rejectedEmpty' };
  }

  const fromPlayers = rawFromPlayers.filter((p): p is Player => Boolean(p));
  const toPlayers = rawToPlayers.filter((p): p is Player => Boolean(p));
  const fromPicks = rawFromPicks.filter((pk): pk is NonNullable<typeof pk> => Boolean(pk));
  const toPicks = rawToPicks.filter((pk): pk is NonNullable<typeof pk> => Boolean(pk));

  // 2. No-Trade Clause check
  if ([...fromPlayers, ...toPlayers].some((p) => p.noTradeClause)) {
    return { accepted: false, capValid: true, valueDelta: 0, reasonKey: 'rejectedNTC' };
  }

  // 3. Recently-moved / signed player cooldown check
  if (
    state.phase === 'REGULAR' &&
    [...fromPlayers, ...toPlayers].some((p) => (p.tradeCooldownUntilRound ?? 0) > state.round)
  ) {
    return { accepted: false, capValid: true, valueDelta: 0, reasonKey: 'rejectedCooldown' };
  }

  // 4. Simplified Stepien Rule (cannot lack a 1st-round pick in 2 consecutive seasons)
  const violatesStepien = (teamId: string, outPickIds: string[], inPicks: typeof fromPicks) => {
    const outSet = new Set(outPickIds);
    const seasons = [state.season, state.season + 1, state.season + 2];
    const hasR1 = seasons.map((s) => {
      const kept = state.picks.some(
        (pk) => pk.ownerTeamId === teamId && !outSet.has(pk.id) && pk.round === 1 && pk.season === s,
      );
      const incoming = inPicks.some((pk) => pk.round === 1 && pk.season === s);
      return kept || incoming;
    });
    return (!hasR1[0] && !hasR1[1]) || (!hasR1[1] && !hasR1[2]);
  };
  if (
    (fromPicks.some((pk) => pk.round === 1) && violatesStepien(pkg.fromTeamId, pkg.fromPickIds, toPicks)) ||
    (toPicks.some((pk) => pk.round === 1) && violatesStepien(pkg.toTeamId, pkg.toPickIds, fromPicks))
  ) {
    return { accepted: false, capValid: true, valueDelta: 0, reasonKey: 'rejectedStepien' };
  }

  // Roster size constraints
  const fromCountAfter = getTeamRoster(state.players, pkg.fromTeamId).length - fromPlayers.length + toPlayers.length;
  const toCountAfter = getTeamRoster(state.players, pkg.toTeamId).length - toPlayers.length + fromPlayers.length;
  if (
    fromCountAfter < MIN_ROSTER_SIZE || fromCountAfter > MAX_ROSTER_SIZE ||
    toCountAfter < MIN_ROSTER_SIZE || toCountAfter > MAX_ROSTER_SIZE
  ) {
    return { accepted: false, capValid: true, valueDelta: 0, reasonKey: 'rejectedRosterSize' };
  }

  // Salary Cap matching (±25% + $2M if over cap)
  const fromOutSal = fromPlayers.reduce((s, p) => s + p.salary, 0);
  const toOutSal = toPlayers.reduce((s, p) => s + p.salary, 0);
  const fromNewPayroll = calcTeamPayroll(state.players, pkg.fromTeamId) - fromOutSal + toOutSal;
  const toNewPayroll = calcTeamPayroll(state.players, pkg.toTeamId) - toOutSal + fromOutSal;
  const capCheck = (newPayroll: number, outSal: number, inSal: number) =>
    newPayroll <= state.salaryCap || inSal <= Math.max(0.1, outSal) * 1.25 + 2.0;

  if (!capCheck(fromNewPayroll, fromOutSal, toOutSal) || !capCheck(toNewPayroll, toOutSal, fromOutSal)) {
    return { accepted: false, capValid: false, valueDelta: 0, reasonKey: 'rejectedCap' };
  }

  // Anti-exploit: stacked 2nd-round picks cannot buy an 82+ star
  if (toPlayers.some((p) => p.ovr >= 82) && fromPlayers.length === 0 && fromPicks.every((pk) => pk.round === 2)) {
    return { accepted: false, capValid: true, valueDelta: -500, reasonKey: 'rejectedAntiSpam' };
  }

  const protectSet = new Set(pkg.protectTop4PickIds ?? []);
  const valForAi = (players: Player[], picks: typeof fromPicks) => {
    const pVal = players.reduce((sum, p) => {
      let v = calcPlayerTradeValue(p);
      if (toTeam.boardProfile === 'Contender' && p.ovr >= 80) v *= 1.15;
      if (toTeam.boardProfile === 'Rebuilder' && p.age <= 23) v *= 1.22;
      if (toTeam.boardProfile === 'Rebuilder' && p.age >= 30) v *= 0.8;
      return sum + v;
    }, 0);
    const pkVal = picks.reduce((sum, pk) => {
      const orig = state.teams.find((t) => t.id === pk.originalTeamId);
      let v = calcPickTradeValue(pk.round, pk.season - state.season, orig);
      if (toTeam.boardProfile === 'Rebuilder') v *= 1.25;
      if (toTeam.boardProfile === 'Contender') v *= 0.85;
      if (pk.round === 1 && (protectSet.has(pk.id) || pk.protectedTop4)) v *= 0.85;
      return sum + v;
    }, 0);
    return pVal + pkVal;
  };

  const incomingForAi = valForAi(fromPlayers, fromPicks);
  const outgoingForAi = valForAi(toPlayers, toPicks);
  const valueDelta = Math.round(incomingForAi - outgoingForAi);
  const threshold = -Math.max(40, outgoingForAi * 0.04);

  if (valueDelta < threshold) {
    return { accepted: false, capValid: true, valueDelta, reasonKey: 'rejectedValue' };
  }
  return { accepted: true, capValid: true, valueDelta, reasonKey: 'accepted' };
}

export function executeTrade(state: LeagueState, pkg: TradePackage): TradeEvaluation {
  const evaluation = evaluateTrade(state, pkg);
  if (!evaluation.accepted) return evaluation;

  const protectSet = new Set(pkg.protectTop4PickIds ?? []);
  const cooldownUntil = state.phase === 'REGULAR' ? state.round + TRADE_COOLDOWN_ROUNDS : 0;

  for (const id of pkg.fromPlayerIds) {
    const p = state.players.find((pl) => pl.id === id);
    if (p) {
      p.teamId = pkg.toTeamId;
      p.tradeCooldownUntilRound = cooldownUntil;
    }
  }
  for (const id of pkg.toPlayerIds) {
    const p = state.players.find((pl) => pl.id === id);
    if (p) {
      p.teamId = pkg.fromTeamId;
      p.tradeCooldownUntilRound = cooldownUntil;
    }
  }
  for (const id of pkg.fromPickIds) {
    const pk = state.picks.find((x) => x.id === id);
    if (pk) {
      pk.ownerTeamId = pkg.toTeamId;
      if (pk.round === 1 && protectSet.has(pk.id)) pk.protectedTop4 = true;
    }
  }
  for (const id of pkg.toPickIds) {
    const pk = state.picks.find((x) => x.id === id);
    if (pk) pk.ownerTeamId = pkg.fromTeamId;
  }

  return evaluation;
}
