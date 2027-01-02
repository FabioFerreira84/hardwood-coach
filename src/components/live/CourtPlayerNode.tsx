import type { LivePlayerState } from '../../engine/matchEngine';
import type { Spot } from './courtChoreography';

interface CourtPlayerNodeProps {
  playerState: LivePlayerState;
  spot: Spot;
  teamColor: string;
  teamAccent: string;
  isAway: boolean;
  isCarrier: boolean;
  isShooter: boolean;
  isDoubleTeamed: boolean;
  quarter: number;
}

export function CourtPlayerNode({
  playerState: p,
  spot,
  teamColor,
  teamAccent,
  isAway,
  isCarrier,
  isShooter,
  isDoubleTeamed,
  quarter,
}: CourtPlayerNodeProps) {
  const q4Hot = quarter >= 4 && p.player.trait === 'Q4Closer' && !p.startedGame;
  const outOfPos = p.slotPos !== p.player.pos;
  const ringStroke =
    p.line.pf >= 4 ? '#ef4444' : q4Hot ? '#fbbf24' : isAway ? '#f8fafc' : teamAccent;
  const stamColor = p.stamina < 40 ? '#ef4444' : p.stamina < 65 ? '#fbbf24' : '#34d399';
  const lastName = p.player.name.split(' ').slice(-1)[0];

  return (
    <g>
      {isDoubleTeamed && (
        <g>
          <circle
            cx={spot.x}
            cy={spot.y}
            r="7.4"
            fill="none"
            stroke="#ef4444"
            strokeWidth="0.7"
            strokeDasharray="1.8 1.2"
          />
          <text
            x={spot.x + 6.2}
            y={spot.y - 5.2}
            fill="#fca5a5"
            fontSize="3.3"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="800"
          >
            2x
          </text>
        </g>
      )}

      {isCarrier && (
        <circle
          cx={spot.x}
          cy={spot.y}
          r="6.7"
          fill="rgba(56, 189, 248, 0.16)"
          stroke="#38bdf8"
          strokeWidth="0.85"
        />
      )}

      <ellipse cx={spot.x} cy={spot.y + 4.5} rx="4.4" ry="1.5" fill="rgba(0,0,0,0.55)" />

      {q4Hot && (
        <g>
          <rect x={spot.x - 4.2} y={spot.y - 9.8} width="8.4" height="3.6" rx="1" fill="#f59e0b" />
          <text
            x={spot.x}
            y={spot.y - 7.2}
            textAnchor="middle"
            fill="#090b10"
            fontSize="2.7"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="800"
          >
            4Q
          </text>
        </g>
      )}

      <circle cx={spot.x} cy={spot.y} r={isShooter ? 5.2 : 4.8} fill="#05070c" />
      <circle
        cx={spot.x}
        cy={spot.y}
        r={isShooter ? 4.6 : 4.2}
        fill={teamColor}
        stroke={ringStroke}
        strokeWidth={isCarrier ? 0.95 : 0.75}
      />

      <text
        x={spot.x}
        y={spot.y + 1.25}
        textAnchor="middle"
        fill="#ffffff"
        fontSize="3.4"
        fontFamily="JetBrains Mono, monospace"
        fontWeight="800"
      >
        {p.slotPos}
      </text>

      <rect x={spot.x - 4.6} y={spot.y + 5.3} width="9.2" height="1.1" rx="0.55" fill="rgba(0,0,0,0.8)" />
      <rect
        x={spot.x - 4.6}
        y={spot.y + 5.3}
        width={Math.max(0.8, (Math.round(p.stamina) / 100) * 9.2)}
        height="1.1"
        rx="0.55"
        fill={stamColor}
      />

      <rect x={spot.x - 7.5} y={spot.y + 6.8} width="15" height="3.6" rx="1" fill="rgba(5,7,12,0.82)" />
      <text
        x={spot.x}
        y={spot.y + 9.4}
        textAnchor="middle"
        fill={isCarrier ? '#7dd3fc' : '#f4f4f5'}
        fontSize="2.75"
        fontFamily="JetBrains Mono, monospace"
        fontWeight="700"
      >
        {lastName.slice(0, 8)}
      </text>
      {outOfPos && (
        <text
          x={spot.x + 6.2}
          y={spot.y + 3.8}
          fill="#fcd34d"
          fontSize="2.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          {p.player.pos}
        </text>
      )}
    </g>
  );
}
