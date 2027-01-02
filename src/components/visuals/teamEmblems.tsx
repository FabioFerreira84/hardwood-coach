export type CrestSilhouette = 'roundel' | 'hoopCore' | 'hexBadge' | 'wingedCrest';

export function getTeamCrestSilhouette(abbr: string): CrestSilhouette {
  switch (abbr) {
    case 'BHR':
    case 'NYM':
    case 'LAG':
    case 'DAL':
      return 'roundel';
    case 'MSL':
    case 'PHX':
    case 'SFS':
    case 'HOU':
      return 'hoopCore';
    case 'CHI':
    case 'DET':
    case 'DEN':
    case 'MIN':
      return 'hexBadge';
    case 'PHF':
    case 'TOR':
    case 'ATL':
    case 'SEA':
      return 'wingedCrest';
    default: {
      const code = (abbr.charCodeAt(0) || 0) + (abbr.charCodeAt(1) || 0);
      return (['roundel', 'hoopCore', 'hexBadge', 'wingedCrest'] as const)[code % 4];
    }
  }
}

// Centered inside a 64x64 coordinate space (center at 32, 29)
export function renderTeamEmblem(abbr: string, accent: string) {
  switch (abbr) {
    case 'BHR': // Boston Harbor — Mariner Anchor + Twin Stars
      return (
        <g stroke={accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle cx="32" cy="17.5" r="3.2" fill="rgba(255,255,255,0.18)" />
          <path d="M32 21 v17.5 M24 25.5 h16 M21.5 32.5 c0 6.5 4.8 9.8 10.5 9.8 s10.5-3.3 10.5-9.8" />
          <path d="M20 31.5 l2.5 1.5 l0.8 -2.5 M44 31.5 l-2.5 1.5 l-0.8 -2.5" strokeWidth="1.8" />
          <circle cx="21" cy="20" r="1.1" fill="#ffffff" stroke="none" />
          <circle cx="43" cy="20" r="1.1" fill="#ffffff" stroke="none" />
        </g>
      );
    case 'NYM': // New York Metro — Art-Deco Empire Spire & Bridge Arc
      return (
        <g>
          <path d="M16 39 Q32 27 48 39" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.4" />
          <rect x="19.5" y="27" width="6" height="14" rx="0.8" fill={accent} opacity="0.82" />
          <rect x="38.5" y="24" width="6" height="17" rx="0.8" fill={accent} opacity="0.82" />
          <rect x="27.5" y="17" width="9" height="24" rx="0.9" fill={accent} />
          <rect x="29.5" y="13.5" width="5" height="4" fill="#ffffff" opacity="0.9" />
          <path d="M32 9.5 l1.8 4.5 h-3.6 z" fill={accent} />
          <line x1="30.5" y1="21" x2="30.5" y2="38" stroke="#090c12" strokeWidth="1.1" opacity="0.55" />
          <line x1="33.5" y1="21" x2="33.5" y2="38" stroke="#090c12" strokeWidth="1.1" opacity="0.55" />
        </g>
      );
    case 'MSL': // Miami Solar — Flaming Sun Basketball & Horizon Waves
      return (
        <g>
          <path d="M32 13 l2.4 4.2 4.6-1.8 -1.6 4.5 4.6 1.6 -4.1 2.5 h-11.8 l-4.1-2.5 4.6-1.6 -1.6-4.5 4.6 1.8 z" fill="#ffffff" opacity="0.35" />
          <circle cx="32" cy="25.5" r="8.2" fill={accent} />
          <path d="M24.5 25.5 h15 M32 17.5 v16 M26.5 20 q5.5 5.5 0 11 M37.5 20 q-5.5 5.5 0 11" stroke="#7c2d12" strokeWidth="1.15" fill="none" opacity="0.7" />
          <path d="M17 34.5 h30 M20.5 38.5 h23 M25 42.2 h14" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.9" />
        </g>
      );
    case 'CHI': // Chicago Iron — Riveted Steel I-Beam & Twin Sparks
      return (
        <g>
          <rect x="19" y="17.5" width="26" height="5.8" rx="1" fill={accent} />
          <rect x="27.5" y="23.3" width="9" height="12.4" fill={accent} opacity="0.92" />
          <rect x="20.5" y="35.7" width="23" height="5.5" rx="1" fill={accent} />
          <line x1="32" y1="24.5" x2="32" y2="34.5" stroke="#090c12" strokeWidth="1.6" opacity="0.45" />
          <circle cx="22.5" cy="20.4" r="1" fill="#090c12" opacity="0.6" />
          <circle cx="41.5" cy="20.4" r="1" fill="#090c12" opacity="0.6" />
          <path d="M20 29 l3-2 -1 3.5 z M44 29 l-3-2 1 3.5 z" fill="#fbbf24" />
        </g>
      );
    case 'PHF': // Philadelphia Foundry — Liberty Bell with Forged Crack & Star
      return (
        <g>
          <rect x="25" y="13.5" width="14" height="3" rx="1" fill="#ffffff" opacity="0.85" />
          <path d="M32 16.5 c-6.5 0-9.5 5-10.5 13 l-3 7.5 h27 l-3-7.5 c-1-8-4-13-10.5-13 z" fill={accent} />
          <path d="M33 24 l-2.2 4.5 2.4 2.5 -1.6 5.5" stroke="#090c12" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.75" />
          <circle cx="32" cy="40" r="3" fill="#ffffff" />
        </g>
      );
    case 'TOR': // Toronto North — Faceted Polaris Star
      return (
        <g>
          <path d="M32 11.5 l4.2 13.3 13.3 4.2 -13.3 4.2 -4.2 13.3 -4.2-13.3 -13.3-4.2 13.3-4.2 z" fill={accent} />
          <path d="M32 19 l2.4 7.6 7.6 2.4 -7.6 2.4 -2.4 7.6 -2.4-7.6 -7.6-2.4 7.6-2.4 z" fill="#ffffff" opacity="0.85" />
          <circle cx="32" cy="29" r="2.2" fill={accent} />
        </g>
      );
    case 'ATL': // Atlanta Peaks — Twin Summit & Rising Wing
      return (
        <g>
          <path d="M14 40.5 l11.5-20 6.5 10.5 5.5-9 12.5 18.5 z" fill={accent} />
          <path d="M25.5 20.5 l3.6 6.2 -3.6-1.4 -3.8 1.8 z M37.5 22 l3.2 5 -3.2-1.2 -2.8 1.4 z" fill="#ffffff" opacity="0.9" />
          <path d="M18 40.5 Q32 33 46 40.5" fill="none" stroke="#ffffff" strokeWidth="1.6" opacity="0.7" />
        </g>
      );
    case 'DET': // Detroit Axles — Precision Gear & Basketball Hub
      return (
        <g>
          <circle cx="32" cy="28.5" r="10.2" stroke={accent} strokeWidth="4.6" strokeDasharray="4.6 3.4" fill="none" />
          <circle cx="32" cy="28.5" r="7.2" fill="#0b0f17" stroke="#ffffff" strokeWidth="1.2" opacity="0.95" />
          <circle cx="32" cy="28.5" r="4.3" fill={accent} />
          <line x1="27.7" y1="28.5" x2="36.3" y2="28.5" stroke="#0b0f17" strokeWidth="1.1" />
          <line x1="32" y1="24.2" x2="32" y2="32.8" stroke="#0b0f17" strokeWidth="1.1" />
        </g>
      );
    case 'LAG': // Los Angeles Gold — Royal Showtime Crown
      return (
        <g>
          <path d="M16.5 36.5 l3-15.5 8.5 7 4-11.5 4 11.5 8.5-7 3 15.5 z" fill={accent} />
          <circle cx="19.5" cy="19.5" r="1.6" fill="#ffffff" />
          <circle cx="32" cy="15" r="1.9" fill="#ffffff" />
          <circle cx="44.5" cy="19.5" r="1.6" fill="#ffffff" />
          <rect x="17.5" y="38.2" width="29" height="3.4" rx="1.3" fill="#ffffff" opacity="0.92" />
        </g>
      );
    case 'SFS': // San Francisco Surge — Bridge Tower & Pacific Surge
      return (
        <g fill="none" strokeLinecap="round">
          <path d="M24 35 V17 M40 35 V17 M20 22 h24" stroke="#ffffff" strokeWidth="1.7" opacity="0.7" />
          <path d="M24 18 Q32 27 40 18" stroke={accent} strokeWidth="1.8" />
          <path d="M15.5 34.5 q8-10 16.5 0 t16.5 0" stroke={accent} strokeWidth="3" />
          <path d="M18.5 40 q6.8-7 13.5 0 t13.5 0" stroke="#ffffff" strokeWidth="2" opacity="0.85" />
        </g>
      );
    case 'DEN': // Denver Summit — High-Altitude Sun & Snow Peak
      return (
        <g>
          <circle cx="41.5" cy="18" r="4.6" fill={accent} />
          <path d="M14.5 40.5 l16.5-23 18.5 23 z" fill={accent} />
          <path d="M31 17.5 l6.5 9 -6.5-2.4 -6.2 2.4 z" fill="#ffffff" opacity="0.92" />
        </g>
      );
    case 'DAL': // Dallas Outlaws — Faceted Sheriff Lone Star
      return (
        <g>
          <path d="M32 12.5 l4.8 10.8 11.8 1.1 -8.9 7.8 2.7 11.5 -10.4-6.1 -10.4 6.1 2.7-11.5 -8.9-7.8 11.8-1.1 z" fill={accent} />
          <circle cx="32" cy="27.5" r="3.6" fill="#0b0f17" stroke="#ffffff" strokeWidth="1.2" />
        </g>
      );
    case 'PHX': // Phoenix Dunes — Rising Sun Wings & Desert Horizon
      return (
        <g>
          <circle cx="32" cy="22.5" r="6.2" fill="#ffffff" opacity="0.92" />
          <circle cx="32" cy="22.5" r="4.5" fill={accent} />
          <path d="M15 24 l10 4 -7 4 z M49 24 l-10 4 7 4 z" fill={accent} opacity="0.9" />
          <path d="M13.5 39.5 q11.5-11 21.5-3.5 t15.5-2 v5.5 z" fill={accent} />
        </g>
      );
    case 'SEA': // Seattle Emerald — Cut Emerald & Needle Spire
      return (
        <g>
          <path d="M23 15.5 h18 l8 10.5 -17 17.5 -17-17.5 z" fill={accent} />
          <path d="M23 15.5 l9 28 9-28 M15 26 h34" stroke="#064e3b" strokeWidth="1.6" fill="none" opacity="0.7" />
          <path d="M27 15.5 h10 l4 10.5 -9 11 -9-11 z" fill="#ffffff" opacity="0.24" />
        </g>
      );
    case 'HOU': // Houston Orbit — Planet, Orbital Ring & Rocket Vector
      return (
        <g>
          <circle cx="32" cy="28.5" r="7.8" fill={accent} />
          <ellipse cx="32" cy="28.5" rx="17.5" ry="6" transform="rotate(-20 32 28.5)" fill="none" stroke="#ffffff" strokeWidth="2.3" opacity="0.92" />
          <circle cx="45" cy="18" r="1.5" fill="#ffffff" />
          <circle cx="19" cy="20" r="1.1" fill={accent} />
        </g>
      );
    case 'MIN': // Minneapolis Frost — Nordic Frost Star
      return (
        <g stroke={accent} strokeWidth="2.6" strokeLinecap="round">
          <path d="M32 13.5 v29 M19.5 21 l25 14.5 M44.5 21 l-25 14.5" />
          <polygon points="32,21 38,28 32,35 26,28" fill="#ffffff" stroke="none" opacity="0.9" />
          <circle cx="32" cy="28" r="2.4" fill={accent} stroke="none" />
        </g>
      );
    default: // Pro Basketball Monogram for Custom Modded Teams
      return (
        <g>
          <circle cx="32" cy="27.5" r="12" fill="none" stroke={accent} strokeWidth="1.6" opacity="0.55" />
          <path d="M20 27.5 h24 M32 15.5 v24" stroke={accent} strokeWidth="1.1" opacity="0.35" />
          <text
            x="32"
            y="32.5"
            textAnchor="middle"
            fontSize="13.5"
            fontWeight="900"
            fontFamily="Barlow Condensed, Inter, sans-serif"
            letterSpacing="0.8"
            fill="#ffffff"
          >
            {abbr.slice(0, 3)}
          </text>
        </g>
      );
  }
}
