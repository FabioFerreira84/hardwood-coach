import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../utils/rng';
import { createNewLeague } from '../generator';
import {
  createEmptyAllTimeRecords,
  evaluateGmContract,
  startGmContract,
  updateAllTimeRecords,
} from '../records';
import { migrateLeagueSave } from '../leagueEngine';
import type { SeasonAward } from '../../types/game';

function makeAward(overrides: Partial<SeasonAward>): SeasonAward {
  return {
    season: 1,
    championTeamId: 't1',
    runnerUpTeamId: 't2',
    mvpPlayerId: 'p1',
    mvpName: 'Alpha Star',
    mvpTeamId: 't1',
    finalsMvpPlayerId: 'p1',
    finalsMvpName: 'Alpha Star',
    finalsMvpTeamId: 't1',
    scoringLeaderId: 'p1',
    scoringLeaderName: 'Alpha Star',
    scoringLeaderPpg: 30.0,
    ...overrides,
  };
}

describe('All-Time Records & GM Rebuild Contract', () => {
  it('tracks and updates PPG/RPG/APG, championships, MVPs and FMVPs without regressing higher marks', () => {
    const rng = createSeededRng(777);
    const league = createNewLeague(rng, leagueTeamId(rng), 'en');
    const [teamA, teamB] = league.teams;
    const p1 = league.players.find((p) => p.teamId === teamA.id)!;
    const p2 = league.players.find((p) => p.teamId === teamB.id)!;

    // Season 1: p1 dominates scoring (32.0 PPG) & wins MVP/FMVP/title
    p1.seasonStats = { ...p1.seasonStats, games: 20, pts: 640, reb: 140, ast: 180 };
    p2.seasonStats = { ...p2.seasonStats, games: 20, pts: 400, reb: 260, ast: 100 };
    teamA.championships = 1;

    let recs = updateAllTimeRecords(
      createEmptyAllTimeRecords(),
      makeAward({
        season: 1,
        championTeamId: teamA.id,
        runnerUpTeamId: teamB.id,
        mvpPlayerId: p1.id,
        mvpName: p1.name,
        mvpTeamId: teamA.id,
        finalsMvpPlayerId: p1.id,
        finalsMvpName: p1.name,
        finalsMvpTeamId: teamA.id,
      }),
      league.players,
      league.teams,
    );

    expect(recs.bestSeasonPpg?.value).toBe(32);
    expect(recs.bestSeasonPpg?.playerId).toBe(p1.id);
    expect(recs.bestSeasonRpg?.value).toBe(13);
    expect(recs.bestSeasonRpg?.playerId).toBe(p2.id);
    expect(recs.bestSeasonApg?.value).toBe(9);
    expect(recs.mostChampionshipsTeam?.id).toBe(teamA.id);
    expect(recs.mostChampionshipsTeam?.count).toBe(1);
    expect(recs.mostMvpsPlayer?.id).toBe(p1.id);
    expect(recs.mostMvpsPlayer?.count).toBe(1);
    expect(recs.mostFmvpsPlayer?.id).toBe(p1.id);
    expect(recs.mostFmvpsPlayer?.count).toBe(1);

    // Season 2: lower scoring (25.0 PPG) must NOT regress prior 32.0 PPG record,
    // while p1's 2nd MVP and teamA's 2nd title increment cleanly.
    p1.seasonStats = { ...p1.seasonStats, games: 20, pts: 500, reb: 120, ast: 220 };
    p2.seasonStats = { ...p2.seasonStats, games: 20, pts: 380, reb: 200, ast: 80 };
    teamA.championships = 2;

    recs = updateAllTimeRecords(
      recs,
      makeAward({
        season: 2,
        championTeamId: teamA.id,
        runnerUpTeamId: teamB.id,
        mvpPlayerId: p1.id,
        mvpName: p1.name,
        mvpTeamId: teamA.id,
        finalsMvpPlayerId: p2.id,
        finalsMvpName: p2.name,
        finalsMvpTeamId: teamA.id,
      }),
      league.players,
      league.teams,
    );

    expect(recs.bestSeasonPpg?.value).toBe(32);
    expect(recs.bestSeasonPpg?.season).toBe(1);
    expect(recs.bestSeasonRpg?.value).toBe(13);
    expect(recs.bestSeasonApg?.value).toBe(11);
    expect(recs.bestSeasonApg?.season).toBe(2);
    expect(recs.mostChampionshipsTeam?.count).toBe(2);
    expect(recs.mostMvpsPlayer?.count).toBe(2);
    // Tie at 1 FMVP keeps existing leader without regressing
    expect(recs.mostFmvpsPlayer?.count).toBe(1);
    expect(recs.mostFmvpsPlayer?.id).toBe(p1.id);
  });

  it('evaluates GM rebuild contract as won within 5 years and failed after expiring', () => {
    const champContract = startGmContract(1, 'champion', 5);
    expect(champContract.status).toBe('active');

    // Still active in season 3 when user loses Finals
    const s3 = evaluateGmContract(champContract, {
      season: 3,
      championTeamId: 'other',
      runnerUpTeamId: 'user',
      userTeamId: 'user',
    });
    expect(s3?.status).toBe('active');

    // Won in season 4 when user wins Championship
    const s4Win = evaluateGmContract(s3, {
      season: 4,
      championTeamId: 'user',
      runnerUpTeamId: 'other',
      userTeamId: 'user',
    });
    expect(s4Win?.status).toBe('won');

    // Failed at end of season 5 if target never reached
    const s5Fail = evaluateGmContract(champContract, {
      season: 5,
      championTeamId: 'other',
      runnerUpTeamId: 'other2',
      userTeamId: 'user',
    });
    expect(s5Fail?.status).toBe('failed');

    // Finals target wins on runner-up finish within window
    const finalsContract = startGmContract(2, 'finals', 5);
    const finalsWin = evaluateGmContract(finalsContract, {
      season: 6,
      championTeamId: 'other',
      runnerUpTeamId: 'user',
      userTeamId: 'user',
    });
    expect(finalsWin?.status).toBe('won');
  });

  it('backfills allTimeRecords safely in migrateLeagueSave', () => {
    const rng = createSeededRng(101);
    const league = createNewLeague(rng, 'bos-har', 'en');
    delete league.allTimeRecords;
    const migrated = migrateLeagueSave(league);
    expect(migrated.allTimeRecords).toBeDefined();
    expect(migrated.allTimeRecords?.bestSeasonPpg).toBeNull();
    expect(migrated.allTimeRecords?.championshipsByTeam).toEqual({});
  });
});

function leagueTeamId(_rng: () => number): string {
  return 'bos-har';
}
