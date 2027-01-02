import { useState } from 'react';
import { Check, Pencil, Plus, Sparkles, Target, X } from 'lucide-react';
import type {
  CustomPlay,
  DefensiveScheme,
  Language,
  PlayActionType,
  PlayZone,
  Player,
  Position,
} from '../types/game';
import {
  DEFAULT_PLAYBOOK,
  evaluatePlayExecution,
  getPlayChoreography,
  PLAY_ACTION_LABELS,
  PLAY_ZONE_LABELS,
} from '../engine/match/playbook';
import { pickStartingLineup } from '../engine/match/lineup';
import type { LivePlayerState } from '../engine/match/types';
import { HalfCourtWhiteboardSvg, type ClickRole } from './live/HalfCourtWhiteboardSvg';

interface PlayDesignerModalProps {
  playbook: CustomPlay[];
  roster: Player[];
  liveOnCourt?: LivePlayerState[];
  rivalDefense?: DefensiveScheme;
  isTimeoutAtoMode?: boolean;
  language: Language;
  onSavePlaybook: (nextPlaybook: CustomPlay[], selectedPlay: CustomPlay) => void;
  onArmAto?: (play: CustomPlay, nextPlaybook: CustomPlay[]) => void;
  onClose: () => void;
}

const POSITIONS: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
const ACTIONS: PlayActionType[] = ['PnR', 'DriveKick', 'Floppy3PT', 'PostSplit', 'HornsIso'];
const ZONES: PlayZone[] = ['paint', 'mid', 'top3', 'wing3', 'corner3'];

function buildMockLiveFive(roster: Player[]): LivePlayerState[] {
  const healthy = roster.filter((p) => (p.injuryGamesLeft ?? 0) <= 0 && !p.inGLeague);
  const pool = healthy.length >= 5 ? healthy : roster;
  return pickStartingLineup(pool).map(({ player, slot }) => ({
    player,
    slotPos: slot,
    onCourt: true,
    startedGame: true,
    lastSubMin: 0,
    stamina: 95,
    line: {
      playerId: player.id,
      name: player.name,
      pos: player.pos,
      minutes: 0,
      pts: 0,
      reb: 0,
      ast: 0,
      stl: 0,
      blk: 0,
      tov: 0,
      pf: 0,
      fgm: 0,
      fga: 0,
      tpm: 0,
      tpa: 0,
      ftm: 0,
      fta: 0,
      fouledOut: false,
    },
  }));
}

