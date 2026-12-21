import type { Team } from '../types/game';

export const TEAM_TEMPLATES: Omit<Team, 'record' | 'championships'>[] = [
  // East Conference (8)
  { id: 'bos-har', city: 'Boston', name: 'Harbor', abbr: 'BHR', conference: 'East', color: '#15803d', accent: '#f59e0b', boardProfile: 'Contender', tactics: { pace: 'Balanced', defense: 'Switch', offense: 'Perimeter' } },
  { id: 'nyc-met', city: 'New York', name: 'Metro', abbr: 'NYM', conference: 'East', color: '#1d4ed8', accent: '#f97316', boardProfile: 'Contender', tactics: { pace: 'Slow', defense: 'ManToMan', offense: 'Iso' } },
  { id: 'mia-sol', city: 'Miami', name: 'Solar', abbr: 'MSL', conference: 'East', color: '#be123c', accent: '#fbbf24', boardProfile: 'Balanced', tactics: { pace: 'Balanced', defense: 'Zone', offense: 'Balanced' } },
  { id: 'chi-win', city: 'Chicago', name: 'Iron', abbr: 'CHI', conference: 'East', color: '#b91c1c', accent: '#e5e7eb', boardProfile: 'Balanced', tactics: { pace: 'Fast', defense: 'ManToMan', offense: 'Paint' } },
  { id: 'phi-lib', city: 'Philadelphia', name: 'Foundry', abbr: 'PHF', conference: 'East', color: '#1e40af', accent: '#ef4444', boardProfile: 'Contender', tactics: { pace: 'Slow', defense: 'Drop', offense: 'Paint' } },
  { id: 'tor-nor', city: 'Toronto', name: 'North', abbr: 'TOR', conference: 'East', color: '#7f1d1d', accent: '#d97706', boardProfile: 'Rebuilder', tactics: { pace: 'Fast', defense: 'Switch', offense: 'Balanced' } },
  { id: 'atl-pea', city: 'Atlanta', name: 'Peaks', abbr: 'ATL', conference: 'East', color: '#dc2626', accent: '#facc15', boardProfile: 'Balanced', tactics: { pace: 'Fast', defense: 'ManToMan', offense: 'Perimeter' } },
  { id: 'det-axl', city: 'Detroit', name: 'Axles', abbr: 'DET', conference: 'East', color: '#0f766e', accent: '#f97316', boardProfile: 'Rebuilder', tactics: { pace: 'Slow', defense: 'Drop', offense: 'Paint' } },

  // West Conference (8)
  { id: 'la-gol', city: 'Los Angeles', name: 'Gold', abbr: 'LAG', conference: 'West', color: '#6d28d9', accent: '#fbbf24', boardProfile: 'Contender', tactics: { pace: 'Balanced', defense: 'Drop', offense: 'Paint' } },
  { id: 'sf-bay', city: 'San Francisco', name: 'Surge', abbr: 'SFS', conference: 'West', color: '#0369a1', accent: '#facc15', boardProfile: 'Contender', tactics: { pace: 'Fast', defense: 'Switch', offense: 'Perimeter' } },
  { id: 'den-sum', city: 'Denver', name: 'Summit', abbr: 'DEN', conference: 'West', color: '#1e3a8a', accent: '#f59e0b', boardProfile: 'Contender', tactics: { pace: 'Balanced', defense: 'Drop', offense: 'Balanced' } },
  { id: 'dal-lon', city: 'Dallas', name: 'Outlaws', abbr: 'DAL', conference: 'West', color: '#1e40af', accent: '#94a3b8', boardProfile: 'Balanced', tactics: { pace: 'Slow', defense: 'Zone', offense: 'Iso' } },
  { id: 'phx-dun', city: 'Phoenix', name: 'Dunes', abbr: 'PHX', conference: 'West', color: '#c2410c', accent: '#fbbf24', boardProfile: 'Balanced', tactics: { pace: 'Fast', defense: 'ManToMan', offense: 'Perimeter' } },
  { id: 'sea-emi', city: 'Seattle', name: 'Emerald', abbr: 'SEA', conference: 'West', color: '#047857', accent: '#fde047', boardProfile: 'Rebuilder', tactics: { pace: 'Fast', defense: 'Switch', offense: 'Balanced' } },
  { id: 'hou-orb', city: 'Houston', name: 'Orbit', abbr: 'HOU', conference: 'West', color: '#991b1b', accent: '#f59e0b', boardProfile: 'Rebuilder', tactics: { pace: 'Fast', defense: 'Switch', offense: 'Paint' } },
  { id: 'min-fro', city: 'Minneapolis', name: 'Frost', abbr: 'MIN', conference: 'West', color: '#0e7490', accent: '#a3e635', boardProfile: 'Balanced', tactics: { pace: 'Slow', defense: 'Drop', offense: 'Paint' } },
];

export function createInitialTeams(): Team[] {
  return TEAM_TEMPLATES.map((tpl) => ({
    ...tpl,
    tactics: { ...tpl.tactics },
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
}
