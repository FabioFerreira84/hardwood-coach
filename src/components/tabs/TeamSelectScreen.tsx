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
    <div className="min-h-screen arena-header-bg px-4 py-8">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-amber-400 mb-1">
              <Flame className="w-3.5 h-3.5" />
              Dark Arena • 16 Franchises
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-wide text-white">
              {tr.appName}
            </h1>
            <p className="text-sm text-zinc-400 mt-1">{tr.tagline}</p>
          </div>
          <button
            onClick={onToggleLanguage}
            className="px-3 py-1.5 rounded-lg bg-[#151a24] border border-[#232a38] text-xs font-semibold text-zinc-200 hover:border-amber-500/50 flex items-center gap-1.5"
          >
            <Globe className="w-3.5 h-3.5 text-amber-400" />
            {language === 'pt-BR' ? 'PT-BR' : 'EN'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">
            {tr.misc.chooseTeam}
          </h2>
          <button
            onClick={() => onSelectTeam(templates[Math.floor(Math.random() * templates.length)].id)}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs shadow-lg"
          >
            {language === 'pt-BR' ? 'Jogar Agora (Franquia Rápida)' : 'Quick Start (Random Team)'}
          </button>
        </div>

        {(['East', 'West'] as const).map((conf) => (
          <div key={conf} className="mb-6">
            <div className="text-xs font-mono uppercase tracking-widest text-amber-400 mb-2.5">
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
