import type { ItemTemplate, Rarity } from './types';

export const STARTER_BALANCE = 12_450;
export const DAILY_BONUS_BASE = 500;
export const DAILY_STREAK_MAX = 7;

export function dailyBonusForStreak(streakDay: number): number {
  // день 1..7 (и дальше по кругу): 500, 650, 800, 1000, 1250, 1500, 2500
  const table = [500, 650, 800, 1000, 1250, 1500, 2500];
  const idx = Math.min(Math.max(streakDay, 1), DAILY_STREAK_MAX) - 1;
  return table[idx];
}

export const RARITY_META: Record<
  Rarity,
  { label: string; color: string; bg: string; border: string; glow: string }
> = {
  common: {
    label: 'Обычный',
    color: '#8ea3bc',
    bg: 'rgba(142,163,188,.14)',
    border: 'rgba(142,163,188,.35)',
    glow: 'rgba(142,163,188,.25)',
  },
  rare: {
    label: 'Редкий',
    color: '#2aabee',
    bg: 'rgba(42,171,238,.14)',
    border: 'rgba(42,171,238,.45)',
    glow: 'rgba(42,171,238,.35)',
  },
  epic: {
    label: 'Эпический',
    color: '#c084fc',
    bg: 'rgba(168,85,247,.16)',
    border: 'rgba(168,85,247,.5)',
    glow: 'rgba(168,85,247,.4)',
  },
  legendary: {
    label: 'Легендарный',
    color: '#fbbf24',
    bg: 'rgba(245,158,11,.16)',
    border: 'rgba(245,158,11,.55)',
    glow: 'rgba(245,158,11,.45)',
  },
  mythic: {
    label: 'Мифический',
    color: '#f472b6',
    bg: 'rgba(236,72,153,.16)',
    border: 'rgba(236,72,153,.55)',
    glow: 'rgba(236,72,153,.5)',
  },
};

/** Все предметы коллекции GramLOOT */
export const ITEMS: ItemTemplate[] = [
  // Обычные
  { id: 'mini-plane', name: 'Мини-самолётик', rarity: 'common', value: 120, icon: 'plane', hue: 205, emoji: '✈️' },
  { id: 'paper-gift', name: 'Бумажный подарок', rarity: 'common', value: 150, icon: 'gift', hue: 210, emoji: '🎁' },
  { id: 'copper-coin', name: 'Медная монета', rarity: 'common', value: 180, icon: 'coin', hue: 32, emoji: '🪙' },
  { id: 'small-star', name: 'Маленькая звезда', rarity: 'common', value: 200, icon: 'star', hue: 50, emoji: '⭐' },
  { id: 'wood-key', name: 'Деревянный ключ', rarity: 'common', value: 240, icon: 'key', hue: 28, emoji: '🗝️' },
  { id: 'blue-package', name: 'Синий сверток', rarity: 'common', value: 280, icon: 'package', hue: 215, emoji: '📦' },
  // Редкие
  { id: 'neon-plane', name: 'Неоновый самолётик', rarity: 'rare', value: 450, icon: 'plane', hue: 195, emoji: '🛩️' },
  { id: 'sky-gift', name: 'Небесный подарок', rarity: 'rare', value: 550, icon: 'gift', hue: 200, emoji: '🎁' },
  { id: 'silver-bell', name: 'Серебряный колокол', rarity: 'rare', value: 620, icon: 'bell', hue: 190, emoji: '🔔' },
  { id: 'moon-shard', name: 'Осколок Луны', rarity: 'rare', value: 720, icon: 'moon', hue: 230, emoji: '🌙' },
  { id: 'spark-sword', name: 'Клинок искр', rarity: 'rare', value: 800, icon: 'zap', hue: 185, emoji: '⚡' },
  { id: 'lucky-clover', name: 'Клевер удачи', rarity: 'rare', value: 900, icon: 'clover', hue: 145, emoji: '🍀' },
  // Эпические
  { id: 'crystal-plane', name: 'Кристальный самолёт', rarity: 'epic', value: 1600, icon: 'plane', hue: 190, emoji: '✈️' },
  { id: 'violet-gem', name: 'Фиолетовый кристалл', rarity: 'epic', value: 1850, icon: 'gem', hue: 270, emoji: '💎' },
  { id: 'rocket-mini', name: 'Мини-ракета', rarity: 'epic', value: 2100, icon: 'rocket', hue: 260, emoji: '🚀' },
  { id: 'star-shield', name: 'Звёздный щит', rarity: 'epic', value: 2400, icon: 'shield', hue: 250, emoji: '🛡️' },
  { id: 'purple-box', name: 'Фиолетовый сундук', rarity: 'epic', value: 2800, icon: 'package', hue: 275, emoji: '📦' },
  // Легендарные
  { id: 'gold-crown', name: 'Золотая корона', rarity: 'legendary', value: 5200, icon: 'crown', hue: 42, emoji: '👑' },
  { id: 'gold-plane', name: 'Золотой самолётик', rarity: 'legendary', value: 6000, icon: 'plane', hue: 45, emoji: '✈️' },
  { id: 'diamond-heart', name: 'Алмазное сердце', rarity: 'legendary', value: 7500, icon: 'heart', hue: 340, emoji: '💎' },
  { id: 'champion-cup', name: 'Кубок чемпиона', rarity: 'legendary', value: 9000, icon: 'trophy', hue: 38, emoji: '🏆' },
  // Мифические
  { id: 'aurora-plane', name: 'Самолёт Авроры', rarity: 'mythic', value: 16000, icon: 'plane', hue: 310, emoji: '🌌' },
  { id: 'eternal-crown', name: 'Корона вечности', rarity: 'mythic', value: 22000, icon: 'crown', hue: 320, emoji: '👑' },
  { id: 'cosmo-rocket', name: 'Космическая ракета', rarity: 'mythic', value: 30000, icon: 'rocket', hue: 200, emoji: '🚀' },
];

