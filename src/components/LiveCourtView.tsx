import { useEffect, useState } from 'react';
import type { Language, Position } from '../types/game';
import type { LiveMatchSession, LivePlayerState } from '../engine/matchEngine';

interface LiveCourtViewProps {
  session: LiveMatchSession;
  language: Language;
}

interface Spot {
  x: number;
  y: number;
}

// Tip-off / dead-ball formation: teams clearly separated on each side of half court
const HOME_TIPOFF_SPOTS: Record<Position, Spot> = {
  C:  { x: 44, y: 50 },
  PF: { x: 37, y: 32 },
  SF: { x: 37, y: 68 },
  SG: { x: 26, y: 24 },
  PG: { x: 23, y: 76 },
};

const AWAY_TIPOFF_SPOTS: Record<Position, Spot> = {
  C:  { x: 56, y: 50 },
  PF: { x: 63, y: 32 },
  SF: { x: 63, y: 68 },
  SG: { x: 74, y: 24 },
  PG: { x: 77, y: 76 },
};

// Half-court offensive/defensive sets with guaranteed horizontal spacing (never overlapping!)
const HOME_OFF_SPOTS: Record<Position, Spot> = {
  PG: { x: 58, y: 50 },
  SG: { x: 66, y: 17 },
  SF: { x: 66, y: 83 },
  PF: { x: 77, y: 27 },
  C:  { x: 79, y: 69 },
};

const AWAY_DEF_SPOTS: Record<Position, Spot> = {
  PG: { x: 67, y: 50 },
  SG: { x: 75, y: 21 },
  SF: { x: 75, y: 79 },
  PF: { x: 86, y: 31 },
  C:  { x: 88, y: 65 },
};

const AWAY_OFF_SPOTS: Record<Position, Spot> = {
  PG: { x: 42, y: 50 },
  SG: { x: 34, y: 17 },
  SF: { x: 34, y: 83 },
  PF: { x: 23, y: 27 },
  C:  { x: 21, y: 69 },
};

const HOME_DEF_SPOTS: Record<Position, Spot> = {
  PG: { x: 33, y: 50 },
  SG: { x: 25, y: 21 },
  SF: { x: 25, y: 79 },
  PF: { x: 14, y: 31 },
  C:  { x: 12, y: 65 },
};

const SLOT_PHASE: Record<Position, number> = { PG: 0, SG: 1.4, SF: 2.8, PF: 4.1, C: 5.2 };

function getAnimatedSpot(
  base: Spot,
  slot: Position,
  possIndex: number,
  isOffense: boolean,
  isActor: boolean,
  playKind: LiveMatchSession['lastPlayKind'],
  livePhase: number,
  isDeadBall: boolean,
): Spot {
  if (isDeadBall) return base;

  const phase = possIndex % 4;
  const wobbleX = phase === 1 ? 2.2 : phase === 2 ? -1.8 : phase === 3 ? 1.2 : 0;
  const wobbleY = phase === 1 ? -3.0 : phase === 2 ? 3.2 : phase === 3 ? -1.5 : 1.5;

  // Continuous subtle player motion between events
  const driftX = Math.sin(livePhase * 1.6 + SLOT_PHASE[slot]) * (isOffense ? 1.8 : 1.1);
  const driftY = Math.cos(livePhase * 1.3 + SLOT_PHASE[slot]) * (isOffense ? 2.6 : 1.6);

  let x = base.x + (isOffense ? wobbleX : wobbleX * 0.45) + driftX;
  let y = base.y + (isOffense ? wobbleY : wobbleY * 0.45) + driftY;

  if (isActor && isOffense) {
    if (playKind === '2pt' || playKind === 'block' || playKind === 'foul') {
      x = base.x > 50 ? Math.min(89, base.x + 5) : Math.max(11, base.x - 5);
      y = 50 + (slot === 'PF' || slot === 'SG' ? -7 : slot === 'C' || slot === 'SF' ? 7 : 0);
    } else if (playKind === '3pt') {
      x = base.x > 50 ? 69 : 31;
    }
  }

  return {
    x: Math.max(6, Math.min(94, x)),
    y: Math.max(13, Math.min(87, y)),
  };
}

