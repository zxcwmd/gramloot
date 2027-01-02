import type { Rarity } from '../types';

export interface RarityStyle {
  label: string;
  text: string;
  border: string;
  glow: string;
  bg: string;
  gradient: string;
  order: number;
}

export const RARITY_STYLES: Record<Rarity, RarityStyle> = {
  common: {
    label: 'Common',
    text: 'text-rarity-common',
    border: 'border-rarity-common/30',
    glow: 'shadow-[0_0_24px_-8px_rgba(154,167,180,0.55)]',
    bg: 'bg-rarity-common/10',
    gradient: 'from-rarity-common/20 to-transparent',
    order: 0,
  },
  uncommon: {
    label: 'Uncommon',
    text: 'text-rarity-uncommon',
    border: 'border-rarity-uncommon/35',
    glow: 'shadow-[0_0_26px_-6px_rgba(74,222,128,0.6)]',
    bg: 'bg-rarity-uncommon/10',
    gradient: 'from-rarity-uncommon/25 to-transparent',
    order: 1,
  },
  rare: {
    label: 'Rare',
    text: 'text-rarity-rare',
    border: 'border-rarity-rare/40',
    glow: 'shadow-[0_0_30px_-6px_rgba(56,189,248,0.7)]',
    bg: 'bg-rarity-rare/10',
    gradient: 'from-rarity-rare/25 to-transparent',
    order: 2,
  },
  epic: {
    label: 'Epic',
    text: 'text-rarity-epic',
    border: 'border-rarity-epic/40',
    glow: 'shadow-[0_0_32px_-6px_rgba(168,85,247,0.75)]',
    bg: 'bg-rarity-epic/10',
    gradient: 'from-rarity-epic/30 to-transparent',
    order: 3,
  },
  legendary: {
    label: 'Legendary',
    text: 'text-rarity-legendary',
    border: 'border-rarity-legendary/45',
    glow: 'shadow-[0_0_36px_-4px_rgba(245,181,68,0.8)]',
    bg: 'bg-rarity-legendary/10',
    gradient: 'from-rarity-legendary/30 to-transparent',
    order: 4,
  },
};

export const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export function rarityStyle(rarity: Rarity): RarityStyle {
  return RARITY_STYLES[rarity] ?? RARITY_STYLES.common;
}

/** Цвет частиц для анимаций наград. */
export const RARITY_PARTICLES: Record<Rarity, string[]> = {
  common: ['#9AA7B4', '#CBD5E1'],
  uncommon: ['#4ADE80', '#86EFAC'],
  rare: ['#38BDF8', '#7DD3FC'],
  epic: ['#A855F7', '#D8B4FE'],
  legendary: ['#FBBF24', '#FDE68A'],
};
