import type { Position } from '../../types/game';
import type { LiveMatchSession, LivePlayerState } from '../../engine/matchEngine';

export interface Spot {
  x: number; // 0..200 SVG court X
  y: number; // 0..94 SVG court Y
}

const HOME_TIPOFF: Record<Position, Spot> = {
  C:  { x: 88, y: 47 },
  PF: { x: 74, y: 30 },
  SF: { x: 74, y: 64 },
  SG: { x: 52, y: 23 },
  PG: { x: 46, y: 71 },
};

const AWAY_TIPOFF: Record<Position, Spot> = {
  C:  { x: 112, y: 47 },
  PF: { x: 126, y: 30 },
  SF: { x: 126, y: 64 },
  SG: { x: 148, y: 23 },
  PG: { x: 154, y: 71 },
};

const HOME_OFF_BASE: Record<Position, Spot> = {
  PG: { x: 120, y: 47 },
  SG: { x: 136, y: 16 },
  SF: { x: 136, y: 78 },
  PF: { x: 156, y: 27 },
  C:  { x: 161, y: 66 },
};

const AWAY_OFF_BASE: Record<Position, Spot> = {
  PG: { x: 80, y: 47 },
  SG: { x: 64, y: 16 },
  SF: { x: 64, y: 78 },
  PF: { x: 44, y: 27 },
  C:  { x: 39, y: 66 },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function lerpSpot(a: Spot, b: Spot, t: number): Spot {
  const e = easeOutCubic(t);
  return { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) };
}

export function toSvgSpot(pctSpot: { x: number; y: number }): Spot {
  return {
    x: Math.max(11, Math.min(189, pctSpot.x * 2)),
    y: Math.max(10, Math.min(84, (pctSpot.y / 100) * 94)),
  };
}

export interface ComputedCourtFrame {
  playerSpots: Map<string, Spot>;
  ballGround: Spot;
  ballLift: number;
  ballRenderY: number;
  carrierId: string | null;
  passLine: { from: Spot; to: Spot } | null;
  hoopX: number;
  hoopY: number;
}

