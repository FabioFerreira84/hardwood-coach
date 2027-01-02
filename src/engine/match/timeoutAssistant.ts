import type { Language, Position } from '../../types/game';
import { clamp } from '../../utils/rng';
import { addEvent, POSITIONS, type LiveMatchSession, type LivePlayerState } from './types';
import { ensureFiveOnCourt, getAvailableBench, getOnCourt, isFoulTrouble, posPenalty } from './lineup';
import type { DefensiveScheme, OffensiveFocus } from '../../types/game';

export interface TimeoutAssistantReport {
  hotRival: { playerId: string; name: string; slotPos: Position; pts: number; fgm: number; fga: number } | null;
  weakRivalDefender: { playerId: string; name: string; slotPos: Position; def: number } | null;
  tiredPlayers: Array<{ playerId: string; name: string; slotPos: Position; stamina: number }>;
  foulTroublePlayers: Array<{ playerId: string; name: string; slotPos: Position; pf: number }>;
  suggestedDefense: DefensiveScheme | null;
  suggestedOffense: OffensiveFocus | null;
  bullets: Array<Record<Language, string>>;
}

export function buildTimeoutAssistantReport(
  session: LiveMatchSession,
  userSide: 'home' | 'away',
): TimeoutAssistantReport {
  const user = userSide === 'home' ? session.home : session.away;
  const rival = userSide === 'home' ? session.away : session.home;
  const userOn = getOnCourt(user);
  const rivalOn = getOnCourt(rival);
  const bullets: Array<Record<Language, string>> = [];

  const topRival = [...rivalOn].sort((a, b) => b.line.pts - a.line.pts)[0] ?? null;
  const hotThreshold = session.quarter <= 2 ? 9 : 14;
  const hotRival =
    topRival && topRival.line.pts >= hotThreshold
      ? {
          playerId: topRival.player.id,
          name: topRival.player.name,
          slotPos: topRival.slotPos,
          pts: topRival.line.pts,
          fgm: topRival.line.fgm,
          fga: topRival.line.fga,
        }
      : null;

  if (hotRival && user.doubleTeamPlayerId !== hotRival.playerId) {
    bullets.push({
      'pt-BR': `Alerta Quente: ${hotRival.name} (${hotRival.slotPos}) já tem ${hotRival.pts} pts (${hotRival.fgm}/${hotRival.fga}). Considere Dobrar Marcação nele!`,
      en: `Hot Hand Alert: ${hotRival.name} (${hotRival.slotPos}) has ${hotRival.pts} pts (${hotRival.fgm}/${hotRival.fga}). Consider Double-Teaming him!`,
    });
  }

  const weakestDef = [...rivalOn].sort((a, b) => a.player.attrs.def - b.player.attrs.def)[0] ?? null;
  const weakRivalDefender = weakestDef
    ? {
        playerId: weakestDef.player.id,
        name: weakestDef.player.name,
        slotPos: weakestDef.slotPos,
        def: weakestDef.player.attrs.def,
      }
    : null;

  if (weakRivalDefender) {
    bullets.push({
      'pt-BR': `Alvo de Mismatch: ${weakRivalDefender.name} marca a posição ${weakRivalDefender.slotPos} (DEF ${weakRivalDefender.def}). Desenhe a jogada ATO para seu ${weakRivalDefender.slotPos}!`,
      en: `Mismatch Target: ${weakRivalDefender.name} guards ${weakRivalDefender.slotPos} (DEF ${weakRivalDefender.def}). Draw your ATO play for your ${weakRivalDefender.slotPos}!`,
    });
  }

  const rivalTpa = rival.players.reduce((s, p) => s + p.line.tpa, 0);
  const rivalTpm = rival.players.reduce((s, p) => s + p.line.tpm, 0);
  const rivalReb = rival.players.reduce((s, p) => s + p.line.reb, 0);
  const userReb = user.players.reduce((s, p) => s + p.line.reb, 0);
  const userTov = user.players.reduce((s, p) => s + p.line.tov, 0);

  let suggestedDefense: DefensiveScheme | null = null;
  let suggestedOffense: OffensiveFocus | null = null;

  if (rivalTpa >= 6 && rivalTpm / rivalTpa >= 0.41 && (user.team.tactics.defense === 'Zone' || user.team.tactics.defense === 'Drop')) {
    suggestedDefense = 'Switch';
    bullets.push({
      'pt-BR': `Perímetro vazando: ${rival.team.abbr} está ${rivalTpm}/${rivalTpa} de 3PT contra sua ${user.team.tactics.defense === 'Zone' ? 'Zona' : 'cobertura Drop'}. Mude para Troca Total (Switch)!`,
      en: `Perimeter leak: ${rival.team.abbr} is ${rivalTpm}/${rivalTpa} from 3 against ${user.team.tactics.defense}. Switch to Switch All!`,
    });
  } else if (rivalReb - userReb >= 5 && user.team.tactics.defense === 'Switch') {
    suggestedDefense = 'Drop';
    bullets.push({
      'pt-BR': `Garrafão exposto: ${rival.team.abbr} vence os rebotes por ${rivalReb}×${userReb}. Proteger Garrafão (Drop) estanca o aro.`,
      en: `Glass deficit: ${rival.team.abbr} leads rebounds ${rivalReb}–${userReb}. Drop coverage protects the paint.`,
    });
  }

  if (userTov >= 8 && user.team.tactics.offense === 'Iso') {
    suggestedOffense = 'Balanced';
    bullets.push({
      'pt-BR': `Excesso de erros: ${userTov} turnovers forçando Isolamento. Circule a bola com Pick & Roll / Equilibrado.`,
      en: `Ball security alert: ${userTov} turnovers running Iso. Move the ball with Balanced / Pick & Roll.`,
    });
  } else if (rival.team.tactics.defense === 'Zone' && user.team.tactics.offense !== 'Perimeter') {
    suggestedOffense = 'Perimeter';
    bullets.push({
      'pt-BR': `Leitura da Defesa: ${rival.team.abbr} fechou em Zona 2-3! Puna com Drive & Kick / Perímetro (3PT).`,
      en: `Defense Read: ${rival.team.abbr} is in 2-3 Zone! Punish them with Drive & Kick / Perimeter 3PT.`,
    });
  }

  const tiredPlayers = userOn
    .filter((p) => p.stamina < 58)
    .map((p) => ({ playerId: p.player.id, name: p.player.name, slotPos: p.slotPos, stamina: clamp(Math.round(p.stamina), 0, 100) }));

  const foulTroublePlayers = userOn
    .filter((p) => isFoulTrouble(p, session.quarter) || p.line.pf >= 4)
    .map((p) => ({ playerId: p.player.id, name: p.player.name, slotPos: p.slotPos, pf: p.line.pf }));

  if (bullets.length === 0) {
    bullets.push({
      'pt-BR': 'Jogo equilibrado. Aproveite o tempo para armar uma Jogada ATO (+bônus de execução na próxima posse).',
      en: 'Even battle. Use this huddle to arm an ATO Set Play (+execution boost on next possession).',
    });
  }

  return {
    hotRival,
    weakRivalDefender,
    tiredPlayers,
    foulTroublePlayers,
    suggestedDefense,
    suggestedOffense,
    bullets: bullets.slice(0, 3),
  };
}

