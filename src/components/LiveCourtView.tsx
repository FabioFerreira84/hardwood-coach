import type { Language } from '../types/game';
import type { LiveMatchSession } from '../engine/matchEngine';

interface LiveCourtViewProps {
  session: LiveMatchSession;
  language: Language;
}

const HOME_SPOTS = [
  { x: 16, y: 50 },
  { x: 26, y: 24 },
  { x: 26, y: 76 },
  { x: 38, y: 34 },
  { x: 38, y: 66 },
];

const AWAY_SPOTS = [
  { x: 84, y: 50 },
  { x: 74, y: 24 },
  { x: 74, y: 76 },
  { x: 62, y: 34 },
  { x: 62, y: 66 },
];

export function LiveCourtView({ session, language }: LiveCourtViewProps) {
  const homeOn = session.home.players.filter((p) => p.onCourt).slice(0, 5);
  const awayOn = session.away.players.filter((p) => p.onCourt).slice(0, 5);
  const lastEvent = session.events[session.events.length - 1];

  const isHomeEvent = lastEvent?.teamId === session.home.team.id;
  const isScore =
    lastEvent?.type === '2PT_MAKE' ||
    lastEvent?.type === '3PT_MAKE' ||
    lastEvent?.type === 'BUZZER' ||
    lastEvent?.type === 'FT_MAKE';

  // Ball position reflects last event side (left basket = home defense / away attack, right basket = home attack)
  const ballX = !lastEvent
    ? 50
    : lastEvent.type === 'TIMEOUT' || lastEvent.type === 'QUARTER_END'
    ? 50
    : isHomeEvent
    ? lastEvent.type === '3PT_MAKE' ? 76 : 90
    : lastEvent.type === '3PT_MAKE' ? 24 : 10;

  // Momentum bar (-4..4 per side -> visual shift)
  const momDelta = Math.max(-100, Math.min(100, ((session.home.momentum - session.away.momentum) / 8) * 100));
  const homeBarPct = 50 + momDelta * 0.45;

  return (
    <div className="space-y-2">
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
          {/* Ball pulse */}
          <circle
            cx={ballX}
            cy="23"
            r={isScore ? '3.4' : '1.7'}
            fill={isScore ? 'rgba(245,158,11,0.35)' : '#f97316'}
            stroke="#fbbf24"
            strokeWidth="0.4"
          />
          {isScore && <circle cx={ballX} cy="23" r="1.5" fill="#fbbf24" />}
        </svg>

        {/* Home Players */}
        {homeOn.map((p, i) => {
          const spot = HOME_SPOTS[i] ?? HOME_SPOTS[0];
          return (
            <div
              key={p.player.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            >
              <div
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 flex items-center justify-center font-mono text-[9px] font-bold text-white shadow-md"
                style={{
                  backgroundColor: session.home.team.color,
                  borderColor: p.line.pf >= 4 ? '#ef4444' : session.home.team.accent,
                }}
              >
                {p.player.pos}
              </div>
              <div className="w-7 h-0.5 rounded-full bg-black/70 mt-0.5 overflow-hidden">
                <div
                  className={`h-full ${p.stamina < 40 ? 'bg-red-500' : p.stamina < 65 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                  style={{ width: `${Math.round(p.stamina)}%` }}
                />
              </div>
            </div>
          );
        })}

        {/* Away Players */}
        {awayOn.map((p, i) => {
          const spot = AWAY_SPOTS[i] ?? AWAY_SPOTS[0];
          return (
            <div
              key={p.player.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            >
              <div
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 flex items-center justify-center font-mono text-[9px] font-bold text-white shadow-md"
                style={{
                  backgroundColor: session.away.team.color,
                  borderColor: p.line.pf >= 4 ? '#ef4444' : session.away.team.accent,
                }}
              >
                {p.player.pos}
              </div>
              <div className="w-7 h-0.5 rounded-full bg-black/70 mt-0.5 overflow-hidden">
                <div
                  className={`h-full ${p.stamina < 40 ? 'bg-red-500' : p.stamina < 65 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                  style={{ width: `${Math.round(p.stamina)}%` }}
                />
              </div>
            </div>
          );
        })}

        {/* Last play pill */}
        {lastEvent && (
          <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 max-w-[92%] px-2.5 py-0.5 rounded-full bg-black/85 border border-amber-500/40 text-[10px] text-amber-200 truncate">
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
