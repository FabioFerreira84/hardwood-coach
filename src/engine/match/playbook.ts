import type {
  CustomPlay,
  DefensiveScheme,
  Language,
  PlayActionType,
  PlayZone,
  Position,
  Team,
} from '../../types/game';
import { clamp } from '../../utils/rng';
import type { LivePlayerState } from './types';
export {
  applyQuickLineupPreset,
  buildTimeoutAssistantReport,
  type TimeoutAssistantReport,
} from './timeoutAssistant';

export interface CourtSpot {
  x: number;
  y: number;
}

export interface PlayDiagramVector {
  kind: 'pass' | 'drive' | 'cut' | 'screen';
  from: CourtSpot;
  to: CourtSpot;
}

export interface PlayChoreography {
  initiatorStart: CourtSpot;
  screenSpot: CourtSpot;
  shotSpot: CourtSpot;
  vectors: PlayDiagramVector[];
}

export const DEFAULT_PLAYBOOK: CustomPlay[] = [
  { id: 'play_high_pnr', name: 'Pick & Roll Central', action: 'PnR', initiatorSlot: 'PG', screenerSlot: 'C', targetSlot: 'C', preferredZone: 'paint' },
  { id: 'play_drive_kick', name: '5-Out Drive & Kick', action: 'DriveKick', initiatorSlot: 'PG', screenerSlot: 'PF', targetSlot: 'SG', preferredZone: 'corner3' },
  { id: 'play_floppy_3pt', name: 'Saída Floppy 3PT', action: 'Floppy3PT', initiatorSlot: 'PG', screenerSlot: 'C', targetSlot: 'SF', preferredZone: 'wing3' },
  { id: 'play_post_split', name: 'Post-Up Garrafão', action: 'PostSplit', initiatorSlot: 'SG', screenerSlot: 'PF', targetSlot: 'C', preferredZone: 'paint' },
  { id: 'play_horns_iso', name: 'Horns Clearout (Iso)', action: 'HornsIso', initiatorSlot: 'PG', screenerSlot: 'PF', targetSlot: 'SG', preferredZone: 'top3' },
];

export const PLAY_ACTION_LABELS: Record<PlayActionType, Record<Language, string>> = {
  PnR: { 'pt-BR': 'Pick & Roll (Bloqueio Direto)', en: 'High Pick & Roll' },
  DriveKick: { 'pt-BR': 'Drive & Kick (Infiltra e Abre)', en: 'Drive & Kick 5-Out' },
  Floppy3PT: { 'pt-BR': 'Floppy (Bloqueio Fora da Bola)', en: 'Floppy Off-Ball 3PT' },
  PostSplit: { 'pt-BR': 'Post-Up & Corte Interno', en: 'Low Post & Split Cut' },
  HornsIso: { 'pt-BR': 'Horns Clearout (Isolamento)', en: 'Horns Star Isolation' },
};

export const PLAY_ZONE_LABELS: Record<PlayZone, Record<Language, string>> = {
  paint: { 'pt-BR': 'Garrafão / Aro (2PT)', en: 'Paint / Rim (2PT)' },
  mid: { 'pt-BR': 'Meia-Distância / Elbow (2PT)', en: 'Mid-Range / Elbow (2PT)' },
  top3: { 'pt-BR': 'Topo do Arco (3PT)', en: 'Top of the Key (3PT)' },
  wing3: { 'pt-BR': 'Ala 45° (3PT)', en: 'Wing 45° (3PT)' },
  corner3: { 'pt-BR': 'Zona Morta / Canto (3PT)', en: 'Corner 3 (3PT)' },
};

export function getTeamPlaybook(team: Team): CustomPlay[] {
  const list = team.tactics.playbook;
  if (Array.isArray(list) && list.length > 0) return list;
  return DEFAULT_PLAYBOOK.map((p) => ({ ...p }));
}

export function isZoneThreePoint(zone: PlayZone): boolean {
  return zone === 'top3' || zone === 'wing3' || zone === 'corner3';
}

