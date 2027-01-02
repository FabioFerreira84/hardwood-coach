import type { Language, PlayZone } from '../../types/game';
import { clamp, type Rng } from '../../utils/rng';
import { ensureFiveOnCourt, getOnCourt, isBenchQ4CloserActive } from './lineup';
import {
  evaluatePlayExecution,
  getPlayChoreography,
  getTeamPlaybook,
  getZoneTargetSpot,
} from './playbook';
import {
  applyFoulAndHandleFoulOut,
  awardRunCheck,
  calcFtPct,
  calcUsageWeight,
  effectiveAttr,
  isZoneThree,
  pickDefender,
  pickRebounder,
  shootFreeThrows,
  teamSchemeMod,
  weightedPick,
} from './possessionHelpers';
import { addEvent, type LiveMatchSession, type PossessionOutcome } from './types';

export function simulatePossession(
  rng: Rng,
  session: LiveMatchSession,
  offSide: 'home' | 'away',
  clockSec: number,
  isClutch: boolean,
) {
  const off = offSide === 'home' ? session.home : session.away;
  const def = offSide === 'home' ? session.away : session.home;
  const offHome = offSide === 'home';
  const defHome = !offHome;

  off.momentum *= 0.92;
  def.momentum *= 0.92;

  ensureFiveOnCourt(off);
  ensureFiveOnCourt(def);

  const onOff = getOnCourt(off);
  const onDef = getOnCourt(def);

  const isAto = Boolean(off.atoPlay);
  const activePlay =
    off.atoPlay ??
    (off.activePlayId ? getTeamPlaybook(off.team).find((p) => p.id === off.activePlayId) ?? null : null);
  if (off.atoPlay) off.atoPlay = null;

  const doubleTeamedId = def.doubleTeamPlayerId;
  const shooter = weightedPick(
    rng,
    onOff,
    onOff.map((p) => calcUsageWeight(p, session.quarter, activePlay, isAto, doubleTeamedId)),
  );
  let defender = pickDefender(rng, def, shooter, defHome, session.quarter);
  const initiator =
    (activePlay ? onOff.find((p) => p.slotPos === activePlay.initiatorSlot) : null) ??
    onOff.find((p) => p.slotPos === 'PG') ??
    shooter;
  const screener = activePlay ? onOff.find((p) => p.slotPos === activePlay.screenerSlot) ?? null : null;

  const mod = teamSchemeMod(off.team, def.team);
  const playMod = activePlay
    ? evaluatePlayExecution(activePlay, onOff, def.team.tactics.defense, isAto)
    : { fitScore: 60, twoPctBonus: 0, threePctBonus: 0, tovBonus: 0, forceThree: null };

  const isShooterDoubleTeamed = Boolean(doubleTeamedId && shooter.player.id === doubleTeamedId);
  const teammateOpenFromDouble = Boolean(
    doubleTeamedId && shooter.player.id !== doubleTeamedId && onOff.some((p) => p.player.id === doubleTeamedId),
  );

  session.possessionSide = offSide;
  session.lastActorId = shooter.player.id;

  const nextSeq = (session.lastPossession?.seq ?? 0) + 1;
  const choreo = activePlay ? getPlayChoreography(activePlay, offHome) : null;

  const recordVisual = (
    outcome: PossessionOutcome,
    zone: PlayZone,
    points: number,
    caption: Record<Language, string>,
    opts?: { passerId?: string | null; rebounderId?: string | null; actorDefenderId?: string },
  ) => {
    const shotSpot = choreo?.shotSpot ?? getZoneTargetSpot(zone, shooter.slotPos, offHome);
    session.lastPossession = {
      seq: nextSeq,
      offSide,
      playName: activePlay ? activePlay.name : null,
      action: activePlay ? activePlay.action : null,
      zone,
      isAto,
      initiatorId: initiator.player.id,
      screenerId: screener ? screener.player.id : null,
      passerId: opts?.passerId ?? (initiator.player.id !== shooter.player.id ? initiator.player.id : null),
      shooterId: shooter.player.id,
      defenderId: opts?.actorDefenderId ?? defender.player.id,
      rebounderId: opts?.rebounderId ?? null,
      doubleTeamedId,
      shotSpot,
      screenSpot: choreo?.screenSpot ?? null,
      outcome,
      points,
      caption,
    };
  };

  const clutchSyn = isClutch ? off.synergyBonus.clutchBoost : 0;
  const shooterPly = effectiveAttr(shooter, shooter.player.attrs.ply, isClutch, offHome, session.quarter, off.homeEdgeBonus) + clutchSyn;
  const shooterIns = effectiveAttr(shooter, shooter.player.attrs.ins, isClutch, offHome, session.quarter, off.homeEdgeBonus) + clutchSyn;
  const shooterTpt = effectiveAttr(shooter, shooter.player.attrs.tpt, isClutch, offHome, session.quarter, off.homeEdgeBonus) + clutchSyn;
  let defVal = effectiveAttr(defender, defender.player.attrs.def, isClutch, defHome, session.quarter, def.homeEdgeBonus) + def.synergyBonus.defBoost;
  const teamDefAvg =
    onDef.reduce((s, p) => s + effectiveAttr(p, p.player.attrs.def, isClutch, defHome, session.quarter, def.homeEdgeBonus) + def.synergyBonus.defBoost, 0) / onDef.length;

  const scoreDiff = off.score - def.score;
  const lateTightBonus = session.quarter >= 4 && clockSec <= 180 && Math.abs(scoreDiff) <= 10 ? 0.0014 : 0;
  const rubberBandMod = clamp(-scoreDiff * (0.0021 + lateTightBonus), -0.048, 0.048);

  const defDiff = def.score - off.score;
  if (session.quarter >= 4 && clockSec <= 40 && defDiff >= -5 && defDiff <= -1 && rng() < 0.8) {
    applyFoulAndHandleFoulOut(session, def, defender, clockSec);
    session.lastPlayKind = 'foul';
    const made = shootFreeThrows(rng, shooter, off, 2, calcFtPct(shooterIns, shooterTpt));
    if (made > 0) awardRunCheck(session, offSide, made, clockSec);
    const text = {
      'pt-BR': `Falta tática de ${defender.player.name} (${def.team.abbr})! ${shooter.player.name}: ${made}/2 LL.`,
      en: `Intentional foul by ${defender.player.name} (${def.team.abbr})! ${shooter.player.name}: ${made}/2 FT.`,
    };
    addEvent(session, { quarter: session.quarter, clockSec, teamId: def.team.id, type: 'FOUL', text });
    recordVisual('ft', 'mid', made, text);
    return;
  }

  if (rng() < 0.085) {
    const fouledOut = applyFoulAndHandleFoulOut(session, def, defender, clockSec);
    if (def.teamFoulsQuarter >= 5) {
      session.lastPlayKind = 'foul';
      const made = shootFreeThrows(rng, shooter, off, 2, calcFtPct(shooterIns, shooterTpt));
      if (made > 0) awardRunCheck(session, offSide, made, clockSec);
      const text = {
        'pt-BR': `Bônus (${def.team.abbr} estourou faltas)! ${shooter.player.name} converte ${made}/2 LL.`,
        en: `Bonus (${def.team.abbr} in penalty)! ${shooter.player.name} hits ${made}/2 FT.`,
      };
      addEvent(session, { quarter: session.quarter, clockSec, teamId: off.team.id, type: 'FT_MAKE', text });
      recordVisual('ft', 'mid', made, text);
      return;
    }
    if (fouledOut) {
      defender = pickDefender(rng, def, shooter, defHome, session.quarter);
      defVal = effectiveAttr(defender, defender.player.attrs.def, isClutch, defHome, session.quarter, def.homeEdgeBonus) + def.synergyBonus.defBoost;
    }
  }

  const passBonus = onOff.some((p) => p.player.trait === 'FloorGeneral') ? -0.02 : 0;
  const doubleTov = isShooterDoubleTeamed ? 0.028 : 0;
  const tovProb = clamp(
    0.132 + mod.tovRate + playMod.tovBonus + doubleTov + passBonus + (teamDefAvg - shooterPly) * 0.0014,
    0.055,
    0.24,
  );
  if (rng() < tovProb) {
    shooter.line.tov++;
    if (rng() < 0.56) {
      defender.line.stl++;
      session.lastActorId = defender.player.id;
      session.lastPlayKind = 'steal';
      const text = {
        'pt-BR': `${defender.player.name} (${def.team.abbr}) rouba a bola de ${shooter.player.name}!`,
        en: `${defender.player.name} (${def.team.abbr}) steals it from ${shooter.player.name}!`,
      };
      addEvent(session, { quarter: session.quarter, clockSec, teamId: def.team.id, type: 'STEAL', text });
      recordVisual('steal', 'top3', 0, text, { actorDefenderId: defender.player.id });
    } else {
      session.lastPlayKind = 'tov';
      const text = {
        'pt-BR': `Turnover de ${shooter.player.name} (${off.team.abbr}).`,
        en: `Turnover by ${shooter.player.name} (${off.team.abbr}).`,
      };
      addEvent(session, { quarter: session.quarter, clockSec, teamId: off.team.id, type: 'TOV', text });
      recordVisual('tov', 'top3', 0, text);
    }
    return;
  }

  let threeProb = mod.threeRate;
  if (playMod.forceThree === true) threeProb += 0.34;
  else if (playMod.forceThree === false) threeProb -= 0.28;
  if (shooter.player.tendency === 'Perimeter') threeProb += 0.16;
  else if (shooter.player.tendency === 'Interior') threeProb -= 0.22;
  else if (shooter.player.tendency === 'Chucker') threeProb += 0.06;
  if (shooter.player.trait === '3&D') threeProb += 0.14;
  if (shooter.player.trait === 'Slasher') threeProb -= 0.16;
  if (shooter.player.attrs.tpt >= 82) threeProb += 0.08;
  if (shooter.player.attrs.tpt <= 58) threeProb -= 0.18;
  threeProb = clamp(threeProb, 0.05, 0.82);

  const isThree = rng() < threeProb;
  const shotZone: PlayZone = activePlay
    ? activePlay.preferredZone
    : isThree
    ? (shooter.slotPos === 'PG' ? 'top3' : shooter.slotPos === 'SG' || shooter.slotPos === 'SF' ? 'wing3' : 'corner3')
    : (shooter.slotPos === 'C' || shooter.slotPos === 'PF' ? 'paint' : 'mid');

  const momentumBoost = off.momentum * 0.005;
  const doubleShotMod = isShooterDoubleTeamed ? -0.055 : teammateOpenFromDouble ? 0.032 : 0;

  const fouled = rng() < (isThree ? 0.035 : 0.16);
  if (fouled) applyFoulAndHandleFoulOut(session, def, defender, clockSec);

  const maybeAssist = () => {
    const teammates = onOff.filter((p) => p.player.id !== shooter.player.id);
    if (teammates.length === 0) return null;
    const baseAst = onOff.some((p) => p.player.trait === 'FloorGeneral') ? 0.68 : 0.56;
    const astChance = activePlay && initiator.player.id !== shooter.player.id ? Math.min(0.84, baseAst + 0.14) : baseAst;
    if (rng() > astChance) return null;
    const passer = weightedPick(
      rng,
      teammates,
      teammates.map((p) => Math.max(15, p.player.attrs.ply) + (p.player.tendency === 'PassFirst' ? 28 : 0) + (activePlay && p.player.id === initiator.player.id ? 45 : 0)),
    );
    passer.line.ast++;
    return passer;
  };

  const playTag = isAto && activePlay ? ` [ATO: ${activePlay.name}]` : activePlay ? ` [${activePlay.name}]` : '';

  if (isThree) {
    const makeProb = clamp(
      0.322 + (shooterTpt - 72) * 0.0038 - (defVal - 72) * 0.0018 + mod.threePct + playMod.threePctBonus + doubleShotMod + off.synergyBonus.threePct + momentumBoost + rubberBandMod,
      0.15,
      0.62,
    );
    if (fouled && rng() > makeProb) {
      session.lastPlayKind = 'foul';
      const made = shootFreeThrows(rng, shooter, off, 3, calcFtPct(shooterIns, shooterTpt));
      if (made > 0) awardRunCheck(session, offSide, made, clockSec);
      const text = {
        'pt-BR': `Falta no chute de 3! ${shooter.player.name} converte ${made}/3 lances livres.`,
        en: `3PT shooting foul! ${shooter.player.name} hits ${made}/3 free throws.`,
      };
      addEvent(session, { quarter: session.quarter, clockSec, teamId: off.team.id, type: 'FOUL', text });
      recordVisual('ft', shotZone, made, text);
      return;
    }

    shooter.line.fga++;
    shooter.line.tpa++;
    if (rng() < makeProb) {
      shooter.line.fgm++;
      shooter.line.tpm++;
      shooter.line.pts += 3;
      off.score += 3;
      session.lastPlayKind = '3pt';
      const passer = maybeAssist();
      const isAndOne = fouled && rng() < 0.5;
      const andOneMade = isAndOne ? shootFreeThrows(rng, shooter, off, 1, calcFtPct(shooterIns, shooterTpt)) : 0;
      awardRunCheck(session, offSide, 3 + andOneMade, clockSec);
      const isBuzzer = session.quarter >= 4 && clockSec <= 12 && Math.abs(session.home.score - session.away.score) <= 4;
      const q4Tag = isBenchQ4CloserActive(shooter, session.quarter) ? ' 🔥[4ºQ]' : '';
      const andOneTag = isAndOne ? (andOneMade ? ' + E A FALTA (4 pts)!' : ' + falta (errou LL)') : '';
      const andOneTagEn = isAndOne ? (andOneMade ? ' + AND-1 (4 pts)!' : ' + foul (missed FT)') : '';
      const text = {
        'pt-BR': isBuzzer
          ? `BOLA DE 3 DECISIVA de ${shooter.player.name} (${off.team.abbr})${q4Tag}${playTag}${andOneTag}!`
          : `${shooter.player.name} (${off.team.abbr})${q4Tag} crava de 3${passer ? ` (ast: ${passer.player.name})` : ''}${playTag}${andOneTag}!`,
        en: isBuzzer
          ? `CLUTCH 3-POINTER by ${shooter.player.name} (${off.team.abbr})${q4Tag}${playTag}${andOneTagEn}!`
          : `${shooter.player.name} (${off.team.abbr})${q4Tag} drains a 3${passer ? ` (ast: ${passer.player.name})` : ''}${playTag}${andOneTagEn}!`,
      };
      addEvent(session, { quarter: session.quarter, clockSec, teamId: off.team.id, type: isBuzzer ? 'BUZZER' : '3PT_MAKE', text });
      recordVisual('3pt_make', isZoneThree(shotZone) ? shotZone : 'wing3', 3 + andOneMade, text, { passerId: passer?.player.id ?? null });
    } else {
      session.lastPlayKind = '3pt';
      const oreb = rng() < 0.21;
      const rebber = pickRebounder(rng, oreb ? off : def, oreb ? offHome : defHome, session.quarter);
      rebber.line.reb++;
      const text = {
        'pt-BR': `${shooter.player.name} erra de 3${playTag}. Rebote ${oreb ? 'ofensivo ' : ''}de ${rebber.player.name}.`,
        en: `${shooter.player.name} misses a 3${playTag}. ${oreb ? 'Offensive board' : 'Board'} by ${rebber.player.name}.`,
      };
      addEvent(session, { quarter: session.quarter, clockSec, teamId: off.team.id, type: '3PT_MISS', text });
      recordVisual('3pt_miss', isZoneThree(shotZone) ? shotZone : 'wing3', 0, text, { rebounderId: rebber.player.id });
    }
  } else {
    const rimBonus = defender.player.trait === 'RimProtector' ? 0.035 : 0;
    const makeProb = clamp(
      0.482 + (shooterIns - 72) * 0.004 - (defVal - 72) * 0.0022 + mod.twoPct + playMod.twoPctBonus + doubleShotMod + off.synergyBonus.twoPct - rimBonus + momentumBoost + rubberBandMod,
      0.24,
      0.75,
    );

    if (fouled && rng() > makeProb) {
      session.lastPlayKind = 'foul';
      const made = shootFreeThrows(rng, shooter, off, 2, calcFtPct(shooterIns, shooterTpt));
      if (made > 0) awardRunCheck(session, offSide, made, clockSec);
      const text = {
        'pt-BR': `Falta em ${shooter.player.name} (${off.team.abbr}) — ${made}/2 lances livres.`,
        en: `Foul on ${shooter.player.name} (${off.team.abbr}) — ${made}/2 free throws.`,
      };
      addEvent(session, { quarter: session.quarter, clockSec, teamId: off.team.id, type: 'FT_MAKE', text });
      recordVisual('ft', 'paint', made, text);
      return;
    }

    shooter.line.fga++;
    if (rng() < makeProb) {
      shooter.line.fgm++;
      shooter.line.pts += 2;
      off.score += 2;
      session.lastPlayKind = '2pt';
      const passer = maybeAssist();
      const isAndOne = fouled && rng() < 0.5;
      const andOneMade = isAndOne ? shootFreeThrows(rng, shooter, off, 1, calcFtPct(shooterIns, shooterTpt)) : 0;
      awardRunCheck(session, offSide, 2 + andOneMade, clockSec);
      const q4Tag = isBenchQ4CloserActive(shooter, session.quarter) ? ' 🔥[4ºQ]' : '';
      const andOneTag = isAndOne ? (andOneMade ? ' + E A FALTA (3 pts)!' : ' + falta (errou LL)') : '';
      const andOneTagEn = isAndOne ? (andOneMade ? ' + AND-1 (3 pts)!' : ' + foul (missed FT)') : '';
      const paintZone = isZoneThree(shotZone) ? 'paint' : shotZone;
      const canDunk = paintZone === 'paint' && (shooter.player.attrs.phy >= 75 || shooterIns >= 75 || shooter.player.trait === 'Slasher');
      const dunkRoll = ((clockSec * 17 + shooter.line.pts * 31 + off.score * 13 + session.quarter * 7) % 100) / 100;
      const dunkChance = shooter.player.trait === 'Slasher' || shooter.player.attrs.phy >= 84 ? 0.45 : 0.3;
      const isDunk = canDunk && dunkRoll < dunkChance;
      const isAlleyOop = isDunk && Boolean(passer) && ((clockSec + off.score) % 100) < 45;
      const text = isDunk
        ? {
            'pt-BR': isAlleyOop
              ? `💥 PONTE AÉREA! ${passer!.player.name} levanta e ${shooter.player.name} (${off.team.abbr})${q4Tag} ENTERRA COM TUDO${playTag}${andOneTag}!`
              : `💥 CRAVADA MONSTRUOSA de ${shooter.player.name} (${off.team.abbr})${q4Tag}${passer ? ` (ast: ${passer.player.name})` : ''}${playTag}${andOneTag}!`,
            en: isAlleyOop
              ? `💥 ALLEY-OOP! ${passer!.player.name} lobs it up and ${shooter.player.name} (${off.team.abbr})${q4Tag} THROWS IT DOWN${playTag}${andOneTagEn}!`
              : `💥 MONSTER DUNK by ${shooter.player.name} (${off.team.abbr})${q4Tag}${passer ? ` (ast: ${passer.player.name})` : ''}${playTag}${andOneTagEn}!`,
          }
        : {
            'pt-BR': `${shooter.player.name} (${off.team.abbr})${q4Tag} converte de 2${passer ? ` (ast: ${passer.player.name})` : ''}${playTag}${andOneTag}.`,
            en: `${shooter.player.name} (${off.team.abbr})${q4Tag} scores 2${passer ? ` (ast: ${passer.player.name})` : ''}${playTag}${andOneTagEn}.`,
          };
      addEvent(session, { quarter: session.quarter, clockSec, teamId: off.team.id, type: isDunk ? 'DUNK' : '2PT_MAKE', text });
      recordVisual('2pt_make', paintZone, 2 + andOneMade, text, { passerId: passer?.player.id ?? null });
    } else {
      const blocked = rng() < (defender.player.trait === 'RimProtector' ? 0.14 : 0.085);
      session.lastPlayKind = blocked ? 'block' : '2pt';
      const oreb = rng() < 0.24;
      const rebber = pickRebounder(rng, oreb ? off : def, oreb ? offHome : defHome, session.quarter);
      rebber.line.reb++;
      if (blocked) {
        defender.line.blk++;
        session.lastActorId = defender.player.id;
        const text = {
          'pt-BR': `TOCO de ${defender.player.name} (${def.team.abbr}) em ${shooter.player.name}! Rebote de ${rebber.player.name}.`,
          en: `BLOCK by ${defender.player.name} (${def.team.abbr}) on ${shooter.player.name}! Board by ${rebber.player.name}.`,
        };
        addEvent(session, { quarter: session.quarter, clockSec, teamId: def.team.id, type: 'BLOCK', text });
        recordVisual('block', 'paint', 0, text, { rebounderId: rebber.player.id, actorDefenderId: defender.player.id });
      } else {
        const text = {
          'pt-BR': `${shooter.player.name} erra de 2${playTag}. Rebote ${oreb ? 'ofensivo ' : ''}de ${rebber.player.name}.`,
          en: `${shooter.player.name} misses inside${playTag}. ${oreb ? 'Offensive board' : 'Board'} by ${rebber.player.name}.`,
        };
        addEvent(session, { quarter: session.quarter, clockSec, teamId: off.team.id, type: '2PT_MISS', text });
        recordVisual('2pt_miss', isZoneThree(shotZone) ? 'paint' : shotZone, 0, text, { rebounderId: rebber.player.id });
      }
    }
  }
}
