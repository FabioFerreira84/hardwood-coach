import type {
  LeagueState,
  Player,
  RosterDataPack,
  Team,
} from '../types/game';
import { clamp, uid, type Rng } from '../utils/rng';
import {
  calcFairSalary,
  calcOvr,
  defaultTrainingFocusForPos,
  emptySeasonStats,
  getSecondaryPos,
} from './playerUtils';
import { generateInitialPicks, generateDraftClass, generateSchedule } from './generator';
import { emptyLeagueRecords } from './leagueEngine';
import { sanitizeMediaUrl } from '../utils/safeMediaUrl';

export function exportRosterDataPack(state: LeagueState, packName?: string): RosterDataPack {
  return {
    format: 'hardwood-coach-datapack-v1',
    name: packName ?? `Hardwood Coach S${state.season} Pack`,
    teams: state.teams.map((tm) => ({
      id: tm.id,
      city: tm.city,
      name: tm.name,
      abbr: tm.abbr,
      conference: tm.conference,
      color: tm.color,
      accent: tm.accent,
      boardProfile: tm.boardProfile,
      ...(tm.logoUrl ? { logoUrl: tm.logoUrl } : {}),
    })),
    players: state.players.map((p) => ({
      name: p.name,
      age: p.age,
      pos: p.pos,
      teamId: p.teamId,
      attrs: { ...p.attrs },
      potential: p.potential,
      trait: p.trait,
      tendency: p.tendency,
      salary: p.salary,
      contractYears: p.contractYears,
      ...(p.avatarUrl ? { avatarUrl: p.avatarUrl } : {}),
    })),
  };
}

export function validateRosterDataPack(input: unknown): { ok: true; pack: RosterDataPack } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Data Pack inválido: objeto JSON esperado.' };
  }
  const obj = input as Partial<RosterDataPack>;
  if (obj.format !== 'hardwood-coach-datapack-v1') {
    return { ok: false, error: 'Formato não suportado (esperado: hardwood-coach-datapack-v1).' };
  }
  if (!Array.isArray(obj.teams) || obj.teams.length !== 16) {
    return { ok: false, error: 'O Data Pack precisa ter exatamente 16 times (8 Leste / 8 Oeste).' };
  }
  const east = obj.teams.filter((tm) => tm.conference === 'East').length;
  const west = obj.teams.filter((tm) => tm.conference === 'West').length;
  if (east !== 8 || west !== 8) {
    return { ok: false, error: 'Distribuição inválida: necessário 8 times no Leste e 8 no Oeste.' };
  }
  if (!Array.isArray(obj.players) || obj.players.length < 16 * 8) {
    return { ok: false, error: 'O Data Pack precisa de pelo menos 128 jogadores (8 por time).' };
  }
  return { ok: true, pack: obj as RosterDataPack };
}

export function createLeagueFromDataPack(
  rng: Rng,
  pack: RosterDataPack,
  userTeamId: string,
  language: LeagueState['language'],
): LeagueState {
  const validTeamIds = new Set(pack.teams.map((tm) => tm.id));
  const resolvedUserTeamId = validTeamIds.has(userTeamId) ? userTeamId : pack.teams[0].id;

  const teams: Team[] = pack.teams.map((tm) => ({
    ...tm,
    logoUrl: sanitizeMediaUrl(tm.logoUrl),
    tactics: { pace: 'Balanced', defense: 'ManToMan', offense: 'Balanced' },
    record: {
      wins: 0,
      losses: 0,
      ptsFor: 0,
      ptsAgainst: 0,
      streak: 0,
      homeWins: 0,
      homeLosses: 0,
      awayWins: 0,
      awayLosses: 0,
    },
    championships: 0,
  }));

  const players: Player[] = pack.players.map((rp) => {
    const attrs = {
      ins: clamp(Math.round(rp.attrs?.ins ?? 70), 35, 99),
      tpt: clamp(Math.round(rp.attrs?.tpt ?? 70), 35, 99),
      ply: clamp(Math.round(rp.attrs?.ply ?? 70), 35, 99),
      def: clamp(Math.round(rp.attrs?.def ?? 70), 35, 99),
      reb: clamp(Math.round(rp.attrs?.reb ?? 70), 35, 99),
      phy: clamp(Math.round(rp.attrs?.phy ?? 70), 35, 99),
    };
    const ovr = calcOvr(attrs, rp.pos);
    const age = clamp(Math.round(rp.age ?? 25), 18, 42);
    const teamId = rp.teamId && validTeamIds.has(rp.teamId) ? rp.teamId : null;

    return {
      id: uid('p', rng),
      name: rp.name,
      age,
      pos: rp.pos,
      secondaryPos: getSecondaryPos(rp.pos),
      teamId,
      ovr,
      potential: clamp(Math.round(rp.potential ?? ovr + 4), ovr, 99),
      attrs,
      trait: rp.trait ?? null,
      tendency: rp.tendency ?? 'Balanced',
      salary: rp.salary ?? calcFairSalary(ovr, age),
      contractYears: clamp(Math.round(rp.contractYears ?? 2), 1, 4),
      fatigue: 0,
      morale: 80,
      targetMinutes: ovr >= 80 ? 32 : ovr >= 73 ? 22 : 14,
      trainingFocus: defaultTrainingFocusForPos(rp.pos),
      avatarUrl: sanitizeMediaUrl(rp.avatarUrl),
      seasonStats: emptySeasonStats(),
      careerStats: emptySeasonStats(),
    };
  });

  const usedNames = new Set(players.map((p) => p.name));
  return {
    version: 2,
    language,
    season: 1,
    phase: 'REGULAR',
    round: 1,
    userTeamId: resolvedUserTeamId,
    salaryCap: 100,
    scoutingLevel: 2,
    budget: 18,
    facilities: { trainingCenter: 1, medicalLab: 1, arena: 1 },
    teams,
    players,
    schedule: generateSchedule(rng, teams),
    picks: generateInitialPicks(teams, 1),
    playoffs: [],
    draftClass: generateDraftClass(rng, 2, usedNames),
    draftOrder: [],
    draftPickIndex: 0,
    history: [],
    records: emptyLeagueRecords(),
    lastBoxScore: null,
    news: [
      {
        id: uid('n', rng),
        season: 1,
        round: 1,
        text: {
          'pt-BR': `Data Pack "${pack.name}" carregado! Temporada 1 pronta para começar.`,
          en: `Data Pack "${pack.name}" loaded! Season 1 is ready to tip off.`,
        },
      },
    ],
  };
}
