import type { LeagueState, TradePackage } from '../types/game';
import { calcPlayerTradeValue, getTeamRoster } from './playerUtils';
import { evaluateTrade } from './leagueEngine';

export interface TradeFinderOffer {
  id: string;
  partnerTeamId: string;
  package: TradePackage;
  summary: string;
}

export function findTradeOffers(state: LeagueState, userPlayerId: string): TradeFinderOffer[] {
  const userPlayer = state.players.find((p) => p.id === userPlayerId && p.teamId === state.userTeamId);
  if (!userPlayer) return [];
  if (userPlayer.noTradeClause) return [];
  if (state.phase === 'REGULAR' && (userPlayer.tradeCooldownUntilRound ?? 0) > state.round) return [];

  const targetVal = calcPlayerTradeValue(userPlayer);
  const offers: TradeFinderOffer[] = [];

  for (const partner of state.teams) {
    if (partner.id === state.userTeamId) continue;
    if (offers.length >= 3) break;

    const partnerRoster = getTeamRoster(state.players, partner.id).filter(
      (p) =>
        !p.noTradeClause &&
        (state.phase !== 'REGULAR' || (p.tradeCooldownUntilRound ?? 0) <= state.round),
    );
    if (partnerRoster.length === 0) continue;

    // Pick closest salary & value match
    const candidate = [...partnerRoster]
      .sort((a, b) => {
        const diffA = Math.abs(calcPlayerTradeValue(a) - targetVal * 0.92) + Math.abs(a.salary - userPlayer.salary) * 20;
        const diffB = Math.abs(calcPlayerTradeValue(b) - targetVal * 0.92) + Math.abs(b.salary - userPlayer.salary) * 20;
        return diffA - diffB;
      })[0];

    if (!candidate) continue;

    // Try straight player swap first
    const straightPkg: TradePackage = {
      fromTeamId: state.userTeamId,
      toTeamId: partner.id,
      fromPlayerIds: [userPlayer.id],
      toPlayerIds: [candidate.id],
      fromPickIds: [],
      toPickIds: [],
    };
    if (evaluateTrade(state, straightPkg).accepted) {
      offers.push({
        id: `offer_${partner.id}_${candidate.id}`,
        partnerTeamId: partner.id,
        package: straightPkg,
        summary: `${partner.abbr}: ${candidate.pos} ${candidate.name} (OVR ${candidate.ovr}, POT ${candidate.potential})`,
      });
      continue;
    }

    // Try adding partner's future 2nd-round pick as sweetener
    const sweetener = state.picks.find(
      (pk) => pk.ownerTeamId === partner.id && pk.round === 2 && pk.season >= state.season,
    );
    if (sweetener) {
      const sweetPkg: TradePackage = {
        ...straightPkg,
        toPickIds: [sweetener.id],
      };
      if (evaluateTrade(state, sweetPkg).accepted) {
        offers.push({
          id: `offer_${partner.id}_${candidate.id}_pk`,
          partnerTeamId: partner.id,
          package: sweetPkg,
          summary: `${partner.abbr}: ${candidate.pos} ${candidate.name} (OVR ${candidate.ovr}) + S${sweetener.season} R2`,
        });
      }
    }
  }

  return offers;
}
