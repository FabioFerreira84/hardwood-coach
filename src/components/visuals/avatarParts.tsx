export const SKIN_PALETTE: Array<{ base: string; shadow: string; highlight: string }> = [
  { base: '#f5d0b5', shadow: '#d9a482', highlight: '#ffe7d6' },
  { base: '#eab893', shadow: '#c78e66', highlight: '#fad4b8' },
  { base: '#d49a6a', shadow: '#ad7244', highlight: '#e8b68e' },
  { base: '#b5784a', shadow: '#8c552d', highlight: '#cc9366' },
  { base: '#8d5733', shadow: '#663b1e', highlight: '#a86f48' },
  { base: '#6b3f23', shadow: '#4a2914', highlight: '#855333' },
  { base: '#4f2d18', shadow: '#331b0c', highlight: '#694026' },
];

export const HAIR_PALETTE = [
  '#141110',
  '#231b17',
  '#3b281c',
  '#5e3f28',
  '#8c5828',
  '#1b1d24',
  '#7c2d12',
  '#a16207',
];

export function renderHairBack(style: number, hairColor: string) {
  if (style === 2) {
    // Full Rounded Afro back halo
    return <circle cx="32" cy="22" r="16.2" fill={hairColor} />;
  }
  if (style === 3) {
    // Hanging Locs / Dreads behind ears & neck
    return (
      <g fill={hairColor}>
        <rect x="16" y="21" width="3.6" height="20" rx="1.8" />
        <rect x="19.5" y="23" width="3.2" height="19" rx="1.6" />
        <rect x="41.3" y="23" width="3.2" height="19" rx="1.6" />
        <rect x="44.4" y="21" width="3.6" height="20" rx="1.8" />
      </g>
    );
  }
  if (style === 8) {
    // Top-knot / Bun
    return <circle cx="32" cy="9.5" r="4.6" fill={hairColor} />;
  }
  return null;
}

