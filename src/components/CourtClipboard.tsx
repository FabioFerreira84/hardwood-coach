import { Pencil } from 'lucide-react';
import type { Language, Player, Position } from '../types/game';
import { pickStartingLineup } from '../engine/match/lineup';

interface CourtClipboardProps {
  roster: Player[];
  activePlayName?: string | null;
  language: Language;
  onSelectPlayer: (player: Player) => void;
  onOpenPlayDesigner?: () => void;
}

const SLOT_COORDS: Record<Position, { x: number; y: number }> = {
  PG: { x: 50, y: 54 },
  SG: { x: 20, y: 42 },
  SF: { x: 80, y: 40 },
  PF: { x: 27, y: 21 },
  C:  { x: 60, y: 17 },
};

export function CourtClipboard({
  roster,
  activePlayName,
  language,
  onSelectPlayer,
  onOpenPlayDesigner,
}: CourtClipboardProps) {
  // Single source of truth with matchEngine: excludes injured & G-League players!
  const available = roster.filter((p) => (p.injuryGamesLeft ?? 0) <= 0 && !p.inGLeague);
  const healthy = roster.filter((p) => (p.injuryGamesLeft ?? 0) <= 0);
  const pool = available.length >= 5 ? available : healthy.length >= 5 ? healthy : roster;
  const sorted = [...pool].sort((a, b) => {
    const scoreA = a.targetMinutes * 0.5 + a.ovr * 0.5 - a.fatigue * 0.25;
    const scoreB = b.targetMinutes * 0.5 + b.ovr * 0.5 - b.fatigue * 0.25;
    return scoreB - scoreA;
  });
  const five = pickStartingLineup(sorted);

  return (
    <div className="led-panel rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-amber-400">
            {language === 'pt-BR' ? 'Quinteto Titular Real • Prancheta' : 'Active Starting Five • Clipboard'}
          </div>
          <div className="text-[11px] text-zinc-400 mt-0.5">
            {activePlayName
              ? language === 'pt-BR'
                ? `Jogada principal ativa: ${activePlayName}`
                : `Primary set play: ${activePlayName}`
              : language === 'pt-BR'
              ? 'Ataque em Fluxo Livre (clique na Prancheta para desenhar jogadas)'
              : 'Free-Flow Offense (open Play Designer to draw custom plays)'}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onOpenPlayDesigner && (
            <button
              onClick={onOpenPlayDesigner}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center gap-1.5 shadow"
            >
              <Pencil className="w-3.5 h-3.5" />
              {language === 'pt-BR' ? 'Desenhar Jogadas' : 'Play Designer'}
            </button>
          )}
        </div>
      </div>

      <div className="relative w-full aspect-[16/10] max-w-xl mx-auto rounded-xl overflow-hidden border border-[#2a3345] bg-[#13110e]">
        <svg viewBox="0 0 100 68" className="w-full h-full block select-none">
          <rect x="0" y="0" width="100" height="68" fill="#17130d" />
          {[8, 16, 24, 32, 40, 48, 56].map((y) => (
            <line key={y} x1="0" y1={y} x2="100" y2={y} stroke="rgba(217,119,6,0.06)" strokeWidth="0.4" />
          ))}
          <rect x="3" y="3" width="94" height="62" fill="none" stroke="rgba(245,158,11,0.35)" strokeWidth="0.6" />
          <rect x="36" y="3" width="28" height="26" fill="rgba(217,119,6,0.12)" stroke="rgba(245,158,11,0.45)" strokeWidth="0.6" />
          <circle cx="50" cy="29" r="9.5" fill="none" stroke="rgba(245,158,11,0.35)" strokeWidth="0.5" />
          <path d="M 14 3 L 14 22 A 36 33 0 0 0 86 22 L 86 3" fill="none" stroke="rgba(245,158,11,0.45)" strokeWidth="0.65" />
          <circle cx="50" cy="7.5" r="1.8" fill="none" stroke="#f59e0b" strokeWidth="0.7" />
          <line x1="45" y1="5.2" x2="55" y2="5.2" stroke="rgba(255,255,255,0.6)" strokeWidth="0.7" />

          {five.map(({ slot, player }) => {
            const coord = SLOT_COORDS[slot];
            const lastName = player.name.split(' ').slice(-1)[0];
            return (
              <g
                key={slot}
                onClick={() => onSelectPlayer(player)}
                className="cursor-pointer"
              >
                <circle cx={coord.x} cy={coord.y} r="5.2" fill="#0b0e14" stroke="#f59e0b" strokeWidth="0.85" />
                <text
                  x={coord.x}
                  y={coord.y - 1}
                  textAnchor="middle"
                  fill="#fbbf24"
                  fontSize="2.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {slot}
                </text>
                <text
                  x={coord.x}
                  y={coord.y + 2.5}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="3.4"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="800"
                >
                  {player.ovr}
                </text>
                <rect x={coord.x - 9.5} y={coord.y + 6} width="19" height="4" rx="1" fill="rgba(5,7,12,0.88)" stroke="#2d384d" strokeWidth="0.35" />
                <text
                  x={coord.x}
                  y={coord.y + 8.8}
                  textAnchor="middle"
                  fill="#f4f4f5"
                  fontSize="2.7"
                  fontFamily="Inter, sans-serif"
                  fontWeight="700"
                >
                  {lastName.slice(0, 10)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
