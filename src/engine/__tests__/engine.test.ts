import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../utils/rng';
import { createNewLeague } from '../generator';
import {
  callTimeout,
  createLiveMatch,
  finalizeLiveMatch,
  setLiveAutoSubs,
  setLiveTactics,
  simulateMatch,
  stepLivePossession,
  stepLiveQuarter,
  substituteLivePlayer,
} from '../matchEngine';
import {
  advanceToNextSeason,
  autoDraftRemaining,
  evaluateTrade,
  getConferenceStandings,
  runDraftLottery,
  simulateCurrentRound,
  simulateEntirePlayoffSeries,
  simulateMultipleRounds,
  upgradeFacility,
  updateAiBoardProfiles,
} from '../leagueEngine';
import { getTeamRoster } from '../playerUtils';
import {
  createLeagueFromDataPack,
  exportRosterDataPack,
  validateRosterDataPack,
} from '../dataPack';
import { analyzeTeamChemistry, evaluateCandidateFit } from '../chemistry';
import { findTradeOffers } from '../tradeFinder';
import { extendPlayerContract, toggleGLeague } from '../leagueEngine';
import { buildPostGameInsights } from '../diagnosis';

describe('Hardwood Coach — Match Engine Calibration (1,000 games)', () => {
  it('produces realistic American basketball averages across 1,000 simulated games', () => {
    const rng = createSeededRng(20261221);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');

    let totalPts = 0;
    let totalReb = 0;
    let totalAst = 0;
    let totalTov = 0;
    let totalFgm = 0;
    let totalFga = 0;
    let totalTpm = 0;
    let totalTpa = 0;
    let ties = 0;

    const games = 1000;
    for (let i = 0; i < games; i++) {
      const home = league.teams[i % league.teams.length];
      const away = league.teams[(i * 7 + 3) % league.teams.length];
      const actualAway = away.id === home.id ? league.teams[(i + 1) % league.teams.length] : away;

      const box = simulateMatch(
        rng,
        `cal_${i}`,
        home,
        getTeamRoster(league.players, home.id),
        actualAway,
        getTeamRoster(league.players, actualAway.id),
      );

      if (box.home.score === box.away.score) ties++;
      for (const side of [box.home, box.away]) {
        totalPts += side.score;
        totalReb += side.reb;
        totalAst += side.ast;
        totalTov += side.tov;
        totalFgm += side.fgm;
        totalFga += side.fga;
        totalTpm += side.tpm;
        totalTpa += side.tpa;
      }
    }

    const teamGames = games * 2;
    const ppg = totalPts / teamGames;
    const rpg = totalReb / teamGames;
    const apg = totalAst / teamGames;
    const topg = totalTov / teamGames;
    const fgPct = totalFgm / totalFga;
    const tpPct = totalTpm / totalTpa;

    expect(ties).toBe(0);
    expect(ppg).toBeGreaterThan(95);
    expect(ppg).toBeLessThan(128);
    expect(rpg).toBeGreaterThan(32);
    expect(rpg).toBeLessThan(56);
    expect(apg).toBeGreaterThan(15);
    expect(apg).toBeLessThan(34);
    expect(topg).toBeGreaterThan(8);
    expect(topg).toBeLessThan(20);
    expect(fgPct).toBeGreaterThan(0.41);
    expect(fgPct).toBeLessThan(0.54);
    expect(tpPct).toBeGreaterThan(0.30);
    expect(tpPct).toBeLessThan(0.43);
  });

  it('supports live quarter stepping, timeouts, and substitutions', () => {
    const rng = createSeededRng(42);
    const league = createNewLeague(rng, 'bos-har', 'en');
    const home = league.teams[0];
    const away = league.teams[1];
    const session = createLiveMatch(
      'live_1',
      home,
      getTeamRoster(league.players, home.id),
      away,
      getTeamRoster(league.players, away.id),
    );

    stepLiveQuarter(rng, session);
    expect(session.home.quarterScores.length).toBe(1);
    expect(session.finished).toBe(false);

    expect(callTimeout(session, 'home')).toBe(true);
    expect(session.home.timeoutsLeft).toBe(3);

    setLiveTactics(session, 'home', { defense: 'Zone', offense: 'Perimeter' });
    expect(session.home.team.tactics.defense).toBe('Zone');
    expect(session.home.team.tactics.offense).toBe('Perimeter');

    setLiveAutoSubs(session, 'home', false);
    expect(session.home.autoSubs).toBe(false);
    setLiveAutoSubs(session, 'home', true);
    expect(session.home.autoSubs).toBe(true);

    const outId = session.home.players.find((p) => p.onCourt)!.player.id;
    const inId = session.home.players.find((p) => !p.onCourt)!.player.id;
    expect(substituteLivePlayer(session, 'home', outId, inId)).toBe(true);

    let guard = 0;
    while (!session.finished && guard < 10) {
      stepLiveQuarter(rng, session);
      guard++;
    }
    const finalBox = finalizeLiveMatch(session);
    expect(finalBox.home.score).not.toBe(finalBox.away.score);
    expect(finalBox.mvpPlayerId.length).toBeGreaterThan(0);
  });

  it('starts a balanced PG/SG/SF/PF/C lineup and supports fluid possession-by-possession play', () => {
    const rng = createSeededRng(12345);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const home = league.teams[0];
    const away = league.teams[1];
    const session = createLiveMatch(
      'live_pos',
      home,
      getTeamRoster(league.players, home.id),
      away,
      getTeamRoster(league.players, away.id),
    );

    const slots = session.home.players.filter((p) => p.onCourt).map((p) => p.slotPos).sort();
    expect(slots).toEqual(['C', 'PF', 'PG', 'SF', 'SG']);

    const initialClock = session.clockSec;
    const endedFirst = stepLivePossession(rng, session);
    expect(endedFirst).toBe(false);
    expect(session.clockSec).toBeLessThanOrEqual(initialClock);
    expect(session.quarterPossIndex).toBe(1);

    let steps = 1;
    let ended = false;
    while (!ended && steps < 100) {
      ended = stepLivePossession(rng, session);
      steps++;
    }
    expect(ended).toBe(true);
    expect(session.home.quarterScores.length).toBe(1);
    expect(session.quarter).toBe(2);
  });

  it('benches starters in garbage time and activates Q4Closer bench players in Q4', () => {
    const rng = createSeededRng(9876);
    const league = createNewLeague(rng, 'chi-bul', 'pt-BR');
    const home = league.teams[0];
    const away = league.teams[1];
    const homeRoster = getTeamRoster(league.players, home.id);
    const awayRoster = getTeamRoster(league.players, away.id);

    // Garbage time test: down by 35 entering Q4
    const blowout = createLiveMatch('blowout_1', home, homeRoster, away, awayRoster);
    blowout.quarter = 4;
    blowout.home.score = 70;
    blowout.away.score = 105;
    for (const p of blowout.home.players) {
      if (p.startedGame) {
        p.line.minutes = 28;
        p.stamina = 48;
      } else {
        p.line.minutes = 2;
        p.stamina = 98;
      }
    }
    stepLivePossession(rng, blowout);
    const startersLeftOnCourt = blowout.home.players.filter((p) => p.onCourt && p.startedGame).length;
    expect(startersLeftOnCourt).toBeLessThanOrEqual(2);

    // Q4Closer bench test: close game in Q4 should bring bench Q4Closer onto the floor
    const closeGame = createLiveMatch('close_q4', home, homeRoster, away, awayRoster);
    const benchCandidate = closeGame.home.players.find((p) => !p.startedGame)!;
    const starterSamePos = closeGame.home.players.find((p) => p.onCourt && p.slotPos === benchCandidate.player.pos);
    if (starterSamePos) {
      starterSamePos.line.minutes = 26;
      starterSamePos.stamina = 58;
    }
    benchCandidate.player = { ...benchCandidate.player, trait: 'Q4Closer', ovr: 84 };
    benchCandidate.stamina = 95;
    closeGame.quarter = 4;
    closeGame.home.score = 88;
    closeGame.away.score = 90;
    stepLivePossession(rng, closeGame);
    expect(benchCandidate.onCourt).toBe(true);
  });

  it('allows AI to call timeout when opponent goes on a big scoring run', () => {
    const rng = createSeededRng(555);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const home = league.teams[0];
    const away = league.teams[1];
    const session = createLiveMatch(
      'ai_to',
      home,
      getTeamRoster(league.players, home.id),
      away,
      getTeamRoster(league.players, away.id),
    );
    session.quarter = 2;
    session.quarterStarted = true;
    session.quarterTotalPoss = 48;
    session.quarterPossIndex = 1; // away possession while on a run
    session.home.score = 32;
    session.away.score = 42;
    session.away.runPoints = 10;
    session.lastScorerSide = 'away';
    session.home.timeoutsLeft = 4;

    stepLivePossession(rng, session);
    expect(session.home.timeoutsLeft).toBeLessThan(4);
    expect(session.events.some((e) => e.type === 'TIMEOUT')).toBe(true);
  });

  it('keeps minute distribution capped and game margins balanced across 600 games', () => {
    const rng = createSeededRng(20261223);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    let blow30 = 0;
    let totalTop1Min = 0;
    let games = 0;

    for (let i = 0; i < 600; i++) {
      const h = league.teams[i % league.teams.length];
      const a = league.teams[(i * 5 + 3) % league.teams.length];
      if (h.id === a.id) continue;
      const box = simulateMatch(
        rng,
        `bal_${i}`,
        h,
        getTeamRoster(league.players, h.id),
        a,
        getTeamRoster(league.players, a.id),
      );
      games++;
      if (Math.abs(box.home.score - box.away.score) >= 30) blow30++;
      for (const side of [box.home, box.away]) {
        totalTop1Min += Math.max(...side.players.map((p) => p.minutes));
      }
    }

    const avgTop1Min = totalTop1Min / (games * 2);
    const blow30Pct = (blow30 / games) * 100;
    expect(avgTop1Min).toBeLessThan(38.5);
    expect(blow30Pct).toBeLessThan(12);
  });
});

