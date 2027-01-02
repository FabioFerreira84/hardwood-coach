import type { CustomPlay, Language, PlayZone, Position } from '../../types/game';
import type { PlayChoreography } from '../../engine/match/playbook';
import type { LivePlayerState } from '../../engine/match/types';

export type ClickRole = 'initiator' | 'screener' | 'target';

interface HalfCourtWhiteboardSvgProps {
  current: CustomPlay;
  five: LivePlayerState[];
  choreo: PlayChoreography;
  fitScore: number;
  clickRole: ClickRole;
  language: Language;
  onChangeClickRole: (role: ClickRole) => void;
  onSlotClick: (slot: Position) => void;
  onZoneClick: (zone: PlayZone) => void;
}

const POSITIONS: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

const BASE_BOARD_COORDS: Record<Position, { x: number; y: number }> = {
  PG: { x: 50, y: 58 },
  SG: { x: 18, y: 44 },
  SF: { x: 82, y: 44 },
  PF: { x: 27, y: 24 },
  C:  { x: 71, y: 22 },
};

const ZONE_HOTSPOTS: Array<{ zone: PlayZone; x: number; y: number; label: string }> = [
  { zone: 'paint', x: 50, y: 16, label: 'ARO' },
  { zone: 'mid', x: 32, y: 29, label: 'MID' },
  { zone: 'top3', x: 50, y: 50, label: 'TOPO 3' },
  { zone: 'wing3', x: 18, y: 40, label: 'ALA 3' },
  { zone: 'corner3', x: 10, y: 14, label: 'CANTO 3' },
];

function toHalfCourtBoard(spot: { x: number; y: number }): { x: number; y: number } {
  return {
    x: Math.max(8, Math.min(92, spot.y)),
    y: Math.max(7, Math.min(67, ((96 - spot.x) / 42) * 58 + 7)),
  };
}