export function PlayDesignerModal({
  playbook,
  roster,
  liveOnCourt,
  rivalDefense = 'ManToMan',
  isTimeoutAtoMode = false,
  language,
  onSavePlaybook,
  onArmAto,
  onClose,
}: PlayDesignerModalProps) {
  const initialList = playbook.length > 0 ? playbook : DEFAULT_PLAYBOOK;
  const [list, setList] = useState<CustomPlay[]>(() => initialList.map((p) => ({ ...p })));
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [clickRole, setClickRole] = useState<ClickRole>('target');

  const current = list[selectedIdx] ?? list[0];
  const five = liveOnCourt && liveOnCourt.length >= 5 ? liveOnCourt : buildMockLiveFive(roster);
  const evalMod = evaluatePlayExecution(current, five, rivalDefense, isTimeoutAtoMode);
  const choreo = getPlayChoreography(current, true);

  const updateCurrent = (patch: Partial<CustomPlay>) => {
    setList((prev) => prev.map((item, idx) => (idx === selectedIdx ? { ...item, ...patch } : item)));
  };

  const handleSlotClickOnBoard = (slot: Position) => {
    if (clickRole === 'initiator') {
      updateCurrent({ initiatorSlot: slot });
      setClickRole('screener');
    } else if (clickRole === 'screener') {
      updateCurrent({ screenerSlot: slot });
      setClickRole('target');
    } else {
      updateCurrent({ targetSlot: slot });
    }
  };

  const handleAddNewPlay = () => {
    if (list.length >= 6) return;
    const next: CustomPlay = {
      id: `custom_${Date.now().toString(36)}`,
      name: language === 'pt-BR' ? `Jogada #${list.length + 1}` : `Custom Set #${list.length + 1}`,
      action: 'PnR',
      initiatorSlot: 'PG',
      screenerSlot: 'C',
      targetSlot: 'SG',
      preferredZone: 'wing3',
    };
    const updated = [...list, next];
    setList(updated);
    setSelectedIdx(updated.length - 1);
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="led-panel rounded-2xl w-full max-w-4xl max-h-[93vh] flex flex-col overflow-hidden border border-amber-500/40">
        <div className="px-4 py-3 arena-header-bg border-b border-[#232a38] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Pencil className="w-4 h-4 text-amber-400" />
            <div>
              <h2 className="font-display text-xl font-extrabold text-white tracking-wide">
                {language === 'pt-BR' ? 'Prancheta Tática — Desenhar Jogada' : 'Coach Clipboard — Play Designer'}
              </h2>
              <p className="text-[11px] text-zinc-400">
                {language === 'pt-BR'
                  ? 'Clique nos jogadores e zonas na quadra para definir quem arma, bloqueia e finaliza.'
                  : 'Click players and court zones to assign ball-handler, screener, and target finisher.'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-[#151a24] border border-[#232a38] text-zinc-400 hover:text-white" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7">
            <HalfCourtWhiteboardSvg
              current={current}
              five={five}
              choreo={choreo}
              fitScore={evalMod.fitScore}
              clickRole={clickRole}
              language={language}
              onChangeClickRole={setClickRole}
              onSlotClick={handleSlotClickOnBoard}
              onZoneClick={(zone) => updateCurrent({ preferredZone: zone })}
            />
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    {language === 'pt-BR' ? 'Seu Playbook' : 'Your Playbook'} ({list.length}/6)
                  </span>
                  {list.length < 6 && (
                    <button
                      onClick={handleAddNewPlay}
                      className="px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[10px] font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      {language === 'pt-BR' ? 'Nova Jogada' : 'New Play'}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {list.map((pl, idx) => (
                    <button
                      key={pl.id}
                      onClick={() => setSelectedIdx(idx)}
                      className={`text-left px-2.5 py-1.5 rounded-lg border text-xs truncate transition ${
                        idx === selectedIdx
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                          : 'bg-[#10141c] border-[#232a38] text-zinc-300 hover:border-zinc-500'
                      }`}
                    >
                      {pl.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 bg-[#10141c] border border-[#232a38] rounded-xl p-3">
                <div>
                  <label className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                    {language === 'pt-BR' ? 'Nome da Jogada' : 'Play Name'}
                  </label>
                  <input
                    type="text"
                    maxLength={28}
                    value={current.name}
                    onChange={(e) => updateCurrent({ name: e.target.value })}
                    className="w-full bg-[#151a24] border border-[#2a3345] rounded-lg px-2.5 py-1.5 text-xs text-white font-semibold"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                    {language === 'pt-BR' ? 'Conceito Tático' : 'Tactical Action'}
                  </label>
                  <select
                    value={current.action}
                    onChange={(e) => updateCurrent({ action: e.target.value as PlayActionType })}
                    className="w-full bg-[#151a24] border border-[#2a3345] rounded-lg px-2.5 py-1.5 text-xs text-white"
                  >
                    {ACTIONS.map((act) => (
                      <option key={act} value={act}>{PLAY_ACTION_LABELS[act][language]}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {([
                    { key: 'initiatorSlot' as const, label: language === 'pt-BR' ? 'Armador' : 'Handler', cls: 'text-sky-300' },
                    { key: 'screenerSlot' as const, label: language === 'pt-BR' ? 'Bloqueio' : 'Screener', cls: 'text-amber-300' },
                    { key: 'targetSlot' as const, label: language === 'pt-BR' ? 'Finalizador' : 'Finisher', cls: 'text-emerald-300' },
                  ]).map((fld) => (
                    <div key={fld.key}>
                      <label className={`text-[10px] font-mono ${fld.cls} block mb-1`}>{fld.label}</label>
                      <select
                        value={current[fld.key]}
                        onChange={(e) => updateCurrent({ [fld.key]: e.target.value as Position })}
                        className="w-full bg-[#151a24] border border-[#2a3345] rounded-lg px-2 py-1 text-xs text-white font-mono"
                      >
                        {POSITIONS.map((pos) => <option key={pos} value={pos}>{pos}</option>)}
                      </select>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                    {language === 'pt-BR' ? 'Zona Alvo do Arremesso' : 'Target Shot Zone'}
                  </label>
                  <select
                    value={current.preferredZone}
                    onChange={(e) => updateCurrent({ preferredZone: e.target.value as PlayZone })}
                    className="w-full bg-[#151a24] border border-[#2a3345] rounded-lg px-2.5 py-1.5 text-xs text-white"
                  >
                    {ZONES.map((z) => <option key={z} value={z}>{PLAY_ZONE_LABELS[z][language]}</option>)}
                  </select>
                </div>
              </div>

              <div className="rounded-xl p-2.5 bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-100 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-emerald-300">
                  <Target className="w-3.5 h-3.5" />
                  {language === 'pt-BR' ? 'Impacto Tático Simulado' : 'Simulated Tactical Impact'}
                </div>
                <div className="font-mono text-[10px] text-zinc-200">
                  2PT: {evalMod.twoPctBonus >= 0 ? '+' : ''}{(evalMod.twoPctBonus * 100).toFixed(1)}% •{' '}
                  3PT: {evalMod.threePctBonus >= 0 ? '+' : ''}{(evalMod.threePctBonus * 100).toFixed(1)}% •{' '}
                  TOV: {evalMod.tovBonus <= 0 ? '' : '+'}{(evalMod.tovBonus * 100).toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {onArmAto && (
                <button
                  onClick={() => onArmAto(current, list)}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow"
                >
                  <Sparkles className="w-4 h-4" />
                  {language === 'pt-BR' ? `Armar "${current.name}" como Jogada ATO (+Bônus!)` : `Arm "${current.name}" as ATO Play (+Boost!)`}
                </button>
              )}
              <button
                onClick={() => onSavePlaybook(list, current)}
                className="w-full py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/50 text-emerald-200 font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                {language === 'pt-BR' ? 'Salvar Playbook & Ativar Jogada' : 'Save Playbook & Set Active'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