function getBallSpot(
  session: LiveMatchSession,
  homePositions: Map<string, Spot>,
  awayPositions: Map<string, Spot>,
): Spot {
  const lastEvent = session.events[session.events.length - 1];
  if (!lastEvent || session.lastPlayKind === 'idle' || session.lastPlayKind === 'timeout' || session.lastPlayKind === 'end') {
    return { x: 50, y: 50 };
  }

  const isScore =
    lastEvent.type === '2PT_MAKE' ||
    lastEvent.type === '3PT_MAKE' ||
    lastEvent.type === 'BUZZER' ||
    lastEvent.type === 'FT_MAKE';

  const isHomeTeamEvent = lastEvent.teamId === session.home.team.id;
  if (isScore) {
    return { x: isHomeTeamEvent ? 93.5 : 6.5, y: 50 };
  }

  if (session.lastActorId) {
    const actorSpot = homePositions.get(session.lastActorId) ?? awayPositions.get(session.lastActorId);
    if (actorSpot) return actorSpot;
  }

  return { x: session.possessionSide === 'home' ? 76 : 24, y: 50 };
}

function renderPlayerDot(
  p: LivePlayerState,
  spot: Spot,
  color: string,
  borderColor: string,
  isActor: boolean,
  quarter: number,
  isAway: boolean,
) {
  const q4Hot = quarter >= 4 && p.player.trait === 'Q4Closer' && !p.startedGame;
  const outOfPos = p.slotPos !== p.player.pos;
  return (
    <div
      key={p.player.id}
      className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none court-smooth"
      style={{
        left: `${spot.x}%`,
        top: `${spot.y}%`,
        transition: 'left 320ms cubic-bezier(0.22, 1, 0.36, 1), top 320ms cubic-bezier(0.22, 1, 0.36, 1)',
        zIndex: isActor ? 25 : isAway ? 12 : 14,
      }}
    >
      {q4Hot && (
        <span className="mb-0.5 px-1 rounded bg-amber-500 text-black font-mono text-[7px] font-extrabold leading-tight shadow">
          4Q
        </span>
      )}
      <div
        className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 flex items-center justify-center font-mono text-[9px] font-bold text-white shadow-md transition-transform duration-300 ${
          isActor ? 'scale-115 court-actor-pulse' : ''
        }`}
        style={{
          backgroundColor: color,
          borderColor: p.line.pf >= 4 ? '#ef4444' : q4Hot ? '#fbbf24' : borderColor,
          boxShadow: isAway ? '0 0 0 1px rgba(255,255,255,0.45)' : '0 0 0 1px rgba(0,0,0,0.6)',
        }}
        title={`${p.player.name} (${p.player.pos} → ${p.slotPos})`}
      >
        {p.slotPos}
      </div>
      <div className="w-7 h-0.5 rounded-full bg-black/70 mt-0.5 overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${p.stamina < 40 ? 'bg-red-500' : p.stamina < 65 ? 'bg-amber-400' : 'bg-emerald-400'}`}
          style={{ width: `${Math.round(p.stamina)}%` }}
        />
      </div>
      <span className="text-[7px] font-mono text-zinc-100 bg-black/75 px-1 rounded leading-tight mt-0.5 whitespace-nowrap hidden sm:block">
        {p.player.name.split(' ').slice(-1)[0]}
      </span>
      {outOfPos && (
        <span className="text-[7px] font-mono text-amber-300/90 leading-none">{p.player.pos}</span>
      )}
    </div>
  );
}

