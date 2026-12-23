import type { Team } from '../types/game';

interface TeamLogoProps {
  team: Pick<Team, 'abbr' | 'color' | 'accent'> & { id?: string };
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_MAP: Record<NonNullable<TeamLogoProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-16 h-16',
};

function renderEmblem(abbr: string, accent: string) {
  switch (abbr) {
    case 'BHR': // Boston Harbor — Anchor
      return (
        <g stroke={accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle cx="32" cy="18" r="3" />
          <path d="M32 21 v17 M25 26 h14 M22 33 c0 6 4.5 9 10 9 s10-3 10-9" />
        </g>
      );
    case 'NYM': // New York Metro — Skyline
      return (
        <g fill={accent}>
          <rect x="20" y="29" width="6" height="14" rx="0.8" opacity="0.85" />
          <rect x="28" y="18" width="8" height="25" rx="0.8" />
          <path d="M32 12 l2 6 h-4 z" />
          <rect x="38" y="25" width="6" height="18" rx="0.8" opacity="0.85" />
        </g>
      );
    case 'MSL': // Miami Solar — Sun & Horizon
      return (
        <g>
          <circle cx="32" cy="27" r="8" fill={accent} />
          <path d="M18 33 h28 M21 38 h22 M25 43 h14" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    case 'CHI': // Chicago Iron — Crossed Steel Bars
      return (
        <g fill={accent}>
          <rect x="19" y="19" width="26" height="6" rx="1" />
          <rect x="27" y="25" width="10" height="12" rx="1" opacity="0.9" />
          <rect x="21" y="37" width="22" height="5" rx="1" />
        </g>
      );
    case 'PHF': // Philadelphia Foundry — Bell
      return (
        <g fill={accent}>
          <path d="M32 16 c-6 0-9 5-10 13 l-3 8 h26 l-3-8 c-1-8-4-13-10-13 z" />
          <circle cx="32" cy="40" r="3" />
        </g>
      );
    case 'TOR': // Toronto North — Compass Star
      return (
        <g fill={accent}>
          <path d="M32 12 l4 14 14 4 -14 4 -4 14 -4-14 -14-4 14-4 z" />
        </g>
      );
    case 'ATL': // Atlanta Peaks — Twin Mountains
      return (
        <g fill={accent}>
          <path d="M14 42 l12-19 7 11 5-8 12 16 z" />
        </g>
      );
    case 'DET': // Detroit Axles — Industrial Gear
      return (
        <g stroke={accent} fill="none">
          <circle cx="32" cy="29" r="9" strokeWidth="4.5" strokeDasharray="5 3.8" />
          <circle cx="32" cy="29" r="4" fill={accent} stroke="none" />
        </g>
      );
    case 'LAG': // Los Angeles Gold — Crown
      return (
        <g fill={accent}>
          <path d="M17 38 l3-16 9 7 3-11 3 11 9-7 3 16 z" />
          <rect x="18" y="40" width="28" height="3.2" rx="1.2" />
        </g>
      );
    case 'SFS': // San Francisco Surge — Wave + Arc
      return (
        <g stroke={accent} strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M16 32 q8-12 16 0 t16 0" />
          <path d="M18 39 q7-8 14 0 t14 0" opacity="0.75" />
          <path d="M22 22 q10-8 20 0" strokeWidth="2.2" />
        </g>
      );
    case 'DEN': // Denver Summit — Peak & Sun
      return (
        <g>
          <circle cx="42" cy="18" r="4.5" fill={accent} opacity="0.9" />
          <path d="M14 42 l18-24 18 24 z" fill={accent} />
          <path d="M32 18 l6 8 -6-2 -6 2 z" fill="#ffffff" opacity="0.85" />
        </g>
      );
    case 'DAL': // Dallas Outlaws — Lone Star
      return (
        <g fill={accent}>
          <path d="M32 13 l4.8 11.2 12.2 1 -9.3 8 2.9 11.8 -10.6-6.4 -10.6 6.4 2.9-11.8 -9.3-8 12.2-1 z" />
        </g>
      );
    case 'PHX': // Phoenix Dunes — Desert Sun & Dunes
      return (
        <g fill={accent}>
          <circle cx="32" cy="24" r="6.5" opacity="0.9" />
          <path d="M13 41 q12-12 22-4 t16-2 v6 z" />
        </g>
      );
    case 'SEA': // Seattle Emerald — Faceted Gem
      return (
        <g>
          <path d="M23 16 h18 l8 11 -17 17 -17-17 z" fill={accent} />
          <path d="M23 16 l9 28 9-28 M15 27 h34" stroke="#064e3b" strokeWidth="1.6" fill="none" opacity="0.65" />
        </g>
      );
    case 'HOU': // Houston Orbit — Ringed Planet
      return (
        <g>
          <circle cx="32" cy="29" r="8" fill={accent} />
          <ellipse
            cx="32"
            cy="29"
            rx="18"
            ry="6.5"
            transform="rotate(-18 32 29)"
            fill="none"
            stroke="#fff"
            strokeWidth="2.4"
            opacity="0.9"
          />
        </g>
      );
    case 'MIN': // Minneapolis Frost — Crystal
      return (
        <g stroke={accent} strokeWidth="2.8" strokeLinecap="round">
          <path d="M32 14 v30 M19 21.5 l26 15 M45 21.5 l-26 15" />
          <circle cx="32" cy="29" r="3.5" fill="#fff" stroke="none" />
        </g>
      );
    default:
      return (
        <text
          x="32"
          y="36"
          textAnchor="middle"
          fontSize="16"
          fontWeight="900"
          fontFamily="sans-serif"
          fill="#ffffff"
        >
          {abbr}
        </text>
      );
  }
}

export function TeamLogo({ team, size = 'md' }: TeamLogoProps) {
  const gradId = `hc-crest-${team.abbr}`;
  return (
    <div className={`${SIZE_MAP[size]} shrink-0 select-none drop-shadow-md`} title={team.abbr}>
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={team.color} />
            <stop offset="100%" stopColor="#090c12" />
          </linearGradient>
        </defs>
        {/* Outer Shield */}
        <path
          d="M32 3 L57 12 V31 C57 46 46 56 32 61 C18 56 7 46 7 31 V12 Z"
          fill={`url(#${gradId})`}
          stroke={team.accent}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Inner Rim */}
        <path
          d="M32 7.5 L52.5 15 V30.5 C52.5 43 43.5 51.5 32 56 C20.5 51.5 11.5 43 11.5 30.5 V15 Z"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.18"
          strokeWidth="1.2"
        />
        {renderEmblem(team.abbr, team.accent)}
        {size !== 'sm' && (
          <text
            x="32"
            y="51.5"
            textAnchor="middle"
            fontSize="7.2"
            fontWeight="900"
            letterSpacing="0.8"
            fontFamily="monospace"
            fill="#ffffff"
            opacity="0.95"
          >
            {team.abbr}
          </text>
        )}
      </svg>
    </div>
  );
}