export function renderHairFront(style: number, hairColor: string, isVeteranGray: boolean) {
  const accentGray = isVeteranGray ? '#94a3b8' : hairColor;
  switch (style) {
    case 0: // Crisp Taper Fade
      return (
        <g>
          <path d="M19.5 23 C20 12.5, 44 12.5, 44.5 23 C42 17.5, 22 17.5, 19.5 23 Z" fill={hairColor} />
          {isVeteranGray && <path d="M19.5 23 C20 19, 22 18, 23 21 Z M44.5 23 C44 19, 42 18, 41 21 Z" fill={accentGray} />}
        </g>
      );
    case 1: // Pro High-Top Flat-Top
      return (
        <g>
          <path d="M20.5 22 L21.5 9.5 H42.5 L43.5 22 C40.5 17.5, 23.5 17.5, 20.5 22 Z" fill={hairColor} />
          <line x1="22" y1="11" x2="42" y2="11" stroke="#ffffff" strokeOpacity="0.12" strokeWidth="1" />
        </g>
      );
    case 2: // Afro Front Line
      return <path d="M18.5 23 C19 13, 45 13, 45.5 23 C41.5 18.2, 22.5 18.2, 18.5 23 Z" fill={hairColor} />;
    case 3: // Locs / Dreads Crown + Gold Beads
      return (
        <g>
          <path d="M18.5 23 C19 11.5, 45 11.5, 45.5 23 C42 17.5, 22 17.5, 18.5 23 Z" fill={hairColor} />
          <rect x="16" y="37.5" width="3.6" height="1.5" rx="0.5" fill="#fbbf24" />
          <rect x="44.4" y="37.5" width="3.6" height="1.5" rx="0.5" fill="#fbbf24" />
        </g>
      );
    case 4: // Braided Cornrows
      return (
        <g stroke={hairColor} strokeWidth="2.1" strokeLinecap="round" fill="none">
          <path d="M21 22 C22 14, 24 13, 25 12" />
          <path d="M25.5 20.5 C26.5 13.5, 28 12.5, 29 11.5" />
          <path d="M32 19.5 V11" />
          <path d="M38.5 20.5 C37.5 13.5, 36 12.5, 35 11.5" />
          <path d="M43 22 C42 14, 40 13, 39 12" />
        </g>
      );
    case 5: // Curly Burst Fade
      return (
        <g fill={hairColor}>
          <circle cx="24" cy="15.5" r="4.2" />
          <circle cx="29" cy="13.8" r="4.6" />
          <circle cx="35" cy="13.8" r="4.6" />
          <circle cx="40" cy="15.5" r="4.2" />
          <circle cx="32" cy="15" r="4.5" />
        </g>
      );
    case 6: // Shaved Bald with Arena Dome Specular Highlight
      return (
        <path
          d="M24 16.5 Q32 13 39 16.5"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.28"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      );
    case 7: // Textured Crop with Eyebrow/Hairline Slit
      return (
        <g>
          <path d="M19.5 22.5 C19.5 12, 44.5 12, 44.5 22.5 L41 18.5 L32 17.5 L23 18.5 Z" fill={hairColor} />
          <line x1="23.5" y1="14.5" x2="25" y2="19" stroke="#eab893" strokeOpacity="0.45" strokeWidth="1" />
        </g>
      );
    case 8: // Pulled-back Top-Knot Hairline
      return <path d="M19.8 23 C20.5 13.5, 43.5 13.5, 44.2 23 C41 18, 23 18, 19.8 23 Z" fill={hairColor} />;
    default: // Faux-Hawk / Mohawk Burst
      return <path d="M25 20 L27.5 9.5 L32 7.8 L36.5 9.5 L39 20 C35.5 17.5, 28.5 17.5, 25 20 Z" fill={accentGray} />;
  }
}

export function renderFacialHair(style: number, color: string, jawRx: number) {
  switch (style) {
    case 1: // Full Boxed Pro Beard + Mustache
      return (
        <g fill={color} opacity="0.88">
          <path d={`M${32 - jawRx + 1.2} 31.5 C${32 - jawRx + 2} 42.5, ${32 + jawRx - 2} 42.5, ${32 + jawRx - 1.2} 31.5 C39 36.5, 25 36.5, ${32 - jawRx + 1.2} 31.5 Z`} />
          <path d="M27.2 33.8 Q32 32.2 36.8 33.8" stroke={color} strokeWidth="1.9" strokeLinecap="round" fill="none" />
        </g>
      );
    case 2: // Circle Goatee
      return (
        <g fill="none" stroke={color} strokeWidth="1.7" opacity="0.86">
          <path d="M27.8 34 Q32 32.4 36.2 34" strokeLinecap="round" />
          <path d="M28.2 34.5 V38.5 Q32 40.5 35.8 38.5 V34.5" />
        </g>
      );
    case 3: // Classic Mustache + Soul Patch
      return (
        <g fill={color} opacity="0.88">
          <path d="M27 34.2 Q32 32 37 34.2 Q32 33.6 27 34.2 Z" stroke={color} strokeWidth="1.4" />
          <rect x="31" y="37.2" width="2" height="2.2" rx="0.8" />
        </g>
      );
    case 4: // Chinstrap Fade
      return (
        <path
          d={`M${32 - jawRx + 1.4} 30.5 C${32 - jawRx + 2.5} 41.2, ${32 + jawRx - 2.5} 41.2, ${32 + jawRx - 1.4} 30.5`}
          fill="none"
          stroke={color}
          strokeWidth="2.1"
          opacity="0.82"
        />
      );
    case 5: // Heavy Veteran Beard
      return (
        <path
          d={`M${32 - jawRx + 0.8} 30.5 C${32 - jawRx + 1.5} 44.5, ${32 + jawRx - 1.5} 44.5, ${32 + jawRx - 0.8} 30.5 C39.5 35.8, 24.5 35.8, ${32 - jawRx + 0.8} 30.5 Z`}
          fill={color}
          opacity="0.92"
        />
      );
    default:
      return null;
  }
}