export const ITEM_BY_ID: Record<string, ItemTemplate> = Object.fromEntries(
  ITEMS.map((i) => [i.id, i]),
);

export interface CaseDef {
  id: string;
  name: string;
  tagline: string;
  price: number;
  icon: 'package' | 'gift' | 'gem' | 'crown' | 'rocket' | 'star';
  hue: number;
  /** веса редкости для рулетки */
  rarityWeights: Record<Rarity, number>;
  /** пул предметов (id) */
  pool: string[];
  highlightId: string;
}

export const CASES: CaseDef[] = [
  {
    id: 'starter',
    name: 'Стартовый кейс',
    tagline: 'Идеален для первой удачи',
    price: 250,
    icon: 'package',
    hue: 205,
    rarityWeights: { common: 70, rare: 24, epic: 5, legendary: 1, mythic: 0 },
    pool: ['mini-plane', 'paper-gift', 'copper-coin', 'small-star', 'wood-key', 'blue-package', 'neon-plane', 'sky-gift', 'silver-bell', 'moon-shard', 'crystal-plane', 'violet-gem'],
    highlightId: 'violet-gem',
  },
  {
    id: 'telegram',
    name: 'Telegram-кейс',
    tagline: 'Самолётики и неоновые подарки',
    price: 750,
    icon: 'gift',
    hue: 198,
    rarityWeights: { common: 45, rare: 38, epic: 14, legendary: 3, mythic: 0 },
    pool: ['neon-plane', 'sky-gift', 'mini-plane', 'silver-bell', 'moon-shard', 'spark-sword', 'lucky-clover', 'crystal-plane', 'rocket-mini', 'star-shield', 'gold-crown'],
    highlightId: 'rocket-mini',
  },
  {
    id: 'neon',
    name: 'Неоновый кейс',
    tagline: 'Фиолетовое свечение и эпика',
    price: 1500,
    icon: 'gem',
    hue: 268,
    rarityWeights: { common: 25, rare: 40, epic: 27, legendary: 7, mythic: 1 },
    pool: ['moon-shard', 'spark-sword', 'lucky-clover', 'violet-gem', 'rocket-mini', 'star-shield', 'purple-box', 'crystal-plane', 'gold-plane', 'diamond-heart', 'aurora-plane'],
    highlightId: 'purple-box',
  },
  {
    id: 'rocket-case',
    name: 'Ракетный кейс',
    tagline: 'К старту готовы. Взлетаем!',
    price: 2500,
    icon: 'rocket',
    hue: 210,
    rarityWeights: { common: 15, rare: 35, epic: 35, legendary: 13, mythic: 2 },
    pool: ['rocket-mini', 'crystal-plane', 'star-shield', 'purple-box', 'violet-gem', 'neon-plane', 'gold-crown', 'gold-plane', 'champion-cup', 'cosmo-rocket'],
    highlightId: 'gold-plane',
  },
  {
    id: 'royal',
    name: 'Королевский кейс',
    tagline: 'Короны, кубки и золото',
    price: 3500,
    icon: 'crown',
    hue: 44,
    rarityWeights: { common: 8, rare: 30, epic: 38, legendary: 21, mythic: 3 },
    pool: ['star-shield', 'purple-box', 'violet-gem', 'rocket-mini', 'gold-crown', 'gold-plane', 'diamond-heart', 'champion-cup', 'eternal-crown'],
    highlightId: 'gold-crown',
  },
  {
    id: 'legendary',
    name: 'Легендарный кейс',
    tagline: 'Шанс сорвать мифику',
    price: 7500,
    icon: 'star',
    hue: 320,
    rarityWeights: { common: 0, rare: 22, epic: 43, legendary: 29, mythic: 6 },
    pool: ['violet-gem', 'rocket-mini', 'purple-box', 'gold-crown', 'gold-plane', 'diamond-heart', 'champion-cup', 'aurora-plane', 'eternal-crown', 'cosmo-rocket'],
    highlightId: 'aurora-plane',
  },
];

export interface PromoCode {
  code: string;
  amount: number;
  label: string;
}

export const PROMO_CODES: PromoCode[] = [
  { code: 'WELCOME1000', amount: 1000, label: 'Приветственный бонус' },
  { code: 'LOOT500', amount: 500, label: 'Бонус GramLOOT' },
  { code: 'GRAM777', amount: 777, label: 'Счастливые семёрки' },
  { code: 'ROCKET250', amount: 250, label: 'Ракетный старт' },
];

/** Поводы для ленты «последних крупных выигрышей» на главной */
export const BIG_WINS_FEED: { user: string; amount: number; game: string; emoji: string }[] = [
  { user: '@krytoyy', amount: 25000, game: 'в Кейсах', emoji: '🎁' },
  { user: '@dreamer', amount: 18750, game: 'в Слотах', emoji: '🎰' },
  { user: '@lucky1337', amount: 12500, game: 'в Апгрейдах', emoji: '⬆️' },
  { user: '@neonfox', amount: 9840, game: 'в Ракетке ×12.3', emoji: '🚀' },
  { user: '@moonlight', amount: 32000, game: 'в Кейсах', emoji: '🎁' },
  { user: '@zxcwmd', amount: 7777, game: 'в Слотах', emoji: '🎰' },
];

export const FAKE_PLAYERS = [
  '@krytoyy', '@dreamer', '@lucky1337', '@neonfox', '@moonlight', '@starboy',
  '@kira_win', '@boosted', '@gramfan', '@rocketman', '@vladplay', '@mia_lite',
];
