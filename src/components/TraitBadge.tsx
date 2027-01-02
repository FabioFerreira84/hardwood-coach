import {
  Crosshair,
  Crown,
  Flame,
  Layers,
  Shield,
  Snowflake,
  Timer,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type { Language, Trait } from '../types/game';
import { t } from '../i18n';

interface TraitBadgeProps {
  trait: Trait | null | undefined;
  language: Language;
  compact?: boolean;
}

const TRAIT_STYLE: Record<
  Trait,
  {
    icon: typeof Shield;
    cls: string;
    tip: Record<Language, string>;
  }
> = {
  '3&D': {
    icon: Crosshair,
    cls: 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300',
    tip: {
      'pt-BR': 'Especialista 3&D: alto volume de 3PT + pressão defensiva no perímetro',
      en: '3&D Wing: perimeter 3PT volume + lockdown wing defense',
    },
  },
  RimProtector: {
    icon: Shield,
    cls: 'bg-sky-500/15 border-sky-500/45 text-sky-300',
    tip: {
      'pt-BR': 'Protetor do Aro: reduz acerto rival no garrafão e dobra chance de toco',
      en: 'Rim Protector: lowers opponent paint FG% and boosts block rate',
    },
  },
  FloorGeneral: {
    icon: Crown,
    cls: 'bg-amber-500/15 border-amber-500/45 text-amber-300',
    tip: {
      'pt-BR': 'General de Quadra: reduz turnovers do time e eleva taxa de assistências',
      en: 'Floor General: lowers team turnovers and boosts team assist rate',
    },
  },
  Clutch: {
    icon: Snowflake,
    cls: 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200',
    tip: {
      'pt-BR': 'Gelo nas Veias (Clutch): +6 atributos nos últimos 2 min de jogo apertado',
      en: 'Ice in Veins (Clutch): +6 boost in final 2 minutes of close games',
    },
  },
  SixthMan: {
    icon: Zap,
    cls: 'bg-violet-500/15 border-violet-400/45 text-violet-300',
    tip: {
      'pt-BR': '6º Homem: +4 em todos os atributos saindo do banco',
      en: 'Sixth Man: +4 attribute boost coming off the bench',
    },
  },
  GlassCleaner: {
    icon: Layers,
    cls: 'bg-teal-500/15 border-teal-400/45 text-teal-300',
    tip: {
      'pt-BR': 'Limpador de Tábua: +35% peso na disputa de rebotes',
      en: 'Glass Cleaner: +35% rebounding dominance weight',
    },
  },
  Slasher: {
    icon: TrendingUp,
    cls: 'bg-rose-500/15 border-rose-400/45 text-rose-300',
    tip: {
      'pt-BR': 'Infiltrador: ataca o aro com agressividade e cava mais faltas',
      en: 'Slasher: attacks the rim relentlessly and draws shooting fouls',
    },
  },
  Microwave: {
    icon: Flame,
    cls: 'bg-orange-500/15 border-orange-400/45 text-orange-300',
    tip: {
      'pt-BR': 'Esquenta Rápido: ganha +4 nos atributos assim que passa de 10 pontos',
      en: 'Microwave: gains +4 hot-hand boost once reaching 10+ points',
    },
  },
  Q4Closer: {
    icon: Timer,
    cls: 'bg-amber-400/20 border-amber-300/60 text-amber-200',
    tip: {
      'pt-BR': 'Terror do 4ºQ: +7/+9 atributos e prioridade de ataque no último quarto vindo do banco',
      en: 'Q4 Closer: +7/+9 attribute & usage surge in the 4th quarter off the bench',
    },
  },
};

export function TraitBadge({ trait, language, compact = false }: TraitBadgeProps) {
  if (!trait) return null;
  const tr = t(language);
  const cfg = TRAIT_STYLE[trait];
  const Icon = cfg.icon;

  return (
    <span
      title={cfg.tip[language]}
      className={`inline-flex items-center gap-1 rounded-md border font-mono font-bold leading-none select-none shrink-0 ${cfg.cls} ${
        compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
      }`}
    >
      <Icon className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
      <span>{tr.traits[trait]}</span>
    </span>
  );
}
