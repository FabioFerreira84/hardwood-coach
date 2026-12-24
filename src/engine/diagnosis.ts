import type { BoxScore, Language } from '../types/game';
import { formatPct } from './playerUtils';

export interface PostGameInsight {
  key: 'threePt' | 'rebounds' | 'turnovers' | 'fgPct' | 'freeThrows' | 'q4Swing' | 'bench' | 'fatigueLoad';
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

  // 6. Q4 Swing
  if (h.quarterScores.length >= 4 && a.quarterScores.length >= 4) {
    const q4Diff = h.quarterScores[3] - a.quarterScores[3];
    if (Math.abs(q4Diff) >= 7) {
      const closer = q4Diff > 0 ? h : a;
      const faded = closer === h ? a : h;
      insights.push({
        key: 'q4Swing',
        edge: closer === h ? 'home' : 'away',
        text: {
          'pt-BR': `Decisão no 4ºQ: ${closer.abbr} venceu o último quarto por ${closer.quarterScores[3]} × ${faded.quarterScores[3]}.`,
          en: `Q4 Decider: ${closer.abbr} won the 4th quarter ${closer.quarterScores[3]}–${faded.quarterScores[3]}.`,
        },
      });
    }
  }

  // 7. Fatigue / heavy minutes warning
  const heavyHome = [...h.players].sort((x, y) => y.minutes - x.minutes)[0];
  const heavyAway = [...a.players].sort((x, y) => y.minutes - x.minutes)[0];
  const heavy = (heavyHome?.minutes ?? 0) >= (heavyAway?.minutes ?? 0) ? heavyHome : heavyAway;
  const heavyAbbr = heavy === heavyHome ? h.abbr : a.abbr;
  if (heavy && heavy.minutes >= 36.5 && box.overtimes === 0) {
    insights.push({
      key: 'fatigueLoad',
      edge: 'even',
      text: {
        'pt-BR': `Sobrecarga: ${heavy.name} (${heavyAbbr}) jogou ${heavy.minutes.toFixed(1)} min — fique de olho na fadiga.`,
        en: `Workload Alert: ${heavy.name} (${heavyAbbr}) played ${heavy.minutes.toFixed(1)} min — watch fatigue.`,
      },
    });
  }

  // 8. Bench depth contribution
  const hBench = [...h.players].sort((x, y) => y.minutes - x.minutes).slice(5).reduce((s, p) => s + p.pts, 0);
  const aBench = [...a.players].sort((x, y) => y.minutes - x.minutes).slice(5).reduce((s, p) => s + p.pts, 0);
  if (Math.abs(hBench - aBench) >= 12) {
    const deeper = hBench > aBench ? h : a;
    insights.push({
      key: 'bench',
      edge: deeper === h ? 'home' : 'away',
      text: {
        'pt-BR': `Força do banco: reservas de ${deeper.abbr} fizeram ${Math.max(hBench, aBench)} pts vs ${Math.min(hBench, aBench)}.`,
        en: `Bench Impact: ${deeper.abbr}'s reserves scored ${Math.max(hBench, aBench)} pts vs ${Math.min(hBench, aBench)}.`,
      },
    });
  }

  return insights.slice(0, 4);
}
