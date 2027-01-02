import { useId, useState } from 'react';
import type { Team } from '../types/game';
import { sanitizeMediaUrl } from '../utils/safeMediaUrl';
import { getTeamCrestSilhouette, renderTeamEmblem } from './visuals/teamEmblems';

interface TeamLogoProps {
  team: Pick<Team, 'abbr' | 'color' | 'accent'> & { id?: string; logoUrl?: string };
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_MAP: Record<NonNullable<TeamLogoProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-16 h-16',
};

export function TeamLogo({ team, size = 'md' }: TeamLogoProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `hc-crest-${uid}`;
  const sheenId = `hc-sheen-${uid}`;
  const [imgFailed, setImgFailed] = useState(false);

  const safeUrl = sanitizeMediaUrl(team.logoUrl);
  if (safeUrl && !imgFailed) {
    return (
      <div
        className={`${SIZE_MAP[size]} rounded-xl overflow-hidden border border-[#2c3648] bg-[#0e131d] shrink-0 select-none flex items-center justify-center shadow-md`}
        title={team.abbr}
      >
        <img
          src={safeUrl}
          alt={team.abbr}
          className="w-full h-full object-contain p-0.5"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  const shape = getTeamCrestSilhouette(team.abbr);

  return (
    <div className={`${SIZE_MAP[size]} shrink-0 select-none drop-shadow-md`} title={team.abbr}>
      <svg viewBox="0 0 64 64" className="w-full h-full block" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={team.color} />
            <stop offset="68%" stopColor={team.color} stopOpacity="0.82" />
            <stop offset="100%" stopColor="#070a10" />
          </linearGradient>
          <linearGradient id={sheenId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.24" />
            <stop offset="55%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {shape === 'roundel' && (
          <g>
            <circle cx="32" cy="31" r="27.5" fill="#080b11" stroke={team.accent} strokeWidth="2.8" />
            <circle cx="32" cy="31" r="23.5" fill={`url(#${gradId})`} stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1.1" />
            <path d="M10 24 Q32 31 54 24 M11 39 Q32 32 53 39" fill="none" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="1.1" />
            <circle cx="32" cy="31" r="23.5" fill={`url(#${sheenId})`} />
          </g>
        )}

        {shape === 'hoopCore' && (
          <g>
            <circle cx="32" cy="30.5" r="26.5" fill={`url(#${gradId})`} stroke={team.accent} strokeWidth="2.8" />
            <path d="M6 30.5 h52 M32 4 v53" stroke="#000000" strokeOpacity="0.24" strokeWidth="1.3" />
            <path d="M13 12 Q32 30.5 13 49 M51 12 Q32 30.5 51 49" fill="none" stroke="#000000" strokeOpacity="0.24" strokeWidth="1.3" />
            <circle cx="32" cy="30.5" r="22.8" fill="none" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="1.1" />
            <circle cx="32" cy="30.5" r="26" fill={`url(#${sheenId})`} />
          </g>
        )}

        {shape === 'hexBadge' && (
          <g>
            <polygon
              points="32,3 57,15 57,46 32,60 7,46 7,15"
              fill={`url(#${gradId})`}
              stroke={team.accent}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <polygon
              points="32,7.5 52.5,17.5 52.5,43.5 32,55 11.5,43.5 11.5,17.5"
              fill={`url(#${sheenId})`}
              stroke="#ffffff"
              strokeOpacity="0.2"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
          </g>
        )}

        {shape === 'wingedCrest' && (
          <g>
            <path
              d="M32 3.5 L58 11.5 L54.5 33 C53 46.5 44 55.5 32 60.5 C20 55.5 11 46.5 9.5 33 L6 11.5 Z"
              fill={`url(#${gradId})`}
              stroke={team.accent}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path
              d="M32 8 L53 14.5 L50.2 32.5 C49 43.5 41.5 51 32 55.5 C22.5 51 15 43.5 13.8 32.5 L11 14.5 Z"
              fill={`url(#${sheenId})`}
              stroke="#ffffff"
              strokeOpacity="0.2"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
          </g>
        )}

        {renderTeamEmblem(team.abbr, team.accent)}

        {size !== 'sm' && (
          <g>
            <rect x="19" y="45.5" width="26" height="9.5" rx="4.5" fill="#070a10" stroke={team.accent} strokeWidth="1.2" />
            <text
              x="32"
              y="52.5"
              textAnchor="middle"
              fontSize="7.2"
              fontWeight="900"
              letterSpacing="0.9"
              fontFamily="JetBrains Mono, monospace"
              fill="#ffffff"
            >
              {team.abbr}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
