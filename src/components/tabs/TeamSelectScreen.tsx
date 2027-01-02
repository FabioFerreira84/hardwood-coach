import { Flame, Globe } from 'lucide-react';
import type { Language } from '../../types/game';
import { t } from '../../i18n';
import { createInitialTeams } from '../../data/teams';
import { TeamLogo } from '../TeamLogo';

interface TeamSelectScreenProps {
  language: Language;
  onToggleLanguage: () => void;
  onSelectTeam: (teamId: string) => void;
}

export function TeamSelectScreen({
  language,
  onToggleLanguage,
  onSelectTeam,
}: TeamSelectScreenProps) {
  const tr = t(language);
  const templates = createInitialTeams();

  return (
    <div className="min-h-screen arena-header-bg px-4 py-6 sm:py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Atmospheric Dark Arena Hero Banner */}
        <div className="relative rounded-2xl overflow-hidden border border-amber-500/30 bg-[#0b0e15] shadow-2xl">
          <img
            src="./assets/images/arena-hero.webp"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-35 select-none pointer-events-none"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#090b10] via-[#090b10]/75 to-transparent" />
          <div className="relative z-10 p-5 sm:p-7 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-amber-400 mb-1">
                <Flame className="w-3.5 h-3.5" />
                Dark Arena • 16 Franchises
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-wide text-white drop-shadow">
                {tr.appName}
              </h1>
              <p className="text-sm text-zinc-300 mt-1 max-w-md">{tr.tagline}</p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={onToggleLanguage}
                className="px-3 py-2 rounded-xl bg-[#151a24]/90 border border-[#2a3345] text-xs font-semibold text-zinc-200 hover:border-amber-500/50 flex items-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5 text-amber-400" />
                {language === 'pt-BR' ? 'PT-BR' : 'EN'}
              </button>
              <button
                onClick={() => onSelectTeam(templates[Math.floor(Math.random() * templates.length)].id)}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs shadow-lg"
              >
                {language === 'pt-BR' ? 'Jogar Agora (Franquia Rápida)' : 'Quick Start (Random Team)'}
              </button>
            </div>
          </div>
        </div>

        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">
          {tr.misc.chooseTeam}
        </h2>

        {(['East', 'West'] as const).map((conf) => (
          <div key={conf} className="space-y-2.5">
            <div className="text-xs font-mono uppercase tracking-widest text-amber-400">
              {conf === 'East' ? tr.east : tr.west}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {templates
                .filter((tm) => tm.conference === conf)
                .map((tm) => (
                  <button
                    key={tm.id}
                    onClick={() => onSelectTeam(tm.id)}
                    className="led-panel rounded-xl p-3.5 text-left hover:border-amber-500/70 transition group flex items-center gap-3"
                  >
                    <TeamLogo team={tm} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-zinc-400 truncate">{tm.city}</div>
                      <div className="font-display text-xl font-bold text-white group-hover:text-amber-300 truncate">
                        {tm.name}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-500 uppercase">
                        {tr.board[tm.boardProfile]}
                      </div>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