export function computeCourtFrame(
  session: LiveMatchSession,
  homeOn: LivePlayerState[],
  awayOn: LivePlayerState[],
  progress: number,
  isDeadBall: boolean,
): ComputedCourtFrame {
  const lp = session.lastPossession;
  const offSide = lp?.offSide ?? session.possessionSide;
  const homeHasBall = offSide === 'home';
  const hoopX = homeHasBall ? 189.6 : 10.4;
  const hoopY = 47;

  const playerSpots = new Map<string, Spot>();
  const offPlayers = homeHasBall ? homeOn : awayOn;
  const defPlayers = homeHasBall ? awayOn : homeOn;
  const offBaseMap = homeHasBall ? HOME_OFF_BASE : AWAY_OFF_BASE;

  if (isDeadBall || !lp) {
    for (const p of homeOn) playerSpots.set(p.player.id, HOME_TIPOFF[p.slotPos]);
    for (const p of awayOn) playerSpots.set(p.player.id, AWAY_TIPOFF[p.slotPos]);
  } else {
    const shotSvg = toSvgSpot(lp.shotSpot);
    const screenSvg = lp.screenSpot ? toSvgSpot(lp.screenSpot) : null;
    const ftSpot: Spot = { x: homeHasBall ? 166 : 34, y: 47 };

    for (const p of offPlayers) {
      const base = offBaseMap[p.slotPos];
      const entrySpot: Spot = {
        x: homeHasBall ? Math.max(96, base.x - 22) : Math.min(104, base.x + 22),
        y: base.y,
      };
      let spot = progress < 0.26 ? lerpSpot(entrySpot, base, progress / 0.26) : base;

      if (lp.outcome === 'ft' && p.player.id === lp.shooterId) {
        spot = lerpSpot(base, ftSpot, Math.min(1, progress / 0.35));
      } else if (p.player.id === lp.screenerId && screenSvg && p.player.id !== lp.shooterId) {
        spot = progress < 0.38 ? lerpSpot(base, screenSvg, progress / 0.38) : screenSvg;
      } else if (p.player.id === lp.shooterId) {
        if (progress >= 0.24 && progress < 0.58) {
          spot = lerpSpot(base, shotSvg, (progress - 0.24) / 0.34);
        } else if (progress >= 0.58) {
          const jump = progress < 0.78 ? Math.sin(((progress - 0.58) / 0.2) * Math.PI) * 2.1 : 0;
          spot = { x: shotSvg.x, y: shotSvg.y - jump };
        }
      } else if (p.player.id === lp.rebounderId && (lp.outcome === '2pt_miss' || lp.outcome === '3pt_miss') && progress > 0.72) {
        const crashSpot: Spot = { x: homeHasBall ? 177 : 23, y: base.y < 47 ? 38 : 56 };
        spot = lerpSpot(base, crashSpot, (progress - 0.72) / 0.28);
      }
      playerSpots.set(p.player.id, spot);
    }

    const rimCushionX = homeHasBall ? 8.2 : -8.2;
    for (const d of defPlayers) {
      const matchOff = offPlayers.find((o) => o.slotPos === d.slotPos) ?? offPlayers[0];
      const matchSpot = (matchOff && playerSpots.get(matchOff.player.id)) ?? { x: 100, y: 47 };
      let defSpot: Spot = {
        x: Math.max(12, Math.min(188, lerp(matchSpot.x + rimCushionX, hoopX, 0.16))),
        y: Math.max(11, Math.min(83, lerp(matchSpot.y, hoopY, 0.14))),
      };

      if (lp.doubleTeamedId && matchOff?.player.id !== lp.doubleTeamedId && d.slotPos === 'PF') {
        const starSpot = playerSpots.get(lp.doubleTeamedId);
        if (starSpot) defSpot = lerpSpot(defSpot, { x: starSpot.x + rimCushionX * 0.65, y: starSpot.y + 5.5 }, 0.62);
      }

      if (d.player.id === lp.defenderId && (lp.outcome === 'steal' || lp.outcome === 'block') && progress >= 0.48) {
        const target = playerSpots.get(lp.shooterId) ?? matchSpot;
        defSpot = lerpSpot(defSpot, { x: target.x + rimCushionX * 0.42, y: target.y - 1.5 }, (progress - 0.48) / 0.25);
      } else if (d.player.id === lp.rebounderId && (lp.outcome === '2pt_miss' || lp.outcome === '3pt_miss') && progress > 0.72) {
        const boardSpot: Spot = { x: homeHasBall ? 180 : 20, y: defSpot.y < 47 ? 40 : 54 };
        defSpot = lerpSpot(defSpot, boardSpot, (progress - 0.72) / 0.28);
      }
      playerSpots.set(d.player.id, defSpot);
    }
  }

  let ballGround: Spot = { x: 100, y: 47 };
  let ballLift = 0;
  let carrierId: string | null = null;
  let passLine: { from: Spot; to: Spot } | null = null;

  if (!isDeadBall && lp) {
    const initSpot = playerSpots.get(lp.initiatorId) ?? { x: homeHasBall ? 120 : 80, y: 47 };
    const shootSpot = playerSpots.get(lp.shooterId) ?? toSvgSpot(lp.shotSpot);
    const defSpot = playerSpots.get(lp.defenderId) ?? shootSpot;
    const rebSpot = (lp.rebounderId ? playerSpots.get(lp.rebounderId) : null) ?? { x: homeHasBall ? 176 : 24, y: 52 };
    const handOffsetX = homeHasBall ? 4.4 : -4.4;
    const handOffsetY = 2.4;
    const hasPass = lp.initiatorId !== lp.shooterId;

    if (progress < 0.28) {
      carrierId = lp.initiatorId;
      ballGround = { x: initSpot.x + handOffsetX, y: initSpot.y + handOffsetY };
      ballLift = Math.abs(Math.sin(progress * Math.PI * 14)) * 2.2;
    } else if (progress < 0.56) {
      const t2 = (progress - 0.28) / 0.28;
      const fromHand = { x: initSpot.x + handOffsetX, y: initSpot.y + handOffsetY };
      const toHand = { x: shootSpot.x + handOffsetX, y: shootSpot.y + handOffsetY };

      if ((lp.outcome === 'steal' || lp.outcome === 'tov') && t2 > 0.55) {
        const st = (t2 - 0.55) / 0.45;
        const interceptTarget =
          lp.outcome === 'steal'
            ? { x: defSpot.x - handOffsetX * 0.8, y: defSpot.y + 2 }
            : { x: shootSpot.x, y: shootSpot.y < 47 ? 6 : 88 };
        ballGround = lerpSpot(toHand, interceptTarget, st);
        ballLift = 1.2 * (1 - st);
        carrierId = lp.outcome === 'steal' ? lp.defenderId : null;
      } else if (hasPass) {
        ballGround = lerpSpot(fromHand, toHand, t2);
        ballLift = Math.sin(t2 * Math.PI) * 4.2;
        passLine = { from: fromHand, to: ballGround };
        carrierId = t2 > 0.85 ? lp.shooterId : lp.initiatorId;
      } else {
        carrierId = lp.shooterId;
        ballGround = toHand;
        ballLift = Math.abs(Math.sin(t2 * Math.PI * 6)) * 2.2;
      }
    } else if (progress < 0.86) {
      const t3 = (progress - 0.56) / 0.3;
      if (lp.outcome === 'steal') {
        carrierId = lp.defenderId;
        ballGround = { x: defSpot.x - handOffsetX * 0.8, y: defSpot.y + 2 };
      } else if (lp.outcome === 'tov') {
        ballGround = { x: shootSpot.x, y: shootSpot.y < 47 ? 6 : 88 };
      } else if (lp.outcome === 'block') {
        const apex = lerpSpot(shootSpot, { x: hoopX, y: hoopY }, 0.32);
        if (t3 < 0.35) {
          ballGround = lerpSpot(shootSpot, apex, t3 / 0.35);
          ballLift = (t3 / 0.35) * 8;
        } else {
          const bt = (t3 - 0.35) / 0.65;
          ballGround = lerpSpot(apex, rebSpot, bt);
          ballLift = Math.max(0.5, (1 - bt) * 8);
          carrierId = bt > 0.8 ? lp.rebounderId : lp.defenderId;
        }
      } else {
        const isThree = lp.outcome === '3pt_make' || lp.outcome === '3pt_miss';
        const releaseSpot = lp.outcome === 'ft' ? { x: homeHasBall ? 166 : 34, y: 47 } : shootSpot;
        ballGround = { x: lerp(releaseSpot.x, hoopX, t3), y: lerp(releaseSpot.y, hoopY, t3) };
        const peak = isThree ? 17.5 : lp.outcome === 'ft' ? 11.5 : 12.5;
        ballLift = Math.sin(t3 * Math.PI) * peak + (1 - t3) * 2.2 + t3 * 2.5;
      }
    } else {
      const t4 = (progress - 0.86) / 0.14;
      if (lp.outcome === '2pt_make' || lp.outcome === '3pt_make' || (lp.outcome === 'ft' && lp.points > 0)) {
        ballGround = { x: hoopX, y: hoopY + t4 * 2.8 };
        ballLift = Math.max(0, (1 - t4) * 2.6);
      } else if (lp.outcome === '2pt_miss' || lp.outcome === '3pt_miss' || lp.outcome === 'ft') {
        ballGround = lerpSpot({ x: hoopX, y: hoopY }, rebSpot, t4);
        ballLift = Math.sin(t4 * Math.PI) * 5.5;
        carrierId = t4 > 0.7 ? lp.rebounderId : null;
      } else if (lp.outcome === 'steal') {
        carrierId = lp.defenderId;
        ballGround = { x: defSpot.x - handOffsetX * 0.8, y: defSpot.y + 2 };
      } else if (lp.outcome === 'block') {
        carrierId = lp.rebounderId;
        ballGround = rebSpot;
      } else {
        ballGround = { x: shootSpot.x, y: shootSpot.y < 47 ? 6 : 88 };
      }
    }
  }

  return {
    playerSpots,
    ballGround,
    ballLift,
    ballRenderY: Math.max(4, ballGround.y - ballLift),
    carrierId,
    passLine,
    hoopX,
    hoopY,
  };
}
