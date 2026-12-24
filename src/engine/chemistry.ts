import type { Language, Player, Position, TeamTactics } from '../types/game';

export interface SynergyCombo {
  id: 'pick_and_roll' | 'spacing_3pt' | 'paint_wall' | 'bench_spark' | 'closer';
  active: boolean;
  label: Record<Language, string>;
  effect: Record<Language, string>;
  requirement: Record<Language, string>;
  bonus: {
    twoPct?: number;
    threePct?: number;
    defBoost?: number;
    rebBoost?: number;
    clutchBoost?: number;
  };
}

export interface RosterNeed {
  key: 'rim_protector' | 'floor_general' | 'spacing' | 'rebounder' | 'clutch' | 'sixth_man';
  filled: boolean;
  label: Record<Language, string>;
  posHint: Position[];
}

export interface TeamChemistryReport {
  score: number; // 0..100 overall synergy score
  combos: SynergyCombo[];
  needs: RosterNeed[];
  activeBonus: {
    twoPct: number;
    threePct: number;
    defBoost: number;
    rebBoost: number;
    clutchBoost: number;
  };
  playbookFit: number; // 0..100 fit of roster with current tactics
  bestPlaybookHint: Record<Language, string>;
}

export interface CandidateFit {
  score: number; // 0..100
  label: Record<Language, string>;
  color: 'emerald' | 'amber' | 'zinc';
  reasons: string[];
  replacesPlayer: Player | null;
  ovrDelta: number;
}

export function pickStartingFive(roster: Player[]): Player[] {
  const positions: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
  const sorted = [...roster].sort((a, b) => {
    const sa = a.targetMinutes * 0.45 + a.ovr * 0.55;
    const sb = b.targetMinutes * 0.45 + b.ovr * 0.55;
    return sb - sa;
  });
  const used = new Set<string>();
  const result: Player[] = [];
  for (const pos of positions) {
    const exact = sorted.find((p) => !used.has(p.id) && p.pos === pos);
    const sec = !exact ? sorted.find((p) => !used.has(p.id) && p.secondaryPos === pos) : undefined;
    const fallback = !exact && !sec ? sorted.find((p) => !used.has(p.id)) : undefined;
    const chosen = exact ?? sec ?? fallback;
    if (chosen) {
      used.add(chosen.id);
      result.push(chosen);
    }
  }
  return result;
}