export function applyQuickLineupPreset(
  session: LiveMatchSession,
  side: 'home' | 'away',
  mode: 'fresh' | 'starters' | 'protect_fouls',
): number {
  const state = side === 'home' ? session.home : session.away;
  ensureFiveOnCourt(state);
  let swaps = 0;

  if (mode === 'protect_fouls') {
    const endangered = getOnCourt(state).filter((p) => isFoulTrouble(p, session.quarter) || p.line.pf >= 4);
    for (const outP of endangered) {
      const bench = getAvailableBench(state).filter((b) => !isFoulTrouble(b, session.quarter) && b.line.pf < 4);
      if (bench.length === 0) break;
      const best = [...bench].sort(
        (a, b) =>
          b.player.ovr * 0.6 + b.stamina * 0.4 - posPenalty(b.player, outP.slotPos) * 4 -
          (a.player.ovr * 0.6 + a.stamina * 0.4 - posPenalty(a.player, outP.slotPos) * 4),
      )[0];
      if (!best) continue;
      const slot = outP.slotPos;
      outP.onCourt = false;
      outP.lastSubMin = outP.line.minutes;
      best.onCourt = true;
      best.slotPos = slot;
      best.lastSubMin = best.line.minutes;
      swaps++;
    }
  } else {
    const eligible = state.players.filter((p) => !p.line.fouledOut);
    if (eligible.length >= 5) {
      const prevIds = new Set(getOnCourt(state).map((p) => p.player.id));
      const used = new Set<string>();
      const chosen: Array<{ p: LivePlayerState; slot: Position }> = [];

      for (const slot of POSITIONS) {
        let best: LivePlayerState | null = null;
        let bestVal = -Infinity;
        for (const cand of eligible) {
          if (used.has(cand.player.id)) continue;
          const score =
            mode === 'fresh'
              ? cand.stamina * 0.72 + cand.player.ovr * 0.42 - posPenalty(cand.player, slot) * 3.5
              : cand.player.ovr * 0.85 +
                cand.stamina * 0.25 +
                (cand.startedGame ? 5 : 0) +
                (session.quarter >= 4 && (cand.player.trait === 'Clutch' || cand.player.trait === 'Q4Closer') ? 8 : 0) -
                posPenalty(cand.player, slot) * 3.5;
          if (score > bestVal) {
            bestVal = score;
            best = cand;
          }
        }
        if (best) {
          used.add(best.player.id);
          chosen.push({ p: best, slot });
        }
      }

      if (chosen.length === 5) {
        for (const pl of state.players) {
          const entry = chosen.find((c) => c.p.player.id === pl.player.id);
          if (entry) {
            if (!pl.onCourt) {
              pl.lastSubMin = pl.line.minutes;
              if (!prevIds.has(pl.player.id)) swaps++;
            }
            pl.onCourt = true;
            pl.slotPos = entry.slot;
          } else {
            if (pl.onCourt) pl.lastSubMin = pl.line.minutes;
            pl.onCourt = false;
          }
        }
      }
    }
  }

  if (swaps > 0) {
    const label =
      mode === 'fresh'
        ? { 'pt-BR': 'Quinteto Descansado', en: 'Fresh Five' }
        : mode === 'starters'
        ? { 'pt-BR': 'Força Máxima / Titulares', en: 'Best / Clutch Five' }
        : { 'pt-BR': 'Proteção contra Faltas', en: 'Foul-Trouble Protection' };
    addEvent(session, {
      quarter: session.quarter,
      clockSec: session.clockSec,
      teamId: state.team.id,
      type: 'SUB',
      text: {
        'pt-BR': `Rotação Técnica (${state.team.abbr}): ${label['pt-BR']} (${swaps} troca${swaps > 1 ? 's' : ''}).`,
        en: `Coach Rotation (${state.team.abbr}): ${label.en} (${swaps} sub${swaps > 1 ? 's' : ''}).`,
      },
    });
  }

  ensureFiveOnCourt(state);
  return swaps;
}
