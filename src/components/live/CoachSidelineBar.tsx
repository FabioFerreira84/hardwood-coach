import { Megaphone, Pencil, ShieldAlert } from 'lucide-react';
import type { DefensiveScheme, Language, TacticalPace } from '../../types/game';
import { t } from '../../i18n';
import type { LiveMatchSession } from '../../engine/matchEngine';
import { getTeamPlaybook } from '../../engine/match/playbook';

interface CoachSidelineBarProps {
  session: LiveMatchSession;
  userSide: 'home' | 'away';
  language: Language;
  onSelectActivePlay: (playId: string | null) => void;
  onChangeTactics: (patch: { pace?: TacticalPace; defense?: DefensiveScheme }) => void;
  onSetDoubleTeam: (rivalPlayerId: string | null) => void;
  onOpenPlayDesigner: () => void;
}

export function CoachSidelineBar({
  session,
  userSide,
  language,
  onSelectActivePlay,
  onChangeTactics,
  onSetDoubleTeam,
  onOpenPlayDesigner,
}: CoachSidelineBarProps) {
  const tr = t(language);
  const userState = userSide === 'home' ? session.home : session.away;
  const rivalState = userSide === 'home' ? session.away : session.home;
  const rivalOn = rivalState.players.filter((p) => p.onCourt);
  const playbook = getTeamPlaybook(userState.team);

  if (session.finished) return null;

  return (
    <div className="rounded-xl bg-[#0e131c] border border-[#232c3d] px-3 py-2 space-y-2">
      {/* Row 1: Sideline Playcalling (No Timeout Required!) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-amber-400">
          <Megaphone className="w-3.5 h-3.5" />
          <span>{language === 'pt-BR' ? 'Beira da Quadra (Cantar Jogada):' : 'Sideline Playcall:'}</span>
        </div>

        <button
          onClick={onOpenPlayDesigner}
          className="px-2 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-mono text-[10px] font-bold flex items-center gap-1"
        >
          <Pencil className="w-3 h-3" />
          {language === 'pt-BR' ? 'Prancheta / Desenhar' : 'Clipboard / Draw'}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => onSelectActivePlay(null)}
          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
            userState.activePlayId === null
              ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-bold'
              : 'bg-[#151a24] border-[#263042] text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {language === 'pt-BR' ? 'Fluxo Livre' : 'Free Flow'}
        </button>

        {playbook.map((pl) => {
          const active = userState.activePlayId === pl.id;
          return (
            <button
              key={pl.id}
              onClick={() => onSelectActivePlay(active ? null : pl.id)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition flex items-center gap-1 ${
                active
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-bold'
                  : 'bg-[#151a24] border-[#263042] text-zinc-300 hover:border-amber-500/40'
              }`}
            >
              <span>{pl.name}</span>
              <span className="font-mono text-[9px] text-amber-400/90">→{pl.targetSlot}</span>
            </button>
          );
        })}
      </div>

      {/* Row 2: Instant Defensive & Pace Shouts */}
      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#1b2230] text-[11px]">
        <div className="flex items-center gap-1 text-[10px] font-mono text-zinc-400">
          <ShieldAlert className="w-3.5 h-3.5 text-sky-400" />
          <span>{language === 'pt-BR' ? 'Ajuste Ao Vivo:' : 'Live Shout:'}</span>
        </div>

        <select
          value={userState.team.tactics.pace}
          onChange={(e) => onChangeTactics({ pace: e.target.value as TacticalPace })}
          className="bg-[#141923] border border-[#263042] rounded-md px-2 py-0.5 text-[11px] text-zinc-200"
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
          className="bg-[#141923] border border-[#263042] rounded-md px-2 py-0.5 text-[11px] text-zinc-200"
        >
          {(['ManToMan', 'Zone', 'Switch', 'Drop'] as const).map((v) => (
            <option key={v} value={v}>
              {tr.tactics.defense}: {tr.tactics[v]}
            </option>
          ))}
        </select>

        <select
          value={userState.doubleTeamPlayerId ?? ''}
          onChange={(e) => onSetDoubleTeam(e.target.value || null)}
          className={`bg-[#141923] rounded-md px-2 py-0.5 text-[11px] border ${
            userState.doubleTeamPlayerId
              ? 'border-red-500/60 text-red-200 font-semibold'
              : 'border-[#263042] text-zinc-300'
          }`}
        >
          <option value="">{language === 'pt-BR' ? 'Dobra (2x): Desligada' : 'Double-Team: Off'}</option>
          {rivalOn.map((rp) => (
            <option key={rp.player.id} value={rp.player.id}>
              2x {rp.player.name.split(' ').slice(-1)[0]} ({rp.slotPos} • {rp.line.pts}p)
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