describe('Hardwood Coach — League, Schedule, Trades & Multi-Season Loop', () => {
  it('generates a balanced 30-game schedule where every team plays once per round', () => {
    const rng = createSeededRng(100);
    const league = createNewLeague(rng, 'la-gol', 'pt-BR');
    expect(league.teams.length).toBe(16);
    expect(league.schedule.length).toBe(240);

    for (const team of league.teams) {
      const games = league.schedule.filter((g) => g.homeTeamId === team.id || g.awayTeamId === team.id);
      expect(games.length).toBe(30);
    }
  });

  it('blocks anti-exploit trade of stacked 2nd-round picks for a superstar', () => {
    const rng = createSeededRng(777);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const star = league.players
      .filter((p) => p.teamId === 'la-gol')
      .sort((a, b) => b.ovr - a.ovr)[0];
    const secondRoundPicks = league.picks
      .filter((pk) => pk.ownerTeamId === 'bos-har' && pk.round === 2)
      .map((pk) => pk.id);

    const evaluation = evaluateTrade(league, {
      fromTeamId: 'bos-har',
      toTeamId: 'la-gol',
      fromPlayerIds: [],
      toPlayerIds: [star.id],
      fromPickIds: secondRoundPicks,
      toPickIds: [],
    });

    expect(evaluation.accepted).toBe(false);
    expect(['rejectedAntiSpam', 'rejectedCap', 'rejectedValue', 'rejectedNTC']).toContain(evaluation.reasonKey);
  });

  it('completes a full season: Regular -> Playoffs -> Lottery -> Draft -> Next Season', () => {
    const rng = createSeededRng(999);
    const league = createNewLeague(rng, 'mia-sol', 'pt-BR');

    simulateMultipleRounds(league, rng, 35);
    expect(league.phase).toBe('PLAYOFFS');
    expect(league.playoffs.length).toBe(4);
    expect(getConferenceStandings(league.teams, 'East')[0].record.wins).toBeGreaterThanOrEqual(
      getConferenceStandings(league.teams, 'East')[7].record.wins,
    );

    let guard = 0;
    while (league.phase === 'PLAYOFFS' && guard < 15) {
      const active = league.playoffs.find((s) => !s.winnerId);
      if (!active) break;
      simulateEntirePlayoffSeries(league, rng, active.id);
      guard++;
    }

    expect(league.phase).toBe('LOTTERY');
    expect(league.history.length).toBe(1);

    runDraftLottery(league, rng);
    expect(league.draftOrder.length).toBe(32);

    autoDraftRemaining(league);
    expect(league.phase).toBe('FREE_AGENCY');

    advanceToNextSeason(league, rng);
    expect(league.season).toBe(2);
    expect(league.phase).toBe('REGULAR');
    expect(league.round).toBe(1);
    expect(league.schedule.every((g) => !g.played)).toBe(true);
    expect(league.history.length).toBe(1);
    expect(league.history[0].allLeagueFirst?.length).toBe(5);
    expect(league.history[0].allLeagueSecond?.length).toBe(5);
    expect(league.records.singleGamePts?.value).toBeGreaterThan(20);
    expect(league.records.careerPts?.value).toBeGreaterThan(200);
  });

  it('exports, validates, and reloads a custom Roster Data Pack cleanly', () => {
    const rng = createSeededRng(2026);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const pack = exportRosterDataPack(league, 'Test Custom Pack');
    const check = validateRosterDataPack(pack);
    expect(check.ok).toBe(true);
    if (!check.ok) return;

    const reloaded = createLeagueFromDataPack(rng, check.pack, 'bos-har', 'en');
    expect(reloaded.teams.length).toBe(16);
    expect(reloaded.players.length).toBe(league.players.length);
    expect(reloaded.season).toBe(1);
    expect(validateRosterDataPack({ format: 'bad' }).ok).toBe(false);
  });

  it('survives a 30-season dynasty stress test without NaNs, crashes, or empty rosters', () => {
    const rng = createSeededRng(314159);
    const league = createNewLeague(rng, 'sea-emi', 'en');

    for (let s = 1; s <= 30; s++) {
      simulateMultipleRounds(league, rng, 35);
      expect(league.phase).toBe('PLAYOFFS');

      let guard = 0;
      while (league.phase === 'PLAYOFFS' && guard < 20) {
        const active = league.playoffs.find((ser) => !ser.winnerId);
        if (!active) break;
        simulateEntirePlayoffSeries(league, rng, active.id);
        guard++;
      }
      expect(league.phase).toBe('LOTTERY');

      runDraftLottery(league, rng);
      autoDraftRemaining(league);
      expect(league.phase).toBe('FREE_AGENCY');

      if (s < 30) {
        advanceToNextSeason(league, rng);
      }
    }

    expect(league.history.length).toBe(30);
    expect(league.records.careerPts?.value).toBeGreaterThan(2000);
    expect(league.records.singleGamePts?.value).toBeGreaterThan(30);
    expect(league.news.length).toBeLessThanOrEqual(65);
    for (const tm of league.teams) {
      expect(Number.isNaN(tm.record.wins)).toBe(false);
      expect(getTeamRoster(league.players, tm.id).length).toBeGreaterThanOrEqual(8);
    }
  }, 30000);

  it('upgrades franchise facilities using budget and enforces max level and funds', () => {
    const rng = createSeededRng(555);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    expect(league.budget).toBe(18);
    expect(upgradeFacility(league, 'arena').ok).toBe(true);
    expect(league.facilities.arena).toBe(2);
    expect(league.budget).toBe(10);
    // Level 2 -> 3 costs $14M, should fail with $10M left
    expect(upgradeFacility(league, 'arena').ok).toBe(false);
    league.budget = 200;
    expect(upgradeFacility(league, 'arena').ok).toBe(true);
    expect(upgradeFacility(league, 'arena').ok).toBe(true);
    expect(upgradeFacility(league, 'arena').ok).toBe(true);
    expect(league.facilities.arena).toBe(5);
    expect(upgradeFacility(league, 'arena').reason).toBe('max');
  });

  it('analyzes roster chemistry, missing roles, synergy combos, and FA fit', () => {
    const rng = createSeededRng(12345);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const team = league.teams.find((tm) => tm.id === 'bos-har')!;
    const roster = getTeamRoster(league.players, team.id);
    const report = analyzeTeamChemistry(roster, team.tactics);

    expect(report.score).toBeGreaterThanOrEqual(0);
    expect(report.score).toBeLessThanOrEqual(100);
    expect(report.needs.length).toBe(6);
    expect(report.combos.length).toBe(5);

    const fa = league.players.find((p) => p.teamId === null)!;
    const fit = evaluateCandidateFit(fa, roster, team.tactics, 'pt-BR');
    expect(fit.score).toBeGreaterThanOrEqual(15);
    expect(fit.score).toBeLessThanOrEqual(99);
    expect(fit.label['pt-BR'].length).toBeGreaterThan(0);
  });

  it('enforces Trade Deadline, Stepien Rule, NTC, Cooldown, and Top-4 protection', () => {
    const rng = createSeededRng(4242);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const pFrom = league.players.find((p) => p.teamId === 'bos-har')!;
    const pTo = league.players.find((p) => p.teamId === 'la-gol')!;

    // Clear flags for isolated checks
    pFrom.noTradeClause = false;
    pTo.noTradeClause = false;

    // 1. Trade Deadline (R21 blocked)
    league.round = 21;
    expect(evaluateTrade(league, {
      fromTeamId: 'bos-har',
      toTeamId: 'la-gol',
      fromPlayerIds: [pFrom.id],
      toPlayerIds: [pTo.id],
      fromPickIds: [],
      toPickIds: [],
    }).reasonKey).toBe('rejectedDeadline');

    // Reset to R5
    league.round = 5;

    // 2. No-Trade Clause (NTC)
    pTo.noTradeClause = true;
    expect(evaluateTrade(league, {
      fromTeamId: 'bos-har',
      toTeamId: 'la-gol',
      fromPlayerIds: [pFrom.id],
      toPlayerIds: [pTo.id],
      fromPickIds: [],
      toPickIds: [],
    }).reasonKey).toBe('rejectedNTC');
    pTo.noTradeClause = false;

    // 3. Cooldown (5 rounds)
    pFrom.tradeCooldownUntilRound = 10;
    expect(evaluateTrade(league, {
      fromTeamId: 'bos-har',
      toTeamId: 'la-gol',
      fromPlayerIds: [pFrom.id],
      toPlayerIds: [pTo.id],
      fromPickIds: [],
      toPickIds: [],
    }).reasonKey).toBe('rejectedCooldown');
    pFrom.tradeCooldownUntilRound = 0;

    // 4. Stepien Rule (cannot send S1 & S2 1st-round picks together)
    const r1Picks = league.picks.filter((pk) => pk.ownerTeamId === 'bos-har' && pk.round === 1 && pk.season <= 2);
    expect(r1Picks.length).toBe(2);
    expect(evaluateTrade(league, {
      fromTeamId: 'bos-har',
      toTeamId: 'la-gol',
      fromPlayerIds: [],
      toPlayerIds: [pTo.id],
      fromPickIds: r1Picks.map((pk) => pk.id),
      toPickIds: [],
    }).reasonKey).toBe('rejectedStepien');

    // 5. Top-4 Protection in Lottery
    const bosS1R1 = r1Picks.find((pk) => pk.season === 1)!;
    bosS1R1.ownerTeamId = 'la-gol';
    bosS1R1.protectedTop4 = true;
    // Force bos-har to be worst team so it gets guaranteed Top-4 lottery odds
    for (const tm of league.teams) {
      tm.record.wins = tm.id === 'bos-har' ? 2 : 20;
      tm.record.losses = tm.id === 'bos-har' ? 28 : 10;
    }
    league.phase = 'LOTTERY';
    runDraftLottery(league, rng);
    // bos-har should keep its own pick if it landed Top-4 (slot 0..3)
    const top4HasBos = league.draftOrder.slice(0, 4).includes('bos-har');
    if (top4HasBos) {
      expect(league.picks.find((pk) => pk.id === bosS1R1.id)?.ownerTeamId).toBe('bos-har');
    }
  });

  it('cycles AI board profiles dynamically based on wins and roster talent', () => {
    const rng = createSeededRng(8080);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const team = league.teams.find((tm) => tm.id === 'nyc-met')!;
    team.record.wins = 6;
    team.record.losses = 24;
    updateAiBoardProfiles(league);
    expect(team.boardProfile).toBe('Rebuilder');

    team.record.wins = 24;
    team.record.losses = 6;
    updateAiBoardProfiles(league);
    expect(team.boardProfile).toBe('Contender');
  });

  it('extends contracts, skips injured players, and finds valid AI trade offers', () => {
    const rng = createSeededRng(7070);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const p = league.players.find((pl) => pl.teamId === 'bos-har')!;
    p.contractYears = 1;
    p.noTradeClause = false;
    p.tradeCooldownUntilRound = 0;

    expect(extendPlayerContract(league, p.id, 'bos-har').ok).toBe(true);
    expect(p.contractYears).toBe(3);

    p.injuryGamesLeft = 3;
    const session = createLiveMatch(
      'inj_test',
      league.teams[0],
      getTeamRoster(league.players, 'bos-har'),
      league.teams[1],
      getTeamRoster(league.players, league.teams[1].id),
    );
    expect(session.home.players.some((lp) => lp.player.id === p.id)).toBe(false);

    const offers = findTradeOffers(league, p.id);
    expect(Array.isArray(offers)).toBe(true);
  });

  it('supports G-League assignment for youth and builds post-game tactical insights', () => {
    const rng = createSeededRng(9090);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const youth = league.players.find((pl) => pl.teamId === 'bos-har' && pl.age <= 23) ?? (() => {
      const p = league.players.find((pl) => pl.teamId === 'bos-har')!;
      p.age = 20;
      return p;
    })();
    // Ensure at least 9 players on roster so sending 1 to G-League keeps >= 8 active
    expect(toggleGLeague(league, youth.id, 'bos-har').ok).toBe(true);
    expect(youth.inGLeague).toBe(true);

    const session = createLiveMatch(
      'gl_test',
      league.teams[0],
      getTeamRoster(league.players, 'bos-har'),
      league.teams[1],
      getTeamRoster(league.players, league.teams[1].id),
    );
    expect(session.home.players.some((lp) => lp.player.id === youth.id)).toBe(false);

    // Recall from G-League
    expect(toggleGLeague(league, youth.id, 'bos-har').ok).toBe(true);
    expect(youth.inGLeague).toBe(false);

    // Post-game insights
    const box = simulateMatch(
      rng,
      'ins_test',
      league.teams[0],
      getTeamRoster(league.players, league.teams[0].id),
      league.teams[1],
      getTeamRoster(league.players, league.teams[1].id),
    );
    const insights = buildPostGameInsights(box);
    expect(insights.length).toBeGreaterThan(0);
    expect(insights.length).toBeLessThanOrEqual(4);
  });

  it('ticks injury recovery and fatigue exactly once per simulated round', () => {
    const rng = createSeededRng(1111);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const injured = league.players.find((pl) => pl.teamId === 'bos-har')!;
    injured.injuryGamesLeft = 4;

    simulateCurrentRound(league, rng);
    expect(injured.injuryGamesLeft).toBe(3);

    simulateCurrentRound(league, rng);
    expect(injured.injuryGamesLeft).toBe(2);
  });

  it('rejects self-trades, duplicate IDs, and wrong ownership in evaluateTrade', () => {
    const rng = createSeededRng(2222);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const bosP = league.players.find((pl) => pl.teamId === 'bos-har')!;
    const laP = league.players.find((pl) => pl.teamId === 'la-gol')!;
    const miaP = league.players.find((pl) => pl.teamId === 'mia-sol')!;
    const laPick = league.picks.find((pk) => pk.ownerTeamId === 'la-gol')!;

    // Self-trade
    expect(evaluateTrade(league, {
      fromTeamId: 'bos-har',
      toTeamId: 'bos-har',
      fromPlayerIds: [bosP.id],
      toPlayerIds: [bosP.id],
      fromPickIds: [],
      toPickIds: [],
    }).accepted).toBe(false);

    // Duplicate player ID
    expect(evaluateTrade(league, {
      fromTeamId: 'bos-har',
      toTeamId: 'la-gol',
      fromPlayerIds: [bosP.id, bosP.id],
      toPlayerIds: [laP.id],
      fromPickIds: [],
      toPickIds: [],
    }).accepted).toBe(false);

    // Wrong player ownership
    expect(evaluateTrade(league, {
      fromTeamId: 'bos-har',
      toTeamId: 'la-gol',
      fromPlayerIds: [miaP.id],
      toPlayerIds: [laP.id],
      fromPickIds: [],
      toPickIds: [],
    }).accepted).toBe(false);

    // Wrong pick ownership
    expect(evaluateTrade(league, {
      fromTeamId: 'bos-har',
      toTeamId: 'la-gol',
      fromPlayerIds: [],
      toPlayerIds: [laP.id],
      fromPickIds: [laPick.id],
      toPickIds: [],
    }).accepted).toBe(false);
  });

  it('deducts budget and narrows scouted prospect ranges when upgrading scouting', () => {
    const rng = createSeededRng(3333);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    league.budget = 200;
    const avgSpread = () =>
      league.draftClass.reduce(
        (s, pr) => s + (pr.scoutedOvrMax - pr.scoutedOvrMin) + (pr.scoutedPotMax - pr.scoutedPotMin),
        0,
      ) / league.draftClass.length;

    const initialLevel = league.scoutingLevel;
    const initialBudget = league.budget;
    const spreadBefore = avgSpread();

    expect(upgradeFacility(league, 'scouting', rng).ok).toBe(true);
    expect(league.scoutingLevel).toBe(initialLevel + 1);
    expect(league.budget).toBeLessThan(initialBudget);

    // Upgrade to max level (5) so fog-of-war is clearly tighter
    while (league.scoutingLevel < 5) {
      expect(upgradeFacility(league, 'scouting', rng).ok).toBe(true);
    }
    const spreadAfter = avgSpread();
    expect(spreadAfter).toBeLessThan(spreadBefore);
  });

  it('accepts homeArenaLevel in simulateMatch', () => {
    const rng = createSeededRng(4444);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const home = league.teams[0];
    const away = league.teams[1];
    const box = simulateMatch(
      rng,
      'arena_lvl_test',
      home,
      getTeamRoster(league.players, home.id),
      away,
      getTeamRoster(league.players, away.id),
      5,
    );
    expect(box.home.score).not.toBe(box.away.score);
  });
});