export function HalfCourtWhiteboardSvg({
  current,
  five,
  choreo,
  fitScore,
  clickRole,
  language,
  onChangeClickRole,
  onSlotClick,
  onZoneClick,
}: HalfCourtWhiteboardSvgProps) {
  const shotBoard = toHalfCourtBoard(choreo.shotSpot);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5 bg-[#0e1219] border border-[#232a38] rounded-xl p-2 text-[11px]">
        <span className="text-zinc-400 font-mono text-[10px]">
          {language === 'pt-BR' ? 'CLIQUE NA QUADRA DEFINE:' : 'BOARD CLICK SETS:'}
        </span>
        <div className="flex gap-1">
          {([
            { id: 'initiator' as const, label: language === 'pt-BR' ? `1. Armador (${current.initiatorSlot})` : `1. Handler (${current.initiatorSlot})` },
            { id: 'screener' as const, label: language === 'pt-BR' ? `2. Bloqueio (${current.screenerSlot})` : `2. Screener (${current.screenerSlot})` },
            { id: 'target' as const, label: language === 'pt-BR' ? `3. Alvo (${current.targetSlot})` : `3. Target (${current.targetSlot})` },
          ]).map((role) => (
            <button
              key={role.id}
              onClick={() => onChangeClickRole(role.id)}
              className={`px-2 py-1 rounded-lg font-mono text-[10px] font-bold border transition ${
                clickRole === role.id
                  ? 'bg-amber-500 text-black border-amber-300'
                  : 'bg-[#151a24] text-zinc-300 border-[#2a3345] hover:border-amber-500/40'
              }`}
            >
              {role.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative w-full aspect-[100/72] rounded-xl overflow-hidden border border-amber-500/35 bg-[#12161f]">
        <svg viewBox="0 0 100 72" className="w-full h-full block select-none">
          <defs>
            <marker id="arrow-pass" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
            </marker>
            <marker id="arrow-cut" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
            </marker>
            <marker id="arrow-drive" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#fbbf24" />
            </marker>
          </defs>

          <rect x="0" y="0" width="100" height="72" fill="#0f141d" />
          <rect x="4" y="4" width="92" height="64" fill="none" stroke="rgba(245,158,11,0.38)" strokeWidth="0.7" />
          <rect x="35" y="4" width="30" height="26" fill="rgba(245,158,11,0.08)" stroke="rgba(245,158,11,0.42)" strokeWidth="0.65" />
          <circle cx="50" cy="30" r="9.5" fill="none" stroke="rgba(245,158,11,0.32)" strokeWidth="0.55" />
          <path d="M 12 4 L 12 22 A 38 35 0 0 0 88 22 L 88 4" fill="none" stroke="rgba(245,158,11,0.45)" strokeWidth="0.7" />
          <line x1="44.5" y1="6.2" x2="55.5" y2="6.2" stroke="#e2e8f0" strokeWidth="0.9" />
          <circle cx="50" cy="8.8" r="2.1" fill="none" stroke="#f59e0b" strokeWidth="0.85" />

          {ZONE_HOTSPOTS.map((zh) => {
            const active = current.preferredZone === zh.zone;
            return (
              <g key={zh.zone} onClick={() => onZoneClick(zh.zone)} className="cursor-pointer">
                <rect
                  x={zh.x - 7.5}
                  y={zh.y - 3}
                  width="15"
                  height="6"
                  rx="1.5"
                  fill={active ? 'rgba(52, 211, 153, 0.24)' : 'rgba(21, 26, 36, 0.72)'}
                  stroke={active ? '#34d399' : 'rgba(148, 163, 184, 0.35)'}
                  strokeWidth={active ? '0.75' : '0.45'}
                />
                <text
                  x={zh.x}
                  y={zh.y + 0.9}
                  textAnchor="middle"
                  fill={active ? '#a7f3d0' : '#94a3b8'}
                  fontSize="2.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {zh.label}
                </text>
              </g>
            );
          })}

          {choreo.vectors.map((vec, i) => {
            const from = toHalfCourtBoard(vec.from);
            const to = toHalfCourtBoard(vec.to);
            if (vec.kind === 'screen') {
              const dx = to.x - from.x;
              const dy = to.y - from.y;
              const len = Math.hypot(dx, dy) || 1;
              const px = (-dy / len) * 2.8;
              const py = (dx / len) * 2.8;
              return (
                <g key={i}>
                  <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#fbbf24" strokeWidth="0.9" />
                  <line x1={to.x - px} y1={to.y - py} x2={to.x + px} y2={to.y + py} stroke="#fbbf24" strokeWidth="1.35" />
                </g>
              );
            }
            if (vec.kind === 'pass') {
              return (
                <line key={i} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#38bdf8" strokeWidth="0.95" strokeDasharray="2.2 1.4" markerEnd="url(#arrow-pass)" />
              );
            }
            return (
              <line key={i} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={vec.kind === 'drive' ? '#fbbf24' : '#34d399'} strokeWidth="1.05" markerEnd={vec.kind === 'drive' ? 'url(#arrow-drive)' : 'url(#arrow-cut)'} />
            );
          })}

          <circle cx={shotBoard.x} cy={shotBoard.y} r="4.2" fill="rgba(52, 211, 153, 0.14)" stroke="#34d399" strokeWidth="0.7" strokeDasharray="1.8 1.1" />

          {POSITIONS.map((slot) => {
            const lp = five.find((x) => x.slotPos === slot);
            const pt = BASE_BOARD_COORDS[slot];
            const ring = current.targetSlot === slot ? '#34d399' : current.initiatorSlot === slot ? '#38bdf8' : current.screenerSlot === slot ? '#fbbf24' : '#64748b';
            const surname = lp ? lp.player.name.split(' ').slice(-1)[0] : slot;
            return (
              <g key={slot} onClick={() => onSlotClick(slot)} className="cursor-pointer">
                <circle cx={pt.x} cy={pt.y} r="5.3" fill="#090b10" stroke={ring} strokeWidth="1.1" />
                <text x={pt.x} y={pt.y - 0.5} textAnchor="middle" fill="#ffffff" fontSize="3.1" fontFamily="JetBrains Mono, monospace" fontWeight="800">
                  {slot}
                </text>
                <text x={pt.x} y={pt.y + 2.8} textAnchor="middle" fill="#fbbf24" fontSize="2.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                  {lp?.player.ovr ?? ''}
                </text>
                <rect x={pt.x - 8} y={pt.y + 6} width="16" height="3.6" rx="1" fill="rgba(5,7,12,0.88)" />
                <text x={pt.x} y={pt.y + 8.6} textAnchor="middle" fill="#e2e8f0" fontSize="2.5" fontFamily="JetBrains Mono, monospace">
                  {surname.slice(0, 9)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0e1219] border border-[#232a38] text-[11px]">
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px]">
          <span className="text-sky-300">- - ▶ {language === 'pt-BR' ? 'Passe' : 'Pass'}</span>
          <span className="text-amber-300">──┤ {language === 'pt-BR' ? 'Bloqueio (Screen)' : 'Screen'}</span>
          <span className="text-emerald-300">───▶ {language === 'pt-BR' ? 'Corte / Finalização' : 'Cut / Shot'}</span>
        </div>
        <div className="font-mono text-xs font-bold">
          {language === 'pt-BR' ? 'Encaixe do Quinteto:' : 'Lineup Execution Fit:'}{' '}
          <span className={fitScore >= 72 ? 'text-emerald-400' : fitScore >= 50 ? 'text-amber-400' : 'text-red-400'}>
            {fitScore}%
          </span>
        </div>
      </div>
    </div>
  );
}
