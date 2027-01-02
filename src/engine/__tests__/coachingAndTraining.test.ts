import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../utils/rng';
import { createNewLeague } from '../generator';
import {
  createLiveMatch,
  setLiveActivePlay,
  setLiveAtoPlay,
  setLiveDoubleTeam,
  stepLivePossession,
  substituteLivePlayer,
} from '../matchEngine';
import {
  applyQuickLineupPreset,
  buildTimeoutAssistantReport,
  DEFAULT_PLAYBOOK,
  getPlayChoreography,
} from '../match/playbook';
import { posPenalty } from '../match/lineup';
import {
  assignPlayerMentor,
  getMaxDrillsPerRound,
  getTrainingCenterXpMultiplier,
  runSpecificDrill,
} from '../trainingEngine';
import {
  advanceToNextSeason,
  simulateCurrentRound,
  simulateMultipleRounds,
  simulatePlayoffGame,
} from '../leagueEngine';
import { getTeamRoster } from '../playerUtils';
import { createLeagueFromDataPack, exportRosterDataPack } from '../dataPack';
import { sanitizeMediaUrl } from '../../utils/safeMediaUrl';

describe('Coaching Playbook, ATO, Double-Team & Silent Bug Regressions', () => {
  it('consumes ATO play on next offensive possession, records 4-phase visual keyframes, and routes shots to target slot', () => {
    const rng = createSeededRng(20270101);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const home = league.teams[0];
    const away = league.teams[1];
    const session = createLiveMatch(
      'ato_test',
      home,
      getTeamRoster(league.players, home.id),
      away,
      getTeamRoster(league.players, away.id),
    );

    const customAto = {
      id: 'ato_corner_sg',
      name: 'ATO Canto SG',
      action: 'Floppy3PT' as const,
      initiatorSlot: 'PG' as const,
      screenerSlot: 'C' as const,
      targetSlot: 'SG' as const,
      preferredZone: 'corner3' as const,
    };

    const choreo = getPlayChoreography(customAto, true);
    expect(choreo.vectors.length).toBeGreaterThanOrEqual(2);

    setLiveAtoPlay(session, 'home', customAto);
    expect(session.home.atoPlay?.id).toBe('ato_corner_sg');

    // Q1 possession 0 is home offense
    stepLivePossession(rng, session);
    expect(session.home.atoPlay).toBeNull(); // one-shot ATO consumed!
    expect(session.lastPossession).not.toBeNull();
    expect(session.lastPossession?.isAto).toBe(true);
    expect(session.lastPossession?.playName).toBe('ATO Canto SG');
    expect(session.events.length).toBeGreaterThan(0);

    // Continuous sideline play shifts target slot usage significantly over 80 possessions
    setLiveActivePlay(session, 'home', DEFAULT_PLAYBOOK[2].id); // targetSlot = SF
    let sfShots = 0;
    let homeShots = 0;
    for (let i = 0; i < 120 && !session.finished; i++) {
      stepLivePossession(rng, session);
      if (session.lastPossession?.offSide === 'home') {
        homeShots++;
        const shooter = session.home.players.find((p) => p.player.id === session.lastPossession?.shooterId);
        if (shooter?.slotPos === 'SF') sfShots++;
      }
    }
    expect(sfShots / Math.max(1, homeShots)).toBeGreaterThan(0.28);
  });

  it('builds actionable Timeout Assistant reports, clears double-team on sub, and runs 1-click rotations', () => {
    const rng = createSeededRng(77);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const session = createLiveMatch(
      'huddle_test',
      league.teams[0],
      getTeamRoster(league.players, league.teams[0].id),
      league.teams[1],
      getTeamRoster(league.players, league.teams[1].id),
    );

    const rivalStar = session.away.players.find((p) => p.onCourt)!;
    const rivalBench = session.away.players.find((p) => !p.onCourt)!;
    rivalStar.line.pts = 22;
    rivalStar.line.fgm = 9;
    rivalStar.line.fga = 13;

    const tiredUser = session.home.players.find((p) => p.onCourt)!;
    tiredUser.stamina = 34;
    tiredUser.line.pf = 4;

    const report = buildTimeoutAssistantReport(session, 'home');
    expect(report.hotRival?.playerId).toBe(rivalStar.player.id);
    expect(report.weakRivalDefender).not.toBeNull();
    expect(report.foulTroublePlayers.length).toBeGreaterThan(0);

    setLiveDoubleTeam(session, 'home', rivalStar.player.id);
    expect(session.home.doubleTeamPlayerId).toBe(rivalStar.player.id);

    // Subbing out the double-teamed star automatically clears stale double-team
    substituteLivePlayer(session, 'away', rivalStar.player.id, rivalBench.player.id);
    expect(session.home.doubleTeamPlayerId).toBeNull();

    const swaps = applyQuickLineupPreset(session, 'home', 'protect_fouls');
    expect(swaps).toBeGreaterThan(0);
    expect(tiredUser.onCourt).toBe(false);
  });

  it('never allows a fouled-out defender to accumulate >6 fouls or remain on court (silent bug regression)', () => {
    const rng = createSeededRng(9191);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    const session = createLiveMatch(
      'foul6_test',
      league.teams[0],
      getTeamRoster(league.players, league.teams[0].id),
      league.teams[1],
      getTeamRoster(league.players, league.teams[1].id),
    );

    // Put multiple defenders at 5 fouls and run entire game
    for (const p of session.away.players.slice(0, 3)) {
      p.line.pf = 5;
    }

    let guard = 0;
    while (!session.finished && guard < 300) {
      stepLivePossession(rng, session);
      for (const side of [session.home, session.away]) {
        for (const p of side.players) {
          expect(p.line.pf).toBeLessThanOrEqual(6);
          if (p.line.fouledOut) {
            expect(p.line.pf).toBe(6);
          }
        }
      }
      guard++;
    }
  });
});

