import { useId, useState } from 'react';
import type { Player, Team } from '../types/game';
import { sanitizeMediaUrl } from '../utils/safeMediaUrl';
import {
  HAIR_PALETTE,
  renderFacialHair,
  renderHairBack,
  renderHairFront,
  SKIN_PALETTE,
} from './visuals/avatarParts';

interface PlayerAvatarProps {
  player: Pick<Player, 'id' | 'name' | 'pos' | 'ovr'> & { age?: number; avatarUrl?: string };
  team?: Pick<Team, 'color' | 'accent'>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps['size']>, string> = {
  xs: 'w-6 h-6 rounded-lg',
  sm: 'w-8 h-8 rounded-xl',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-16 h-16 rounded-2xl',
};

export function PlayerAvatar({ player, team, size = 'md' }: PlayerAvatarProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `hc-av-bg-${uid}`;
  const lightId = `hc-av-lt-${uid}`;
  const [imgFailed, setImgFailed] = useState(false);

  const isStar = player.ovr >= 87;
  const frameBorder = isStar ? 'border-amber-400/80 shadow-[0_0_10px_rgba(251,191,36,0.22)]' : 'border-[#2c3648]';

  const safeUrl = sanitizeMediaUrl(player.avatarUrl);
  if (safeUrl && !imgFailed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} overflow-hidden border ${frameBorder} bg-[#101622] shrink-0 select-none`}
        title={`${player.name} (${player.pos})`}
      >
        <img
          src={safeUrl}
          alt={player.name}
          className="w-full h-full object-cover"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  const h = hashSeed(`${player.id}:${player.name}`);
  const skin = SKIN_PALETTE[h % SKIN_PALETTE.length];
  const isVeteran = (player.age ?? 25) >= 33;
  const baseHair = HAIR_PALETTE[(h >> 3) % HAIR_PALETTE.length];
  const facialHairColor = isVeteran && h % 2 === 0 ? '#64748b' : baseHair;
  const hairStyle = (h >> 6) % 10;
  const beardStyle = (player.age ?? 22) <= 19 && h % 3 !== 0 ? 0 : (h >> 10) % 6;
  const browMode = (h >> 13) % 4;
  const mouthMode = (h >> 15) % 3;
  const hasHeadband = hairStyle !== 1 && hairStyle !== 9 && (h >> 17) % 5 === 0;
  const hasGoggles = (h >> 19) % 13 === 0;

  // Archetype jaw & shoulder proportions by court position!
  const isBig = player.pos === 'C' || player.pos === 'PF';
  const isGuard = player.pos === 'PG' || player.pos === 'SG';
  const jawRx = isBig ? 13.4 : isGuard ? 11.8 : 12.6;
  const neckW = isBig ? 12 : isGuard ? 9.2 : 10.5;
  const shoulderSpread = isBig ? 24 : isGuard ? 20.5 : 22;

  const jersey = team?.color ?? '#334155';
  const trim = team?.accent ?? '#f59e0b';
  const number = (h % 55) + 1;

  return (
    <div
      className={`${SIZE_CLASSES[size]} overflow-hidden border ${frameBorder} bg-[#0d121c] shrink-0 select-none`}
      title={`${player.name} (${player.pos} • OVR ${player.ovr})`}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full block" aria-hidden="true">
        <defs>
          <radialGradient id={bgId} cx="35%" cy="25%" r="80%">
            <stop offset="0%" stopColor={jersey} stopOpacity="0.52" />
            <stop offset="65%" stopColor="#0f1522" />
            <stop offset="100%" stopColor="#080b11" />
          </radialGradient>
          <linearGradient id={lightId} x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0%" stopColor={skin.highlight} stopOpacity="0.42" />
            <stop offset="55%" stopColor={skin.base} stopOpacity="0" />
            <stop offset="100%" stopColor={skin.shadow} stopOpacity="0.48" />
          </linearGradient>
        </defs>

        {/* Broadcast Card Backdrop + Superstar Halo */}
        <rect width="64" height="64" fill={`url(#${bgId})`} />
        {isStar && (
          <circle cx="32" cy="28" r="24" fill="none" stroke={trim} strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="3 2" />
        )}

        {/* Back Hair Layer (Afro / Dreads / Top-Knot) */}
        {renderHairBack(hairStyle, baseHair)}

        {/* Pro Basketball Jersey & Piping */}
        <path
          d={`M${32 - shoulderSpread} 64 C${32 - shoulderSpread + 2} 48.5, ${32 - 11} 45, 32 45 C${32 + 11} 45, ${32 + shoulderSpread - 2} 48.5, ${32 + shoulderSpread} 64 Z`}
          fill={jersey}
        />
        {/* Side Panel Trim */}
        <path
          d={`M${32 - shoulderSpread + 5} 64 L${32 - 14} 48 M${32 + shoulderSpread - 5} 64 L${32 + 14} 48`}
          stroke={trim}
          strokeOpacity="0.65"
          strokeWidth="1.8"
        />
        {/* Neck Shadow & Neck */}
        <rect x={32 - neckW / 2} y="37.5" width={neckW} height="10" rx="3.2" fill={skin.shadow} />
        <rect x={32 - neckW / 2} y="37" width={neckW * 0.72} height="9.5" rx="3" fill={skin.base} />
        {/* V-Neck Collar Trim */}
        <path d="M23.5 45 L32 54.5 L40.5 45" fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="3.4" strokeLinejoin="round" />
        <path d="M23.5 45 L32 54.5 L40.5 45" fill="none" stroke={trim} strokeWidth="2.1" strokeLinejoin="round" />

        {(size === 'lg' || size === 'md') && (
          <text
            x="32"
            y="61.5"
            textAnchor="middle"
            fontSize="8.2"
            fontWeight="900"
            fontFamily="JetBrains Mono, monospace"
            fill="#ffffff"
            opacity="0.92"
          >
            {number}
          </text>
        )}

        {/* Ears with inner shadow */}
        <ellipse cx={32 - jawRx - 0.6} cy="28" rx="2.3" ry="3.4" fill={skin.shadow} />
        <ellipse cx={32 + jawRx + 0.6} cy="28" rx="2.3" ry="3.4" fill={skin.shadow} />

        {/* Head Base + 3D Arena Rim Lighting Overlay */}
        <ellipse cx="32" cy="27" rx={jawRx} ry="14.2" fill={skin.base} />
        <ellipse cx="32" cy="27" rx={jawRx} ry="14.2" fill={`url(#${lightId})`} />

        {/* Expressive Eyes (Sclera + Iris + Arena Catchlight) */}
        <ellipse cx="26.8" cy="27.6" rx="2.6" ry="1.65" fill="#f8fafc" />
        <ellipse cx="37.2" cy="27.6" rx="2.6" ry="1.65" fill="#f8fafc" />
        <circle cx="27" cy="27.6" r="1.35" fill="#18181b" />
        <circle cx="37" cy="27.6" r="1.35" fill="#18181b" />
        <circle cx="26.5" cy="27.1" r="0.45" fill="#ffffff" />
        <circle cx="36.5" cy="27.1" r="0.45" fill="#ffffff" />

        {/* Dynamic Eyebrows */}
        {browMode === 0 ? (
          <g stroke={baseHair} strokeWidth="1.55" strokeLinecap="round">
            <line x1="24" y1="24.2" x2="29.4" y2="24.8" />
            <line x1="34.6" y1="24.8" x2="40" y2="24.2" />
          </g>
        ) : browMode === 1 ? (
          <g stroke={baseHair} strokeWidth="1.6" strokeLinecap="round">
            <line x1="24" y1="24.8" x2="29.4" y2="24.1" />
            <line x1="34.6" y1="24.1" x2="40" y2="24.8" />
          </g>
        ) : (
          <g fill="none" stroke={baseHair} strokeWidth="1.5" strokeLinecap="round">
            <path d="M23.8 24.8 Q26.8 23.4 29.5 24.6" />
            <path d="M34.5 24.6 Q37.2 23.4 40.2 24.8" />
          </g>
        )}

        {/* Nose Bridge & Tip Shading */}
        <path
          d="M32 26.8 L31.1 31.4 Q32 32.3 33.2 31.4"
          fill="none"
          stroke={skin.shadow}
          strokeWidth="1.35"
          strokeLinecap="round"
        />

        {/* Facial Hair */}
        {renderFacialHair(beardStyle, facialHairColor, jawRx)}

        {/* Mouth Expression */}
        {mouthMode === 0 ? (
          <path d="M29 35.3 Q32 36.8 35.2 35.1" fill="none" stroke="#3b1f14" strokeWidth="1.3" strokeLinecap="round" />
        ) : mouthMode === 1 ? (
          <line x1="29.3" y1="35.6" x2="34.7" y2="35.5" stroke="#3b1f14" strokeWidth="1.3" strokeLinecap="round" />
        ) : (
          <path d="M29 35.2 Q32 37.2 35 35.2 Z" fill="#ffffff" stroke="#3b1f14" strokeWidth="0.8" />
        )}

        {/* Pro Court Goggles (Rare Accessory) */}
        {hasGoggles && (
          <g fill="rgba(56, 189, 248, 0.14)" stroke={trim} strokeWidth="1.15">
            <rect x="23.2" y="25.5" width="7.2" height="4.2" rx="1.4" />
            <rect x="33.6" y="25.5" width="7.2" height="4.2" rx="1.4" />
            <line x1="30.4" y1="27.4" x2="33.6" y2="27.4" />
          </g>
        )}

        {/* Front Hair Layer */}
        {renderHairFront(hairStyle, baseHair, isVeteran)}

        {/* Pro Headband */}
        {hasHeadband && (
          <g>
            <rect x={32 - jawRx - 0.2} y="18.6" width={jawRx * 2 + 0.4} height="3.4" rx="1.4" fill="#f8fafc" />
            <rect x={32 - jawRx - 0.2} y="19.8" width={jawRx * 2 + 0.4} height="1.1" fill={trim} />
          </g>
        )}
      </svg>
    </div>
  );
}