export function analyzeTeamChemistry(
  roster: Player[],
  tactics: TeamTactics,
): TeamChemistryReport {
  const starters = pickStartingFive(roster);
  const starterIds = new Set(starters.map((p) => p.id));
  const bench = roster.filter((p) => !starterIds.has(p.id));

  const hasRim = roster.some((p) => p.trait === 'RimProtector' || (p.pos === 'C' && p.attrs.def >= 78));
  const hasGeneral = roster.some((p) => p.trait === 'FloorGeneral' || (p.pos === 'PG' && p.attrs.ply >= 80));
  const shooters = starters.filter((p) => p.trait === '3&D' || p.attrs.tpt >= 76);
  const hasRebounder = roster.some((p) => p.trait === 'GlassCleaner' || p.attrs.reb >= 82);
  const hasClutch = roster.some((p) => p.trait === 'Clutch');
  const hasSixth = bench.some((p) => p.trait === 'SixthMan' || p.trait === 'Microwave' || p.trait === 'Q4Closer');

  const startersHasGeneral = starters.some((p) => p.trait === 'FloorGeneral' || p.attrs.ply >= 78);
  const startersHasFinisher = starters.some(
    (p) => p.trait === 'Slasher' || p.trait === 'RimProtector' || p.tendency === 'Interior' || p.attrs.ins >= 80,
  );
  const startersHasRim = starters.some((p) => p.trait === 'RimProtector' || (p.pos === 'C' && p.attrs.def >= 78));
  const startersHasGlass = starters.some((p) => p.trait === 'GlassCleaner' || p.attrs.reb >= 80);

  const combos: SynergyCombo[] = [
    {
      id: 'pick_and_roll',
      active: startersHasGeneral && startersHasFinisher,
      label: { 'pt-BR': 'Pick & Roll Letal', en: 'Lethal Pick & Roll' },
      effect: { 'pt-BR': '+2.0% aproveitamento de 2PT', en: '+2.0% 2PT efficiency' },
      requirement: { 'pt-BR': 'Criador (PLY ≥ 78 / General) + Finalizador/Garrafão', en: 'Playmaker (PLY ≥ 78 / Floor General) + Finisher/Big' },
      bonus: { twoPct: 0.02 },
    },
    {
      id: 'spacing_3pt',
      active: shooters.length >= 2,
      label: { 'pt-BR': 'Espaçamento 3PT', en: '3PT Floor Spacing' },
      effect: { 'pt-BR': '+2.2% bola de 3 e +1.0% infiltração', en: '+2.2% 3PT shooting & +1.0% paint' },
      requirement: { 'pt-BR': '2+ titulares com 3PT ≥ 76 ou trait 3&D', en: '2+ starters with 3PT ≥ 76 or 3&D trait' },
      bonus: { threePct: 0.022, twoPct: 0.01 },
    },
    {
      id: 'paint_wall',
      active: startersHasRim && startersHasGlass,
      label: { 'pt-BR': 'Muralha do Garrafão', en: 'No-Fly Zone Paint' },
      effect: { 'pt-BR': '+2.0 defesa e +8% peso em rebote', en: '+2.0 defense & +8% rebounding' },
      requirement: { 'pt-BR': 'Protetor de Aro + Limpador de Rebote', en: 'Rim Protector + Glass Cleaner' },
      bonus: { defBoost: 2.0, rebBoost: 0.08 },
    },
    {
      id: 'bench_spark',
      active: hasSixth,
      label: { 'pt-BR': 'Banco de Fogo', en: 'Microwave Bench' },
      effect: { 'pt-BR': '+1.2% aproveitamento geral', en: '+1.2% overall shooting' },
      requirement: { 'pt-BR': '6º Homem ou Esquenta Rápido no banco', en: 'Sixth Man or Microwave off the bench' },
      bonus: { twoPct: 0.012, threePct: 0.012 },
    },
    {
      id: 'closer',
      active: hasClutch,
      label: { 'pt-BR': 'Fechador de Jogo', en: 'Crunch-Time Closer' },
      effect: { 'pt-BR': '+3.0 no Clutch Time (últimos 2 min)', en: '+3.0 boost in Clutch Time (final 2 min)' },
      requirement: { 'pt-BR': 'Pelo menos 1 jogador com trait Decisivo (Clutch)', en: 'At least 1 player with Clutch trait' },
      bonus: { clutchBoost: 3.0 },
    },
  ];

  const needs: RosterNeed[] = [
    { key: 'rim_protector', filled: hasRim, label: { 'pt-BR': 'Protetor de Aro', en: 'Rim Protector' }, posHint: ['C', 'PF'] },
    { key: 'floor_general', filled: hasGeneral, label: { 'pt-BR': 'General / Criador', en: 'Floor General' }, posHint: ['PG', 'SG'] },
    { key: 'spacing', filled: shooters.length >= 2, label: { 'pt-BR': 'Arremesso 3PT (2+)', en: '3PT Spacing (2+)' }, posHint: ['SG', 'SF'] },
    { key: 'rebounder', filled: hasRebounder, label: { 'pt-BR': 'Limpador de Rebote', en: 'Glass Cleaner' }, posHint: ['PF', 'C'] },
    { key: 'clutch', filled: hasClutch, label: { 'pt-BR': 'Decisivo (Clutch)', en: 'Clutch Closer' }, posHint: ['PG', 'SG', 'SF'] },
    { key: 'sixth_man', filled: hasSixth, label: { 'pt-BR': '6º Homem', en: 'Sixth Man' }, posHint: ['PG', 'SG', 'SF'] },
  ];

  const activeBonus = combos.reduce(
    (acc, c) => {
      if (!c.active) return acc;
      acc.twoPct += c.bonus.twoPct ?? 0;
      acc.threePct += c.bonus.threePct ?? 0;
      acc.defBoost += c.bonus.defBoost ?? 0;
      acc.rebBoost += c.bonus.rebBoost ?? 0;
      acc.clutchBoost += c.bonus.clutchBoost ?? 0;
      return acc;
    },
    { twoPct: 0, threePct: 0, defBoost: 0, rebBoost: 0, clutchBoost: 0 },
  );

  // Playbook fit based on actual starter attributes
  const avg3pt = starters.reduce((s, p) => s + p.attrs.tpt, 0) / Math.max(1, starters.length);
  const avgIns = starters.reduce((s, p) => s + p.attrs.ins, 0) / Math.max(1, starters.length);
  const avgDef = starters.reduce((s, p) => s + p.attrs.def, 0) / Math.max(1, starters.length);
  const avgPhy = starters.reduce((s, p) => s + p.attrs.phy, 0) / Math.max(1, starters.length);
  const maxIso = Math.max(...starters.map((p) => p.ovr), 70);

  let playbookFit = 60;
  if (tactics.offense === 'Perimeter') playbookFit = Math.round(Math.min(100, Math.max(30, (avg3pt - 52) * 2.4)));
  else if (tactics.offense === 'Paint') playbookFit = Math.round(Math.min(100, Math.max(30, (avgIns - 52) * 2.4)));
  else if (tactics.offense === 'Iso') playbookFit = Math.round(Math.min(100, Math.max(30, (maxIso - 62) * 3.0)));
  else playbookFit = Math.round(Math.min(100, Math.max(40, ((avg3pt + avgIns) / 2 - 50) * 2.1)));

  if (tactics.pace === 'Fast' && avgPhy >= 76) playbookFit = Math.min(100, playbookFit + 8);
  if (tactics.defense === 'Drop' && hasRim) playbookFit = Math.min(100, playbookFit + 8);
  if (tactics.defense === 'Switch' && avgDef >= 75) playbookFit = Math.min(100, playbookFit + 8);

  const bestPlaybookHint: Record<Language, string> =
    avg3pt > avgIns + 4
      ? { 'pt-BR': 'Melhor jogada p/ seu elenco: Drive & Kick (Perímetro)', en: 'Best playbook fit: Drive & Kick (Perimeter)' }
      : avgIns > avg3pt + 4
      ? { 'pt-BR': 'Melhor jogada p/ seu elenco: Post-Up (Garrafão)', en: 'Best playbook fit: Post-Up (Paint)' }
      : maxIso >= 88
      ? { 'pt-BR': 'Melhor jogada p/ seu elenco: Isolamento na Estrela', en: 'Best playbook fit: Star Isolation' }
      : { 'pt-BR': 'Melhor jogada p/ seu elenco: Equilibrado (Pick & Roll)', en: 'Best playbook fit: Balanced (Pick & Roll)' };

  const activeCount = combos.filter((c) => c.active).length;
  const filledCount = needs.filter((n) => n.filled).length;
  const score = Math.round(Math.min(100, (activeCount / combos.length) * 50 + (filledCount / needs.length) * 30 + (playbookFit / 100) * 20));

  return { score, combos, needs, activeBonus, playbookFit, bestPlaybookHint };
}

