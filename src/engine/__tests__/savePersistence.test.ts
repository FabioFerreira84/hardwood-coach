import { describe, expect, it } from 'vitest';
import { createNewLeague } from '../generator';
import {
  migrateLeagueSave,
  simulateCurrentRound,
  simulateEntirePlayoffSeries,
  simulateMultipleRounds,
} from '../leagueEngine';
import { createLiveMatch, finalizeLiveMatch, stepLiveQuarter } from '../matchEngine';
import { getTeamRoster } from '../playerUtils';

function seededRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('Hardwood Coach — Save Compaction & Live Progression', () => {
  it('keeps full-season + playoffs serialized save well below 1 MB (preventing 5 MB localStorage quota freeze)', () => {
    const rng = seededRng(2027);
    const league = createNewLeague(rng, 'ny_emp', 'pt-BR');
    league.userTeamId = league.teams[0].id;

    simulateMultipleRounds(league, rng, 30);
    expect(league.phase).toBe('PLAYOFFS');

    let guard = 0;
    while (league.phase === 'PLAYOFFS' && guard < 20) {
      const open = league.playoffs.find((s) => !s.winnerId);
      if (!open) break;
      simulateEntirePlayoffSeries(league, rng, open.id);
      guard++;
    }
    expect(league.phase).toBe('LOTTERY');

    const serializedBytes = JSON.stringify(league).length;
    expect(serializedBytes).toBeLessThan(700 * 1024);
    expect(league.lastBoxScore).not.toBeNull();
    expect(league.lastBoxScore!.events.length).toBeGreaterThan(0);
  });

  it('migrates bloated legacy saves by stripping archived play-by-play events while keeping lastBoxScore', () => {
    const rng = seededRng(99);
    const league = createNewLeague(rng, 'ny_emp', 'pt-BR');
    league.userTeamId = league.teams[0].id;
    simulateMultipleRounds(league, rng, 5);

    // Simulate legacy bloated schedule results with hundreds of events
    for (const g of league.schedule) {
      if (g.result) {
        g.result.events = Array.from({ length: 120 }, (_, idx) => ({
          id: `ev_${idx}`,
          quarter: 1,
          clockSec: 600,
          type: '2PT_MAKE' as const,
          teamId: g.homeTeamId,
          homeScore: idx,
          awayScore: idx,
          text: { 'pt-BR': 'Bola na cesta de média distância!', en: 'Mid-range jumper is good!' },
        }));
      }
    }
    const beforeSize = JSON.stringify(league).length;
    expect(beforeSize).toBeGreaterThan(500 * 1024);

    const migrated = migrateLeagueSave(league);
    const afterSize = JSON.stringify(migrated).length;
    expect(afterSize).toBeLessThan(350 * 1024);
    expect(migrated.schedule.filter((g) => g.played).every((g) => g.result?.events.length === 0)).toBe(true);
    expect(migrated.lastBoxScore?.events.length).toBeGreaterThan(0);
  });

  it('advances round cleanly when finishing a live match with userLiveBox', () => {
    const rng = seededRng(777);
    const league = createNewLeague(rng, 'ny_emp', 'pt-BR');
    const userId = league.teams[0].id;
    league.userTeamId = userId;
    const game = league.schedule.find(
      (g) => g.round === 1 && (g.homeTeamId === userId || g.awayTeamId === userId),
    )!;
    const home = league.teams.find((t) => t.id === game.homeTeamId)!;
    const away = league.teams.find((t) => t.id === game.awayTeamId)!;
    const session = createLiveMatch(
      game.id,
      home,
      getTeamRoster(league.players, home.id),
      away,
      getTeamRoster(league.players, away.id),
      1,
    );
    let guard = 0;
    while (!session.finished && guard < 10) {
      stepLiveQuarter(rng, session);
      guard++;
    }
    const box = finalizeLiveMatch(session);
    simulateCurrentRound(league, rng, box);

    expect(league.round).toBe(2);
    expect(league.schedule.find((g) => g.id === game.id)?.played).toBe(true);
    expect(league.lastBoxScore?.gameId).toBe(game.id);
  });
});