export const BASE_HALFCOURT_RIGHT: Record<Position, CourtSpot> = {
  PG: { x: 60, y: 50 },
  SG: { x: 69, y: 17 },
  SF: { x: 69, y: 83 },
  PF: { x: 80, y: 27 },
  C:  { x: 82, y: 69 },
};

function mirrorSpot(spot: CourtSpot, attackRight: boolean): CourtSpot {
  return attackRight ? spot : { x: 100 - spot.x, y: spot.y };
}

export function getZoneTargetSpot(zone: PlayZone, targetSlot: Position, attackRight: boolean): CourtSpot {
  const topSide = targetSlot === 'SG' || targetSlot === 'PF';
  let rightSpot: CourtSpot;
  switch (zone) {
    case 'paint': rightSpot = { x: 88.5, y: targetSlot === 'PG' ? 50 : topSide ? 42 : 58 }; break;
    case 'mid': rightSpot = { x: 78.5, y: topSide ? 33 : 67 }; break;
    case 'top3': rightSpot = { x: 66.5, y: 50 }; break;
    case 'wing3': rightSpot = { x: 71.5, y: topSide ? 20 : 80 }; break;
    case 'corner3': rightSpot = { x: 89.5, y: topSide ? 11 : 89 }; break;
  }
  return mirrorSpot(rightSpot, attackRight);
}

export function getPlayChoreography(play: CustomPlay, attackRight = true): PlayChoreography {
  const initBase = mirrorSpot(BASE_HALFCOURT_RIGHT[play.initiatorSlot], attackRight);
  const scrBase = mirrorSpot(BASE_HALFCOURT_RIGHT[play.screenerSlot], attackRight);
  const tgtBase = mirrorSpot(BASE_HALFCOURT_RIGHT[play.targetSlot], attackRight);
  const shotSpot = getZoneTargetSpot(play.preferredZone, play.targetSlot, attackRight);

  let screenRight: CourtSpot;
  if (play.action === 'PnR') {
    screenRight = { x: 66, y: BASE_HALFCOURT_RIGHT[play.initiatorSlot].y + (play.screenerSlot === 'PF' ? -7 : 7) };
  } else if (play.action === 'Floppy3PT') {
    screenRight = { x: 80, y: shotSpot.y < 50 ? 32 : 68 };
  } else if (play.action === 'HornsIso') {
    screenRight = { x: 71, y: 34 };
  } else if (play.action === 'PostSplit') {
    screenRight = { x: 83, y: 52 };
  } else {
    screenRight = { x: 77, y: 48 };
  }
  const screenSpot = mirrorSpot(screenRight, attackRight);
  const driveApex = mirrorSpot({ x: 79, y: 50 }, attackRight);

  const vectors: PlayDiagramVector[] = [];
  if (play.action === 'PnR') {
    vectors.push({ kind: 'screen', from: scrBase, to: screenSpot });
    vectors.push({ kind: 'drive', from: initBase, to: driveApex });
    if (play.targetSlot !== play.initiatorSlot) {
      vectors.push({ kind: 'cut', from: screenSpot, to: shotSpot });
      vectors.push({ kind: 'pass', from: driveApex, to: shotSpot });
    }
  } else if (play.action === 'DriveKick') {
    vectors.push({ kind: 'drive', from: initBase, to: driveApex });
    if (play.targetSlot !== play.initiatorSlot) {
      vectors.push({ kind: 'cut', from: tgtBase, to: shotSpot });
      vectors.push({ kind: 'pass', from: driveApex, to: shotSpot });
    }
  } else if (play.action === 'Floppy3PT') {
    vectors.push({ kind: 'screen', from: scrBase, to: screenSpot });
    vectors.push({ kind: 'cut', from: tgtBase, to: shotSpot });
    if (play.targetSlot !== play.initiatorSlot) vectors.push({ kind: 'pass', from: initBase, to: shotSpot });
  } else if (play.action === 'PostSplit') {
    vectors.push({ kind: 'cut', from: tgtBase, to: shotSpot });
    if (play.initiatorSlot !== play.targetSlot) vectors.push({ kind: 'pass', from: initBase, to: shotSpot });
    vectors.push({ kind: 'screen', from: scrBase, to: screenSpot });
  } else {
    vectors.push({ kind: 'screen', from: scrBase, to: screenSpot });
    if (play.initiatorSlot !== play.targetSlot) vectors.push({ kind: 'pass', from: initBase, to: tgtBase });
    vectors.push({ kind: 'drive', from: tgtBase, to: shotSpot });
  }

  return { initiatorStart: initBase, screenSpot, shotSpot, vectors };
}

