import type { BoxScore, Language } from '../types/game';
import { formatPct } from './playerUtils';

export interface PostGameInsight {
  key: 'threePt' | 'rebounds' | 'turnovers' | 'fgPct' | 'freeThrows';
  edge: 'home' | 'away' | 'even';
  text: Record<Language, string>;
}

/**
 * Generates plain-language post-game tactical insights so players understand
 * WHY they won or lost instead of blaming "invisible math / RNG".
 */
export function buildPostGameInsights(box: BoxScore): PostGameInsight[] {
  const insights: PostGameInsight[] = [];

  const h = box.home;
  const a = box.away;

  // 1. 3PT Shooting Battle
  const h3 = h.tpa > 0 ? h.tpm / h.tpa : 0;
  const a3 = a.tpa > 0 ? a.tpm / a.tpa : 0;
  if (Math.abs(h.tpm - a.tpm) >= 3 || Math.abs(h3 - a3) >= 0.08) {
    const winner = h.tpm * 3 >= a.tpm * 3 ? h : a;
    const loser = winner === h ? a : h;
    insights.push({
      key: 'threePt',
      edge: winner === h ? 'home' : 'away',
      text: {
        'pt-BR': `Perímetro: ${winner.abbr} converteu ${winner.tpm}/${winner.tpa} (${formatPct(winner.tpm, winner.tpa)}) de 3 vs ${loser.tpm}/${loser.tpa} (${formatPct(loser.tpm, loser.tpa)}).`,
        en: `Perimeter: ${winner.abbr} hit ${winner.tpm}/${winner.tpa} (${formatPct(winner.tpm, winner.tpa)}) from 3 vs ${loser.tpm}/${loser.tpa} (${formatPct(loser.tpm, loser.tpa)}).`,
      },
    });
  }

  // 2. Rebounding Glass
  const rebDiff = h.reb - a.reb;
  if (Math.abs(rebDiff) >= 5) {
    const winner = rebDiff > 0 ? h : a;
    const loser = rebDiff > 0 ? a : h;
    insights.push({
      key: 'rebounds',
      edge: rebDiff > 0 ? 'home' : 'away',
      text: {
        'pt-BR': `Garrafão/Rebotes: ${winner.abbr} dominou as tábuas (${winner.reb} × ${loser.reb}), gerando mais posses.`,
        en: `Glass Battle: ${winner.abbr} controlled the boards (${winner.reb} vs ${loser.reb}), creating extra possessions.`,
      },
    });
  }

  // 3. Turnovers
  const tovDiff = a.tov - h.tov; // positive means home protected the ball better
  if (Math.abs(tovDiff) >= 4) {
    const cleaner = tovDiff > 0 ? h : a;
    const sloppy = tovDiff > 0 ? a : h;
    insights.push({
      key: 'turnovers',
      edge: tovDiff > 0 ? 'home' : 'away',
      text: {
        'pt-BR': `Cuidado com a bola: ${cleaner.abbr} cometeu só ${cleaner.tov} TOV vs ${sloppy.tov} de ${sloppy.abbr}.`,
        en: `Ball Security: ${cleaner.abbr} had only ${cleaner.tov} TOV vs ${sloppy.tov} by ${sloppy.abbr}.`,
      },
    });
  }

  // 4. Overall FG% efficiency fallback
  if (insights.length < 2) {
    const hFg = h.fga > 0 ? h.fgm / h.fga : 0;
    const aFg = a.fga > 0 ? a.fgm / a.fga : 0;
    const better = hFg >= aFg ? h : a;
    const worse = better === h ? a : h;
    insights.push({
      key: 'fgPct',
      edge: better === h ? 'home' : 'away',
      text: {
        'pt-BR': `Eficiência geral: ${better.abbr} acertou ${formatPct(better.fgm, better.fga)} de quadra vs ${formatPct(worse.fgm, worse.fga)}.`,
        en: `Efficiency: ${better.abbr} shot ${formatPct(better.fgm, better.fga)} FG vs ${formatPct(worse.fgm, worse.fga)}.`,
      },
    });
  }

  // 5. Free Throws
  if (Math.abs(h.ftm - a.ftm) >= 6) {
    const winner = h.ftm > a.ftm ? h : a;
    const loser = winner === h ? a : h;
    insights.push({
      key: 'freeThrows',
      edge: winner === h ? 'home' : 'away',
      text: {
        'pt-BR': `Agressividade no aro: ${winner.abbr} pontuou ${winner.ftm} vezes no lance livre vs ${loser.ftm}.`,
        en: `Rim Pressure: ${winner.abbr} made ${winner.ftm} free throws vs ${loser.ftm}.`,
      },
    });
  }

  return insights.slice(0, 3);
}
