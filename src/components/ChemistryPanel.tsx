import { CheckCircle2, AlertTriangle, Zap } from 'lucide-react';
import type { Language, Player, TeamTactics } from '../types/game';
import { analyzeTeamChemistry } from '../engine/chemistry';

interface ChemistryPanelProps {
  roster: Player[];
  tactics: TeamTactics;
  language: Language;
  onApplyPlaybook: (next: Partial<TeamTactics>) => void;
}

const PLAYBOOK_PRESETS: Array<{
  id: string;
  label: Record<Language, string>;
  desc: Record<Language, string>;
  tactics: Partial<TeamTactics>;
}> = [
  {
    id: 'pnr',
    label: { 'pt-BR': 'Pick & Roll Central', en: 'High Pick & Roll' },
    desc: { 'pt-BR': 'Ritmo equilibrado + ataque balanceado', en: 'Balanced pace + attack' },
    tactics: { pace: 'Balanced', offense: 'Balanced', defense: 'ManToMan' },
  },
  {
    id: 'five_out',
    label: { 'pt-BR': 'Drive & Kick (3PT)', en: 'Drive & Kick (3PT)' },
    desc: { 'pt-BR': 'Corre a quadra e pune na bola de 3', en: 'Push pace and hunt open 3s' },
    tactics: { pace: 'Fast', offense: 'Perimeter', defense: 'Switch' },
  },
  {
    id: 'post_up',
    label: { 'pt-BR': 'Post-Up Garrafão', en: 'Paint & Post-Up' },
    desc: { 'pt-BR': 'Jogo cadenciado + proteção de aro', en: 'Slow grind + rim protection' },
    tactics: { pace: 'Slow', offense: 'Paint', defense: 'Drop' },
  },
  {
    id: 'iso_star',
    label: { 'pt-BR': 'Iso na Estrela', en: 'Star Isolation' },
    desc: { 'pt-BR': 'Bola na mão do seu craque + Zona 2-3', en: 'Feed your star + 2-3 Zone' },
    tactics: { pace: 'Slow', offense: 'Iso', defense: 'Zone' },
  },
];

export function ChemistryPanel({
  roster,
  tactics,
  language,
  onApplyPlaybook,
}: ChemistryPanelProps) {
  const report = analyzeTeamChemistry(roster, tactics);
  const scoreColor =
    report.score >= 70 ? 'text-emerald-400' : report.score >= 45 ? 'text-amber-400' : 'text-red-400';

  return (
    <div className="led-panel rounded-2xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            {language === 'pt-BR' ? 'Entrosamento & Encaixe do Elenco' : 'Chemistry & Roster Synergy'}
          </h3>
          <div className="text-xs text-zinc-400 mt-0.5">{report.bestPlaybookHint[language]}</div>
        </div>
        <div className="flex items-center gap-4 font-mono">
          <div className="text-right">
            <div className="text-[9px] text-zinc-500 uppercase">
              {language === 'pt-BR' ? 'Playbook' : 'Playbook Fit'}
            </div>
            <div className="text-base font-bold text-amber-300 tabular-nums">{report.playbookFit}%</div>
          </div>
          <div className="text-right">
            <div className="text-[9px] text-zinc-500 uppercase">
              {language === 'pt-BR' ? 'Entrosamento' : 'Synergy'}
            </div>
            <div className={`text-2xl font-extrabold tabular-nums ${scoreColor}`}>{report.score}%</div>
          </div>
        </div>
      </div>

      {/* Checklist of Essential Roles ("Temos protetor de aro?") */}
      <div>
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">
          {language === 'pt-BR' ? 'Pilares do Time (O que temos vs o que falta)' : 'Core Roster Roles (Have vs Missing)'}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
          {report.needs.map((need) => (
            <div
              key={need.key}
              className={`px-2.5 py-2 rounded-lg border text-[11px] flex items-center gap-1.5 ${
                need.filled
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                  : 'bg-red-500/10 border-red-500/35 text-red-300'
              }`}
            >
              {need.filled ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
              )}
              <div className="min-w-0 leading-tight">
                <div className="font-semibold truncate">{need.label[language]}</div>
                {!need.filled && (
                  <div className="text-[9px] font-mono opacity-80">
                    {language === 'pt-BR' ? 'Buscar' : 'Need'}: {need.posHint.join('/')}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Active & Locked Synergy Combos */}
      <div>
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">
          {language === 'pt-BR' ? 'Combos de Sinergia (Bônus Real em Quadra)' : 'Synergy Combos (Real On-Court Bonus)'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {report.combos.map((c) => (
            <div
              key={c.id}
              className={`rounded-xl p-2.5 border text-xs ${
                c.active
                  ? 'bg-amber-500/10 border-amber-500/50 text-amber-100'
                  : 'bg-[#10141c] border-[#232a38] text-zinc-500'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className={c.active ? 'text-amber-300' : 'text-zinc-400'}>{c.label[language]}</span>
                <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${c.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[#181e2a] text-zinc-500'}`}>
                  {c.active ? (language === 'pt-BR' ? 'ATIVO' : 'ACTIVE') : (language === 'pt-BR' ? 'BLOQ' : 'LOCKED')}
                </span>
              </div>
              <div className="text-[10px] mt-1">{c.active ? c.effect[language] : c.requirement[language]}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 1-Click Playbook Presets */}
      <div>
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">
          {language === 'pt-BR' ? 'Desenhar Jogada Rápida (Playbook)' : 'Quick Playbook Presets'}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PLAYBOOK_PRESETS.map((pb) => {
            const isSelected =
              tactics.pace === pb.tactics.pace &&
              tactics.offense === pb.tactics.offense &&
              tactics.defense === pb.tactics.defense;
            return (
              <button
                key={pb.id}
                onClick={() => onApplyPlaybook(pb.tactics)}
                className={`text-left px-3 py-2 rounded-xl border text-xs transition ${
                  isSelected
                    ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                    : 'bg-[#10141c] border-[#232a38] hover:border-amber-500/50 text-zinc-200'
                }`}
              >
                <div className="font-bold">{pb.label[language]}</div>
                <div className="text-[10px] text-zinc-400 mt-0.5">{pb.desc[language]}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
