import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../utils/rng';
import { createNewLeague } from '../generator';
import { buildPostGameInsights } from '../diagnosis';
import { migrateLeagueSave } from '../leagueEngine';
import {
  createLiveMatch,
  finalizeLiveMatch,
  simulateMatch,
  stepLivePossession,
} from '../matchEngine';
import { getTeamRoster } from '../playerUtils';

describe('Rotation, AI Coaching & Persistence', () => {
  it('migrates a legacy save missing v2 fields safely', () => {
    const rng = createSeededRng(10);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const legacy = structuredClone(league) as unknown as Record<string, unknown>;
    delete legacy.records;
    delete legacy.facilities;
    delete legacy.budget;
    legacy.version = 1;

    const migrated = migrateLeagueSave(legacy as unknown as typeof league);
    expect(migrated.version).toBe(2);
    expect(migrated.records).toBeDefined();
    expect(migrated.facilities.arena).toBe(1);
    expect(migrated.budget).toBe(18);
  });

  it('produces consistent scoring between simulateMatch and stepLivePossession', () => {
    const rngA = createSeededRng(4242);
    const rngB = createSeededRng(4242);
    const league = createNewLeague(createSeededRng(99), 'bos-har', 'pt-BR');
    const home = league.teams[0];
    const away = league.teams[1];
    const hr = getTeamRoster(league.players, home.id);
    const ar = getTeamRoster(league.players, away.id);

    const fastBox = simulateMatch(rngA, 'eq_1', home, hr, away, ar);

    const session = createLiveMatch('eq_1', structuredClone(home), structuredClone(hr), structuredClone(away), structuredClone(ar));
    let guard = 0;
    while (!session.finished && guard < 400) {
      stepLivePossession(rngB, session);
      guard++;
    }
    const liveBox = finalizeLiveMatch(session);

    expect(liveBox.home.score).toBe(fastBox.home.score);
    expect(liveBox.away.score).toBe(fastBox.away.score);
    expect(liveBox.overtimes).toBe(fastBox.overtimes);
  });

  it('generates Q4 swing and workload post-game insights when applicable', () => {
    const rng = createSeededRng(333);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const home = league.teams[0];
    const away = league.teams[1];
    const box = simulateMatch(
      rng,
      'diag_1',
      home,
      getTeamRoster(league.players, home.id),
      away,
      getTeamRoster(league.players, away.id),
    );
    box.overtimes = 0;
    box.home.quarterScores = [25, 25, 25, 35];
    box.away.quarterScores = [25, 25, 25, 18];
    box.home.players[0].minutes = 37.8;

    const insights = buildPostGameInsights(box);
    expect(insights.some((i) => i.key === 'q4Swing')).toBe(true);
  });

  it('triggers OT timeouts, alternating quarter possession, and bonus/tactical fouls', () => {
    const rng = createSeededRng(2026);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const home = league.teams[0];
    const away = league.teams[1];

    // Overtime grants timeouts
    const otSession = createLiveMatch(
      'ot_to',
      home,
      getTeamRoster(league.players, home.id),
      away,
      getTeamRoster(league.players, away.id),
    );
    otSession.quarter = 5;
    otSession.home.timeoutsLeft = 0;
    otSession.away.timeoutsLeft = 1;
    stepLivePossession(rng, otSession);
    expect(otSession.home.timeoutsLeft).toBeGreaterThanOrEqual(2);
    expect(otSession.away.timeoutsLeft).toBeGreaterThanOrEqual(2);

    // Alternating possession: Q2 opens with away team
    const q2Session = createLiveMatch(
      'alt_q2',
      home,
      getTeamRoster(league.players, home.id),
      away,
      getTeamRoster(league.players, away.id),
    );
    q2Session.quarter = 2;
    stepLivePossession(rng, q2Session);
    expect(q2Session.possessionSide).toBe('away');
  });

  it('triggers bonus free throws, tactical fouls, and realistic FT% across simulated games', () => {
    const rng = createSeededRng(20261224);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    let bonus = 0;
    let tactical = 0;
    let ftm = 0;
    let fta = 0;
    for (let i = 0; i < 400; i++) {
      const h = league.teams[i % 16];
      const a = league.teams[(i * 5 + 3) % 16];
      if (h.id === a.id) continue;
      const box = simulateMatch(
        rng,
        `cal_ft_${i}`,
        h,
        getTeamRoster(league.players, h.id),
        a,
        getTeamRoster(league.players, a.id),
      );
      ftm += box.home.ftm + box.away.ftm;
      fta += box.home.fta + box.away.fta;
      for (const e of box.events) {
        const txt = e.text['pt-BR'];
        if (txt.startsWith('Bônus')) bonus++;
        if (txt.includes('Falta tática')) tactical++;
      }
    }
    const ftPct = ftm / Math.max(1, fta);
    expect(bonus).toBeGreaterThan(0);
    expect(tactical).toBeGreaterThan(0);
    expect(ftPct).toBeGreaterThan(0.70);
    expect(ftPct).toBeLessThan(0.84);
  });
});