export function LiveCourtView({ session, language }: LiveCourtViewProps) {
  const [livePhase, setLivePhase] = useState(0);
  const homeOn = session.home.players.filter((p) => p.onCourt).slice(0, 5);
  const awayOn = session.away.players.filter((p) => p.onCourt).slice(0, 5);
  const lastEvent = session.events[session.events.length - 1];
  const homeHasBall = session.possessionSide === 'home';
  const isDeadBall =
    session.finished ||
    session.lastPlayKind === 'idle' ||
    session.lastPlayKind === 'end' ||
    session.lastPlayKind === 'timeout';

  useEffect(() => {
    if (isDeadBall || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setLivePhase((p) => p + 0.35);
    }, 220);
    return () => window.clearInterval(id);
  }, [isDeadBall]);

  const activeQ4Closer = [...homeOn, ...awayOn].find(
    (p) => session.quarter >= 4 && p.player.trait === 'Q4Closer' && !p.startedGame,
  );

  const isScore =
    lastEvent?.type === '2PT_MAKE' ||
    lastEvent?.type === '3PT_MAKE' ||
    lastEvent?.type === 'BUZZER' ||
    lastEvent?.type === 'FT_MAKE';

  const homePositions = new Map<string, Spot>();
  for (const p of homeOn) {
    const base = isDeadBall
      ? HOME_TIPOFF_SPOTS[p.slotPos]
      : homeHasBall
      ? HOME_OFF_SPOTS[p.slotPos]
      : HOME_DEF_SPOTS[p.slotPos];
    homePositions.set(
      p.player.id,
      getAnimatedSpot(
        base,
        p.slotPos,
        session.quarterPossIndex,
        homeHasBall,
        session.lastActorId === p.player.id,
        session.lastPlayKind,
        livePhase,
        isDeadBall,
      ),
    );
  }

  const awayPositions = new Map<string, Spot>();
  for (const p of awayOn) {
    const base = isDeadBall
      ? AWAY_TIPOFF_SPOTS[p.slotPos]
      : homeHasBall
      ? AWAY_DEF_SPOTS[p.slotPos]
      : AWAY_OFF_SPOTS[p.slotPos];
    awayPositions.set(
      p.player.id,
      getAnimatedSpot(
        base,
        p.slotPos,
        session.quarterPossIndex,
        !homeHasBall,
        session.lastActorId === p.player.id,
        session.lastPlayKind,
        livePhase,
        isDeadBall,
      ),
    );
  }

  const ball = getBallSpot(session, homePositions, awayPositions);

  // Momentum bar (-4..4 per side -> visual shift)
  const momDelta = Math.max(-100, Math.min(100, ((session.home.momentum - session.away.momentum) / 8) * 100));
  const homeBarPct = 50 + momDelta * 0.45;

  return (
    <div
      className="space-y-2"
      role="region"
      aria-label={
        language === 'pt-BR'
          ? `Quadra ao vivo: ${session.home.team.abbr} ${session.home.score} a ${session.away.score} ${session.away.team.abbr}. Posse: ${homeHasBall ? session.home.team.abbr : session.away.team.abbr}.${lastEvent ? ` Último lance: ${lastEvent.text[language]}` : ''}`
          : `Live court: ${session.home.team.abbr} ${session.home.score} to ${session.away.score} ${session.away.team.abbr}. Possession: ${homeHasBall ? session.home.team.abbr : session.away.team.abbr}.${lastEvent ? ` Last play: ${lastEvent.text[language]}` : ''}`
      }
    >
      {/* Full horizontal Dark Arena Court */}
      <div className="relative w-full aspect-[2.15/1] rounded-xl overflow-hidden border border-[#2a3345] bg-[#16120c]">
        <svg viewBox="0 0 100 46" className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
          <rect x="0" y="0" width="100" height="46" fill="#17130d" />
          {[6, 12, 18, 24, 30, 36, 42].map((y) => (
            <line key={y} x1="0" y1={y} x2="100" y2={y} stroke="rgba(217,119,6,0.06)" strokeWidth="0.3" />
          ))}
          {/* Outer boundary & half-court */}
          <rect x="2" y="2" width="96" height="42" fill="none" stroke="rgba(245,158,11,0.38)" strokeWidth="0.5" />
          <line x1="50" y1="2" x2="50" y2="44" stroke="rgba(245,158,11,0.32)" strokeWidth="0.45" />
          <circle cx="50" cy="23" r="6" fill="none" stroke="rgba(245,158,11,0.32)" strokeWidth="0.45" />
          {/* Left paint & 3pt */}
          <rect x="2" y="15" width="14" height="16" fill="rgba(217,119,6,0.12)" stroke="rgba(245,158,11,0.4)" strokeWidth="0.45" />
          <path d="M 2 7 L 10 7 A 18 16 0 0 1 10 39 L 2 39" fill="none" stroke="rgba(245,158,11,0.42)" strokeWidth="0.45" />
          <circle cx="5.2" cy="23" r="1.1" fill="none" stroke="#f59e0b" strokeWidth="0.55" />
          {/* Right paint & 3pt */}
          <rect x="84" y="15" width="14" height="16" fill="rgba(217,119,6,0.12)" stroke="rgba(245,158,11,0.4)" strokeWidth="0.45" />
          <path d="M 98 7 L 90 7 A 18 16 0 0 0 90 39 L 98 39" fill="none" stroke="rgba(245,158,11,0.42)" strokeWidth="0.45" />
          <circle cx="94.8" cy="23" r="1.1" fill="none" stroke="#f59e0b" strokeWidth="0.55" />
        </svg>

        {/* Home & Away Players (animated by real slot position) */}
        {homeOn.map((p) =>
          renderPlayerDot(
            p,
            homePositions.get(p.player.id) ?? HOME_TIPOFF_SPOTS.PG,
            session.home.team.color,
            session.home.team.accent,
            session.lastActorId === p.player.id,
            session.quarter,
            false,
          ),
        )}
        {awayOn.map((p) =>
          renderPlayerDot(
            p,
            awayPositions.get(p.player.id) ?? AWAY_TIPOFF_SPOTS.PG,
            session.away.team.color,
            '#f8fafc',
            session.lastActorId === p.player.id,
            session.quarter,
            true,
          ),
        )}

        {/* Animated Basketball */}
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-30 court-smooth"
          style={{
            left: `${ball.x}%`,
            top: `${ball.y}%`,
            transition: 'left 380ms cubic-bezier(0.22, 1, 0.36, 1), top 380ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {isScore && (
            <div
              key={`${session.events.length}-ring`}
              className="absolute left-1/2 top-1/2 w-6 h-6 rounded-full border-2 border-amber-400 court-ring-pop"
            />
          )}
          <div className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-orange-500 border border-amber-200 shadow-[0_0_8px_rgba(245,158,11,0.85)]" />
        </div>

        {/* Q4 Closer active banner */}
        {activeQ4Closer && !session.finished && (
          <div className="absolute top-1.5 right-2 px-2 py-0.5 rounded-full bg-amber-500/90 text-black font-mono text-[9px] font-extrabold shadow z-30">
            {language === 'pt-BR'
              ? `4ºQ: ${activeQ4Closer.player.name.split(' ').slice(-1)[0]}`
              : `Q4: ${activeQ4Closer.player.name.split(' ').slice(-1)[0]}`}
          </div>
        )}

        {/* Last play pill */}
        {lastEvent && (
          <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 max-w-[92%] px-2.5 py-0.5 rounded-full bg-black/85 border border-amber-500/40 text-[10px] text-amber-200 truncate z-30">
            {lastEvent.text[language]}
          </div>
        )}
      </div>

      {/* Momentum Bar */}
      <div className="flex items-center gap-2 text-[10px] font-mono">
        <span className="text-zinc-400 w-9">{session.home.team.abbr}</span>
        <div className="flex-1 h-1.5 rounded-full bg-[#1a202d] overflow-hidden flex">
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${homeBarPct}%`, backgroundColor: session.home.team.color }}
          />
          <div
            className="h-full flex-1 transition-all duration-300"
            style={{ backgroundColor: session.away.team.color }}
          />
        </div>
        <span className="text-zinc-400 w-9 text-right">{session.away.team.abbr}</span>
      </div>
    </div>
  );
}