export interface PlayExecutionModifiers {
  fitScore: number;
  twoPctBonus: number;
  threePctBonus: number;
  tovBonus: number;
  forceThree: boolean | null;
}

export function evaluatePlayExecution(
  play: CustomPlay,
  onCourt: LivePlayerState[],
  defScheme: DefensiveScheme,
  isAto: boolean,
): PlayExecutionModifiers {
  const initiator = onCourt.find((p) => p.slotPos === play.initiatorSlot) ?? onCourt[0];
  const screener = onCourt.find((p) => p.slotPos === play.screenerSlot) ?? onCourt[0];
  const target = onCourt.find((p) => p.slotPos === play.targetSlot) ?? initiator;

  if (!initiator || !target) {
    return { fitScore: 50, twoPctBonus: 0, threePctBonus: 0, tovBonus: 0, forceThree: null };
  }

  const ply = initiator.player.attrs.ply;
  const scrPhy = screener ? screener.player.attrs.phy * 0.6 + screener.player.attrs.ins * 0.4 : 70;
  const tgtShoot = isZoneThreePoint(play.preferredZone) ? target.player.attrs.tpt : target.player.attrs.ins;

  let rawFit = ply * 0.35 + scrPhy * 0.2 + tgtShoot * 0.45;
  let twoPctBonus = 0;
  let threePctBonus = 0;
  let tovBonus = 0;

  if (play.action === 'PnR') {
    twoPctBonus += (ply + target.player.attrs.ins - 144) * 0.00045;
    if (defScheme === 'Drop') {
      if (isZoneThreePoint(play.preferredZone)) threePctBonus += 0.028;
      else twoPctBonus -= 0.015;
    } else if (defScheme === 'Switch') twoPctBonus += 0.018;
  } else if (play.action === 'DriveKick') {
    threePctBonus += (ply + target.player.attrs.tpt - 144) * 0.0005;
    if (defScheme === 'Zone' || defScheme === 'Drop') {
      threePctBonus += 0.026;
      rawFit += 6;
    }
  } else if (play.action === 'Floppy3PT') {
    threePctBonus += (scrPhy + target.player.attrs.tpt - 144) * 0.00052;
    tovBonus -= 0.012;
    threePctBonus += defScheme === 'Switch' ? -0.016 : 0.018;
  } else if (play.action === 'PostSplit') {
    twoPctBonus += (target.player.attrs.ins + target.player.attrs.reb - 144) * 0.0005;
    if (defScheme === 'Switch') {
      twoPctBonus += 0.03;
      rawFit += 7;
    } else if (defScheme === 'Zone') twoPctBonus -= 0.018;
  } else {
    const starBonus = (target.player.ovr - 75) * 0.0018;
    twoPctBonus += starBonus;
    threePctBonus += starBonus * 0.8;
    tovBonus += 0.008;
  }

  if (isAto) {
    twoPctBonus += 0.055;
    threePctBonus += 0.048;
    tovBonus -= 0.035;
    rawFit += 10;
  }

  return {
    fitScore: Math.round(clamp((rawFit - 48) * 2.1, 25, 99)),
    twoPctBonus: clamp(twoPctBonus, -0.04, 0.11),
    threePctBonus: clamp(threePctBonus, -0.04, 0.1),
    tovBonus: clamp(tovBonus, -0.05, 0.03),
    forceThree: isZoneThreePoint(play.preferredZone),
  };
}
