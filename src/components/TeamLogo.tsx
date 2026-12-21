import type { Team } from '../types/game';

interface TeamLogoProps {
  team: Pick<Team, 'abbr' | 'color' | 'accent'>;
  size?: 'sm' | 'md' | 'lg';
}

export function TeamLogo({ team, size = 'md' }: TeamLogoProps) {
  const dims =
    size === 'sm'
      ? 'w-7 h-7 text-[10px] rounded-md'
      : size === 'lg'
      ? 'w-14 h-14 text-base rounded-xl'
      : 'w-10 h-10 text-xs rounded-lg';

  return (
    <div
      className={`${dims} shrink-0 flex items-center justify-center font-display font-extrabold tracking-wider text-white border shadow-inner`}
      style={{
        background: `linear-gradient(145deg, ${team.color} 0%, #0b0e14 135%)`,
        borderColor: `${team.accent}66`,
      }}
    >
      {team.abbr}
    </div>
  );
}