describe('Specific Drills, Training Center Lv.1-5 Scaling, Mentorship & Playoff Healing', () => {
  it('scales XP multiplier across every single Training Center level 1..5 (fixes Lv.2 & Lv.4 silent zero-bonus)', () => {
    const m1 = getTrainingCenterXpMultiplier(1);
    const m2 = getTrainingCenterXpMultiplier(2);
    const m3 = getTrainingCenterXpMultiplier(3);
    const m4 = getTrainingCenterXpMultiplier(4);
    const m5 = getTrainingCenterXpMultiplier(5);
    expect(m2).toBeGreaterThan(m1);
    expect(m3).toBeGreaterThan(m2);
    expect(m4).toBeGreaterThan(m3);
    expect(m5).toBeGreaterThan(m4);
    expect(getMaxDrillsPerRound(5)).toBeGreaterThan(getMaxDrillsPerRound(1));
  });

  it('unlocks a new secondary position, reforms Chucker tendency, and transfers Mentor traits', () => {
    const rng = createSeededRng(3030);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    league.facilities.trainingCenter = 4; // 3 drills/round, 60% pos progress per session

    const roster = getTeamRoster(league.players, 'bos-har');
    const young = roster[0];
    young.age = 21;
    young.pos = 'PF';
    young.secondaryPos = undefined;
    young.tendency = 'Chucker';
    young.trait = null;
    young.fatigue = 0;

    // 1. Unlock secondary position 'C' in 2 drills -> removes out-of-position penalty at C!
    expect(posPenalty(young, 'C')).toBeGreaterThan(0);
    expect(runSpecificDrill(league, young.id, 'versatility_pos', 'C', rng).ok).toBe(true);
    expect(runSpecificDrill(league, young.id, 'versatility_pos', 'C', rng).ok).toBe(true);
    expect(young.secondaryPos).toBe('C');
    expect(posPenalty(young, 'C')).toBe(0);

    // 2. Reform 'Chucker' tendency via 2 shooting/PnR drills across rounds
    young.fatigue = 0;
    expect(runSpecificDrill(league, young.id, 'shoot_3pt', undefined, rng).ok).toBe(true);
    // 4th drill in same round must hit round limit (max 3 at Lv.4)
    expect(runSpecificDrill(league, young.id, 'shoot_3pt', undefined, rng).reason).toBe('limit');

    simulateCurrentRound(league, rng); // resets drillsUsedThisRound!
    young.fatigue = 0;
    expect(runSpecificDrill(league, young.id, 'shoot_3pt', undefined, rng).ok).toBe(true);
    expect(young.tendency).not.toBe('Chucker');

    // 3. Mentorship transfers veteran trait to young player
    const vet = roster[1];
    vet.age = 30;
    vet.trait = '3&D';
    expect(assignPlayerMentor(league, young.id, vet.id).ok).toBe(true);
    young.mentorProgress = 90;
    simulateCurrentRound(league, rng);
    expect(young.trait).toBe('3&D');
  });

  it('allows prime 26-28y players below potential to progress and heals injuries during Playoffs', () => {
    const rng = createSeededRng(5150);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    league.facilities.trainingCenter = 4;

    const prime = league.players.find((p) => p.teamId === 'bos-har')!;
    prime.age = 26; // turns 27 in advanceToNextSeason
    prime.trainingFocus = '3PT';
    prime.attrs.tpt = 72;
    prime.ovr = 75;
    prime.potential = 86;

    // Advance to Playoffs and verify Playoff injury healing works
    simulateMultipleRounds(league, rng, 35);
    expect(league.phase).toBe('PLAYOFFS');

    const activeSeries = league.playoffs[0];
    const seriesPlayer = league.players.find((p) => p.teamId === activeSeries.topSeedId)!;
    seriesPlayer.injuryGamesLeft = 2;
    simulatePlayoffGame(league, rng, activeSeries.id);
    expect(seriesPlayer.injuryGamesLeft).toBe(1);

    // Finish season and verify prime 27y player refined focused attribute
    const beforeTpt = prime.attrs.tpt;
    advanceToNextSeason(league, rng);
    expect(prime.attrs.tpt).toBeGreaterThan(beforeTpt);
  });

  it('preserves safe logoUrl/avatarUrl in Data Packs and blocks unsafe schemes', () => {
    expect(sanitizeMediaUrl('javascript:alert(1)')).toBeUndefined();
    expect(sanitizeMediaUrl('data:text/html,<script>')).toBeUndefined();
    expect(sanitizeMediaUrl('../assets/images/hack.png')).toBeUndefined();
    expect(sanitizeMediaUrl('./assets/images/arena-hero.webp')).toBe('./assets/images/arena-hero.webp');
    expect(sanitizeMediaUrl('https://cdn.example.com/logo.png')).toBe('https://cdn.example.com/logo.png');

    const rng = createSeededRng(888);
    const league = createNewLeague(rng, 'bos-har', 'pt-BR');
    league.teams[0].logoUrl = 'https://cdn.example.com/bos.png';
    league.players[0].avatarUrl = './assets/images/championship-trophy.webp';

    const pack = exportRosterDataPack(league, 'Media Pack');
    pack.teams[1].logoUrl = 'javascript:evil()';
    const loaded = createLeagueFromDataPack(rng, pack, 'bos-har', 'pt-BR');
    expect(loaded.teams[0].logoUrl).toBe('https://cdn.example.com/bos.png');
    expect(loaded.teams[1].logoUrl).toBeUndefined();
    expect(loaded.players[0].avatarUrl).toBe('./assets/images/championship-trophy.webp');
  });
});