export function evaluateCandidateFit(
  candidate: Player,
  roster: Player[],
  tactics: TeamTactics,
  lang: Language,
): CandidateFit {
  const report = analyzeTeamChemistry(roster, tactics);
  const samePos = roster
    .filter((p) => p.pos === candidate.pos)
    .sort((a, b) => b.ovr - a.ovr);
  const replacesPlayer = samePos[0] ?? null;
  const ovrDelta = replacesPlayer ? candidate.ovr - replacesPlayer.ovr : 10;

  let score = 50;
  const reasons: string[] = [];

  if (ovrDelta >= 4) {
    score += 24;
    reasons.push(lang === 'pt-BR' ? `Upgrade titular (+${ovrDelta} OVR)` : `Starter upgrade (+${ovrDelta} OVR)`);
  } else if (ovrDelta >= 0) {
    score += 12;
    reasons.push(lang === 'pt-BR' ? `Nível titular (${ovrDelta >= 0 ? '+' : ''}${ovrDelta} OVR)` : `Starter caliber (${ovrDelta >= 0 ? '+' : ''}${ovrDelta} OVR)`);
  } else if (ovrDelta <= -7) {
    score -= 18;
    reasons.push(lang === 'pt-BR' ? 'Abaixo do titular atual' : 'Below current starter');
  }

  // Fills a missing team need!
  for (const need of report.needs) {
    if (need.filled) continue;
    if (
      (need.key === 'rim_protector' && (candidate.trait === 'RimProtector' || (candidate.pos === 'C' && candidate.attrs.def >= 76))) ||
      (need.key === 'floor_general' && (candidate.trait === 'FloorGeneral' || (candidate.pos === 'PG' && candidate.attrs.ply >= 78))) ||
      (need.key === 'spacing' && (candidate.trait === '3&D' || candidate.attrs.tpt >= 76)) ||
      (need.key === 'rebounder' && (candidate.trait === 'GlassCleaner' || candidate.attrs.reb >= 80)) ||
      (need.key === 'clutch' && candidate.trait === 'Clutch') ||
      (need.key === 'sixth_man' && (candidate.trait === 'SixthMan' || candidate.trait === 'Microwave' || candidate.trait === 'Q4Closer'))
    ) {
      score += 20;
      reasons.push(lang === 'pt-BR' ? `Cobre falta: ${need.label['pt-BR']}` : `Fills need: ${need.label.en}`);
    }
  }

  if (tactics.offense === 'Perimeter' && candidate.attrs.tpt >= 78) {
    score += 10;
    reasons.push(lang === 'pt-BR' ? 'Encaixa no esquema 3PT' : 'Fits 3PT scheme');
  }
  if (tactics.offense === 'Paint' && candidate.attrs.ins >= 78) {
    score += 10;
    reasons.push(lang === 'pt-BR' ? 'Encaixa no esquema Garrafão' : 'Fits Paint scheme');
  }

  score = Math.max(15, Math.min(99, score));
  const color: CandidateFit['color'] = score >= 75 ? 'emerald' : score >= 52 ? 'amber' : 'zinc';
  const label: Record<Language, string> =
    score >= 75
      ? { 'pt-BR': 'Encaixe Perfeito', en: 'Strong Fit' }
      : score >= 52
      ? { 'pt-BR': 'Bom Complemento', en: 'Solid Fit' }
      : { 'pt-BR': 'Redundante', en: 'Redundant' };

  return { score, label, color, reasons, replacesPlayer, ovrDelta };
}
