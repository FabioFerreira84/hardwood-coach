import { AlertTriangle, Pencil, Shield, Sparkles, Users, Zap } from 'lucide-react';
import type {
  CustomPlay,
  DefensiveScheme,
  Language,
  OffensiveFocus,
  TacticalPace,
} from '../../types/game';
import { t } from '../../i18n';
import type { LiveMatchSession } from '../../engine/matchEngine';
import {
  applyQuickLineupPreset,
  buildTimeoutAssistantReport,
  getTeamPlaybook,
} from '../../engine/match/playbook';

interface TimeoutHuddlePanelProps {
  session: LiveMatchSession;
  userSide: 'home' | 'away';
  language: Language;
  onChangeTactics: (patch: { pace?: TacticalPace; defense?: DefensiveScheme; offense?: OffensiveFocus }) => void;
  onArmAtoPlay: (play: CustomPlay | null) => void;
  onSetDoubleTeam: (rivalPlayerId: string | null) => void;
  onOpenPlayDesigner: () => void;
  onQuickRotation: (mode: 'fresh' | 'starters' | 'protect_fouls') => void;
  onResumeMatch: () => void;
}

export function TimeoutHuddlePanel({
  session,
  userSide,
  language,
  onChangeTactics,
  onArmAtoPlay,
  onSetDoubleTeam,
  onOpenPlayDesigner,
  onQuickRotation,
  onResumeMatch,
}: TimeoutHuddlePanelProps) {
  const tr = t(language);
  const userState = userSide === 'home' ? session.home : session.away;
  const rivalState = userSide === 'home' ? session.away : session.home;
  const rivalOn = rivalState.players.filter((p) => p.onCourt);
  const playbook = getTeamPlaybook(userState.team);
  const report = buildTimeoutAssistantReport(session, userSide);

  return (
    <div className="px-3 sm:px-4 py-3 bg-gradient-to-b from-amber-500/15 to-[#0c1018] border-b border-amber-500/45 space-y-3 text-xs">
      {/* Header & Resume */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-amber-300 font-bold">
          <Shield className="w-4 h-4 text-amber-400" />
          <span>
            {language === 'pt-BR'
              ? `Prancheta do Pedido de Tempo (${userState.team.abbr}) — Fôlego Recuperado!`
              : `Timeout Coach Huddle (${userState.team.abbr}) — Stamina Boosted!`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenPlayDesigner}
            className="px-2.5 py-1 rounded-lg bg-[#151a24] hover:bg-[#1e2636] border border-amber-500/45 text-amber-300 font-semibold flex items-center gap-1"
          >
            <Pencil className="w-3.5 h-3.5" />
            {language === 'pt-BR' ? 'Desenhar ATO' : 'Draw ATO Play'}
          </button>
          <button
            onClick={onResumeMatch}
            className="px-3.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-extrabold"
          >
            {language === 'pt-BR' ? 'Voltar p/ Quadra ▶' : 'Resume Game ▶'}
          </button>
        </div>
      </div>

      {/* 1. Assistant Coach Live Scouting Report */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {report.bullets.map((b, idx) => (
          <div
            key={idx}
            className="rounded-xl p-2.5 bg-[#0e131d]/95 border border-amber-500/25 text-[11px] text-zinc-200 flex items-start gap-2"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>{b[language]}</span>
          </div>
        ))}
      </div>

      {/* 2. ATO Set Play Selector (One-Shot Execution Boost on Next Possession!) */}
      <div className="rounded-xl p-2.5 bg-[#0e131d] border border-[#253044] space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" />
            {language === 'pt-BR'
              ? 'Jogada ATO (Saída de Tempo: +5.5% acerto e -35% erro na próxima posse)'
              : 'ATO Set Play (+5.5% make & -35% turnover boost on next possession)'}
          </span>
          {report.weakRivalDefender && (
            <span className="text-[10px] font-mono text-emerald-300">
              {language === 'pt-BR'
                ? `Alvo ideal: ${report.weakRivalDefender.slotPos} (DEF ${report.weakRivalDefender.def})`
                : `Best target: ${report.weakRivalDefender.slotPos} (DEF ${report.weakRivalDefender.def})`}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {playbook.map((pl) => {
            const isArmed = userState.atoPlay?.id === pl.id;
            const hitsMismatch = report.weakRivalDefender?.slotPos === pl.targetSlot;
            return (
              <button
                key={pl.id}
                onClick={() => onArmAtoPlay(isArmed ? null : pl)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition flex items-center gap-1 ${
                  isArmed
                    ? 'bg-amber-400 text-black border-amber-200 font-extrabold'
                    : hitsMismatch
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200 hover:bg-emerald-500/25'
                    : 'bg-[#151a24] border-[#2a3345] text-zinc-200 hover:border-amber-500/50'
                }`}
              >
                <span>{pl.name}</span>
                <span className="font-mono text-[9px] opacity-80">→{pl.targetSlot}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Schemes, Double-Team & 1-Click Lineup Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={userState.team.tactics.pace}
            onChange={(e) => onChangeTactics({ pace: e.target.value as TacticalPace })}
            className="bg-[#0e1219] border border-[#2a3345] rounded-lg px-2 py-1 text-[11px] text-white"
          >
            {(['Fast', 'Balanced', 'Slow'] as const).map((v) => (
              <option key={v} value={v}>
                {tr.tactics.pace}: {tr.tactics[v]}
              </option>
            ))}
          </select>

          <select
            value={userState.team.tactics.defense}
            onChange={(e) => onChangeTactics({ defense: e.target.value as DefensiveScheme })}
            className="bg-[#0e1219] border border-[#2a3345] rounded-lg px-2 py-1 text-[11px] text-white"
          >
            {(['ManToMan', 'Zone', 'Switch', 'Drop'] as const).map((v) => (
              <option key={v} value={v}>
                {tr.tactics.defense}: {tr.tactics[v]}
              </option>
            ))}
          </select>

          <select
            value={userState.team.tactics.offense}
            onChange={(e) => onChangeTactics({ offense: e.target.value as OffensiveFocus })}
            className="bg-[#0e1219] border border-[#2a3345] rounded-lg px-2 py-1 text-[11px] text-white"
          >
            {(['Balanced', 'Perimeter', 'Paint', 'Iso'] as const).map((v) => (
              <option key={v} value={v}>
                {tr.tactics.offense}: {tr.tactics[v]}
              </option>
            ))}
          </select>

          {/* Defensive Double-Team Assignment */}
          <select
            value={userState.doubleTeamPlayerId ?? ''}
            onChange={(e) => onSetDoubleTeam(e.target.value || null)}
            className="bg-[#0e1219] border border-red-500/40 rounded-lg px-2 py-1 text-[11px] text-red-200"
          >
            <option value="">
              {language === 'pt-BR' ? 'Marcação Dupla: Nenhuma' : 'Double-Team: None'}
            </option>
            {rivalOn.map((rp) => (
              <option key={rp.player.id} value={rp.player.id}>
                {language === 'pt-BR' ? 'Dobrar 2x:' : 'Double 2x:'} {rp.player.name.split(' ').slice(-1)[0]} ({rp.slotPos} • {rp.line.pts}p)
              </option>
            ))}
          </select>
        </div>

        {/* 1-Click Coaching Lineup Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => onQuickRotation('fresh')}
            className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold flex items-center gap-1"
          >
            <Zap className="w-3 h-3" />
            {language === 'pt-BR' ? '5 Descansados' : 'Fresh 5'}
          </button>
          <button
            onClick={() => onQuickRotation('starters')}
            className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[10px] font-bold flex items-center gap-1"
          >
            <Users className="w-3 h-3" />
            {language === 'pt-BR' ? 'Força Máxima' : 'Best 5'}
          </button>
          {report.foulTroublePlayers.length > 0 && (
            <button
              onClick={() => onQuickRotation('protect_fouls')}
              className="px-2 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-[10px] font-bold"
            >
              {language === 'pt-BR' ? 'Poupar Pendurados' : 'Save Foul Trouble'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export { applyQuickLineupPreset };
