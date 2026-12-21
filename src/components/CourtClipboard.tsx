import type { Language, Player, Position } from '../types/game';

interface CourtClipboardProps {
  roster: Player[];
  language: Language;
  onSelectPlayer: (player: Player) => void;
}

const SLOT_COORDS: Record<Position, { x: number; y: number }> = {
  PG: { x: 50, y: 78 },
  SG: { x: 20, y: 63 },
  SF: { x: 80, y: 60 },
  PF: { x: 26, y: 31 },
  C:  { x: 58, y: 24 },
};

function pickBestFive(roster: Player[]): { pos: Position; player: Player }[] {
  const positions: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
  const sorted = [...roster].sort((a, b) => {
    const sa = a.targetMinutes * 0.45 + a.ovr * 0.55;
    const sb = b.targetMinutes * 0.45 + b.ovr * 0.55;
    return sb - sa;
  });
  const used = new Set<string>();
  const result: { pos: Position; player: Player }[] = [];

  for (const pos of positions) {
    const exact = sorted.find((p) => !used.has(p.id) && p.pos === pos);
    const sec = !exact ? sorted.find((p) => !used.has(p.id) && p.secondaryPos === pos) : undefined;
    const fallback = !exact && !sec ? sorted.find((p) => !used.has(p.id)) : undefined;
    const chosen = exact ?? sec ?? fallback;
    if (chosen) {
      used.add(chosen.id);
      result.push({ pos, player: chosen });
    }
  }
  return result;
}

export function CourtClipboard({ roster, language, onSelectPlayer }: CourtClipboardProps) {
  const five = pickBestFive(roster);

  return (
    <div className="led-panel rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="text-xs font-mono uppercase tracking-widest text-amber-400">
          {language === 'pt-BR' ? 'Quinteto Inicial • Prancheta' : 'Starting Five • Court View'}
        </div>
        <div className="text-[10px] text-zinc-500">
          {language === 'pt-BR' ? 'Clique para abrir ficha' : 'Click player card'}
        </div>
      </div>

      <div className="relative w-full aspect-[16/10] max-w-xl mx-auto rounded-xl overflow-hidden border border-[#2a3345] bg-[#13110e]">
        {/* Half-court SVG hardwood dark texture */}
        <svg viewBox="0 0 100 68" className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
          <rect x="0" y="0" width="100" height="68" fill="#17130d" />
          {/* Subtle wood planks */}
          {[8, 16, 24, 32, 40, 48, 56].map((y) => (
            <line key={y} x1="0" y1={y} x2="100" y2={y} stroke="rgba(217,119,6,0.06)" strokeWidth="0.4" />
          ))}
          {/* Outer lines */}
          <rect x="3" y="3" width="94" height="62" fill="none" stroke="rgba(245,158,11,0.35)" strokeWidth="0.6" />
          {/* Paint */}
          <rect x="36" y="3" width="28" height="26" fill="rgba(217,119,6,0.12)" stroke="rgba(245,158,11,0.45)" strokeWidth="0.6" />
          {/* Free throw circle */}
          <circle cx="50" cy="29" r="9.5" fill="none" stroke="rgba(245,158,11,0.35)" strokeWidth="0.5" />
          {/* 3-point arc */}
          <path d="M 14 3 L 14 22 A 36 33 0 0 0 86 22 L 86 3" fill="none" stroke="rgba(245,158,11,0.45)" strokeWidth="0.65" />
          {/* Rim */}
          <circle cx="50" cy="7.5" r="1.8" fill="none" stroke="#f59e0b" strokeWidth="0.7" />
          <line x1="45" y1="5.2" x2="55" y2="5.2" stroke="rgba(255,255,255,0.6)" strokeWidth="0.7" />
        </svg>

        {/* Positioned player nodes */}
        {five.map(({ pos, player }) => {
          const coord = SLOT_COORDS[pos];
          return (
            <button
              key={pos}
              onClick={() => onSelectPlayer(player)}
              className="absolute -translate-x-1/2 -translate-y-1/2 group flex flex-col items-center focus:outline-none"
              style={{ left: `${coord.x}%`, top: `${coord.y}%` }}
            >
              <div className="w-10 h-10 rounded-full bg-[#0b0e14]/95 border-2 border-amber-500/80 group-hover:scale-110 group-hover:border-amber-300 transition flex flex-col items-center justify-center shadow-lg">
                <span className="text-[8px] font-mono text-amber-400 leading-none">{pos}</span>
                <span className="text-xs font-mono font-bold text-white leading-tight">{player.ovr}</span>
              </div>
              <div className="mt-1 px-1.5 py-0.5 rounded bg-black/85 border border-[#2d384d] text-[10px] font-semibold text-zinc-100 whitespace-nowrap max-w-[96px] truncate">
                {player.name.split(' ').slice(-1)[0]}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
