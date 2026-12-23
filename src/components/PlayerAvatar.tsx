import type { Player, Team } from '../types/game';

interface PlayerAvatarProps {
  player: Pick<Player, 'id' | 'name' | 'pos' | 'ovr'>;
  team?: Pick<Team, 'color' | 'accent'>;
  size?: 'sm' | 'md' | 'lg';
}

const SKIN_TONES = ['#f2c9a5', '#e2ad82', '#c88c60', '#9f6942', '#73472b', '#52321f'];
const HAIR_COLORS = ['#181311', '#2c221d', '#4d3524', '#7a542f', '#1c1c21', '#8a3e1f'];

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-16 h-16',
};

export function PlayerAvatar({ player, team, size = 'md' }: PlayerAvatarProps) {
  const h = hashSeed(`${player.id}:${player.name}`);
  const skin = SKIN_TONES[h % SKIN_TONES.length];
  const hair = HAIR_COLORS[(h >> 3) % HAIR_COLORS.length];
  const hairStyle = (h >> 6) % 4; // 0 short, 1 fade/afro, 2 buzz/bald, 3 braids/tall
  const hasBeard = (h >> 9) % 3 === 0;
  const hasHeadband = (h >> 11) % 4 === 0;
  const jersey = team?.color ?? '#334155';
  const trim = team?.accent ?? '#f59e0b';
  const number = (h % 35) + 1;

  return (
    <div
      className={`${SIZE_CLASSES[size]} rounded-xl overflow-hidden border border-[#2c3648] bg-[#101622] shrink-0 select-none`}
      title={`${player.name} (${player.pos})`}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id={`bg-${player.id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={jersey} stopOpacity="0.32" />
            <stop offset="100%" stopColor="#0b0f17" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill={`url(#bg-${player.id})`} />

        {/* Shoulders / Jersey */}
        <path d="M10 64 C12 49, 20 45, 32 45 C44 45, 52 49, 54 64 Z" fill={jersey} />
        <path d="M23 45 L32 54 L41 45" fill="none" stroke={trim} strokeWidth="2.8" strokeLinejoin="round" />
        {size === 'lg' && (
          <text
            x="32"
            y="61"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="800"
            fontFamily="monospace"
            fill={trim}
          >
            {number}
          </text>
        )}

        {/* Neck */}
        <rect x="27" y="38" width="10" height="9" rx="3" fill={skin} />

        {/* Head */}
        <ellipse cx="32" cy="27" rx="12.5" ry="14" fill={skin} />

        {/* Ears */}
        <circle cx="19" cy="28" r="2.6" fill={skin} />
        <circle cx="45" cy="28" r="2.6" fill={skin} />

        {/* Hair */}
        {hairStyle === 0 && (
          <path d="M19.5 24 C20 13, 44 13, 44.5 24 C42 18, 22 18, 19.5 24 Z" fill={hair} />
        )}
        {hairStyle === 1 && (
          <ellipse cx="32" cy="17" rx="13.5" ry="8.5" fill={hair} />
        )}
        {hairStyle === 3 && (
          <path d="M19 25 C18 11, 46 11, 45 25 L43 21 L39 18 L32 17 L25 18 L21 21 Z" fill={hair} />
        )}

        {/* Headband */}
        {hasHeadband && (
          <rect x="19.5" y="19.5" width="25" height="3.2" rx="1.5" fill={trim} />
        )}

        {/* Eyes & Brows */}
        <rect x="24.5" y="25.5" width="4.5" height="1.5" rx="0.7" fill={hair} opacity="0.85" />
        <rect x="35" y="25.5" width="4.5" height="1.5" rx="0.7" fill={hair} opacity="0.85" />
        <circle cx="27" cy="29" r="1.5" fill="#111" />
        <circle cx="37" cy="29" r="1.5" fill="#111" />

        {/* Nose / Smile */}
        <path d="M29 34.5 Q32 36.2 35 34.5" fill="none" stroke="#3b261b" strokeWidth="1.3" strokeLinecap="round" opacity="0.7" />

        {/* Beard */}
        {hasBeard && (
          <path d="M22.5 33 C24 41, 40 41, 41.5 33 C39 36.5, 25 36.5, 22.5 33 Z" fill={hair} opacity="0.82" />
        )}
      </svg>
    </div>
  );
}
