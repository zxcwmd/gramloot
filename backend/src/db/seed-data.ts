import type { Rarity } from '../types.js';

export interface SeedItem {
  slug: string;
  name: string;
  collection: string;
  rarity: Rarity;
  value: number;
  description: string;
}

/**
 * Внутренний каталог GramLOOT. Названия коллекций вдохновлены Telegram Gifts,
 * иллюстрации — собственная векторная графика проекта (без чужих водяных знаков).
 */
export const SEED_ITEMS: SeedItem[] = [
  { slug: 'star-fragment', name: 'Star Fragment', collection: 'GramLOOT Origins', rarity: 'common', value: 1200, description: 'Осколок упавшей звезды. С него начинается любая коллекция.' },
  { slug: 'toy-bear', name: 'Toy Bear', collection: 'GramLOOT Origins', rarity: 'common', value: 1600, description: 'Плюшевый медведь, который всегда приносит удачу.' },
  { slug: 'snow-globe', name: 'Snow Globe', collection: 'GramLOOT Origins', rarity: 'common', value: 2100, description: 'Стеклянный шар с вечным снегом внутри.' },
  { slug: 'neon-heart', name: 'Neon Heart', collection: 'Neon Dreams', rarity: 'uncommon', value: 5400, description: 'Сердце из неоновых трубок. Светится даже в темноте.' },
  { slug: 'lucky-clover', name: 'Lucky Clover', collection: 'Neon Dreams', rarity: 'uncommon', value: 5200, description: 'Четырёхлистный клевер из кристалла.' },
  { slug: 'jelly-bunny', name: 'Jelly Bunny', collection: 'Neon Dreams', rarity: 'uncommon', value: 6200, description: 'Полупрозрачный кролик из желе.' },
  { slug: 'martini-glass', name: 'Martini Glass', collection: 'Neon Dreams', rarity: 'uncommon', value: 4600, description: 'Классический бокал с искрящимся содержимым.' },
  { slug: 'top-hat', name: 'Top Hat', collection: 'Neon Dreams', rarity: 'uncommon', value: 6900, description: 'Цилиндр джентльмена удачи.' },
  { slug: 'astral-shard', name: 'Astral Shard', collection: 'Cosmic Dust', rarity: 'uncommon', value: 7800, description: 'Кристалл, впитавший свет далёких звёзд.' },
  { slug: 'nail-bracelet', name: 'Nail Bracelet', collection: 'Telegram Icons', rarity: 'rare', value: 18500, description: 'Браслет из полированной стали ручной работы.' },
  { slug: 'swag-bag', name: 'Swag Bag', collection: 'Telegram Icons', rarity: 'rare', value: 16000, description: 'Сумка с ограниченным мерчем.' },
  { slug: 'vintage-cigar', name: 'Vintage Cigar', collection: 'Telegram Icons', rarity: 'rare', value: 21000, description: 'Сигара из коллекции 2013 года. Только для вида.' },
  { slug: 'magic-potion', name: 'Magic Potion', collection: 'Cosmic Dust', rarity: 'rare', value: 14500, description: 'Флакон с мерцающей жидкостью.' },
  { slug: 'lunar-crystal', name: 'Lunar Crystal', collection: 'Cosmic Dust', rarity: 'rare', value: 23000, description: 'Кристалл, выросший в лунных пещерах.' },
  { slug: 'rocket-emblem', name: 'Rocket Emblem', collection: 'Cosmic Dust', rarity: 'rare', value: 17500, description: 'Знак пилотов ракеты GramLOOT.' },
  { slug: 'midnight-perfume', name: 'Midnight Perfume', collection: 'Telegram Icons', rarity: 'rare', value: 13200, description: 'Флакон с ароматом ночного мегаполиса.' },
  { slug: 'moon-stone', name: 'Moon Stone', collection: 'Cosmic Dust', rarity: 'rare', value: 20500, description: 'Камень с мягким внутренним свечением.' },
  { slug: 'durovs-cap', name: "Durov's Cap", collection: 'Telegram Icons', rarity: 'epic', value: 64000, description: 'Культовая кепка из коллекции Telegram Gifts.' },
  { slug: 'heart-locket', name: 'Heart Locket', collection: 'Telegram Icons', rarity: 'epic', value: 48000, description: 'Медальон в форме сердца с гравировкой.' },
  { slug: 'bonded-ring', name: 'Bonded Ring', collection: 'Telegram Icons', rarity: 'epic', value: 39000, description: 'Кольцо, скрепляющее коллекцию.' },
  { slug: 'golden-ticket', name: 'Golden Ticket', collection: 'Royal Vault', rarity: 'epic', value: 54000, description: 'Билет в закрытый клуб коллекционеров.' },
  { slug: 'pixel-crown', name: 'Pixel Crown', collection: 'Royal Vault', rarity: 'epic', value: 42000, description: 'Корона из восьмибитной эпохи.' },
  { slug: 'golden-key', name: 'Golden Key', collection: 'Royal Vault', rarity: 'epic', value: 36000, description: 'Ключ от хранилища GramLOOT.' },
  { slug: 'gram-coin', name: 'Gram Coin', collection: 'Royal Vault', rarity: 'epic', value: 30000, description: 'Памятная монета игровой экономики.' },
  { slug: 'plush-pepe', name: 'Plush Pepe', collection: 'Telegram Icons', rarity: 'legendary', value: 120000, description: 'Самый узнаваемый плюшевый подарок Telegram.' },
  { slug: 'durovs-glove', name: "Durov's Glove", collection: 'Telegram Icons', rarity: 'legendary', value: 145000, description: 'Легендарная перчатка из первых коллекций.' },
  { slug: 'cyber-katana', name: 'Cyber Katana', collection: 'Royal Vault', rarity: 'legendary', value: 98000, description: 'Клинок с неоновой кромкой.' },
  { slug: 'crystal-skull', name: 'Crystal Skull', collection: 'Royal Vault', rarity: 'legendary', value: 165000, description: 'Редчайший артефакт хранилища.' },
];

export interface SeedCase {
  slug: string;
  name: string;
  description: string;
  price: number;
  accent: string;
  sortOrder: number;
  entries: Array<{ slug: string; weight: number }>;
}

export const SEED_CASES: SeedCase[] = [
  {
    slug: 'starter',
    name: 'Starter Case',
    description: 'Первый шаг в коллекционировании: доступные предметы и приятные шансы.',
    price: 700,
    accent: '#229ED9',
    sortOrder: 1,
    entries: [
      { slug: 'star-fragment', weight: 300 },
      { slug: 'toy-bear', weight: 260 },
      { slug: 'snow-globe', weight: 240 },
      { slug: 'neon-heart', weight: 90 },
      { slug: 'lucky-clover', weight: 70 },
      { slug: 'jelly-bunny', weight: 55 },
      { slug: 'martini-glass', weight: 45 },
      { slug: 'top-hat', weight: 30 },
      { slug: 'astral-shard', weight: 22 },
      { slug: 'nail-bracelet', weight: 6 },
      { slug: 'magic-potion', weight: 4 },
      { slug: 'midnight-perfume', weight: 2 },
      { slug: 'rocket-emblem', weight: 1 },
    ],
  },
  {
    slug: 'spark',
    name: 'Spark Case',
    description: 'Яркие Uncommon и Rare предметы с шансом на Epic.',
    price: 2600,
    accent: '#38BDF8',
    sortOrder: 2,
    entries: [
      { slug: 'neon-heart', weight: 220 },
      { slug: 'lucky-clover', weight: 200 },
      { slug: 'jelly-bunny', weight: 180 },
      { slug: 'martini-glass', weight: 160 },
      { slug: 'top-hat', weight: 140 },
      { slug: 'astral-shard', weight: 120 },
      { slug: 'nail-bracelet', weight: 70 },
      { slug: 'swag-bag', weight: 60 },
      { slug: 'magic-potion', weight: 50 },
      { slug: 'midnight-perfume', weight: 40 },
      { slug: 'rocket-emblem', weight: 30 },
      { slug: 'moon-stone', weight: 18 },
      { slug: 'lunar-crystal', weight: 14 },
      { slug: 'golden-key', weight: 6 },
      { slug: 'bonded-ring', weight: 4 },
      { slug: 'pixel-crown', weight: 3 },
      { slug: 'heart-locket', weight: 2 },
      { slug: 'plush-pepe', weight: 1 },
    ],
  },
  {
    slug: 'neon',
    name: 'Neon Case',
    description: 'Неоновая коллекция: Rare, Epic и первый шанс на Legendary.',
    price: 9500,
    accent: '#A855F7',
    sortOrder: 3,
    entries: [
      { slug: 'nail-bracelet', weight: 160 },
      { slug: 'swag-bag', weight: 150 },
      { slug: 'vintage-cigar', weight: 130 },
      { slug: 'magic-potion', weight: 120 },
      { slug: 'moon-stone', weight: 100 },
      { slug: 'lunar-crystal', weight: 90 },
      { slug: 'rocket-emblem', weight: 90 },
      { slug: 'midnight-perfume', weight: 80 },
      { slug: 'gram-coin', weight: 40 },
      { slug: 'golden-key', weight: 34 },
      { slug: 'bonded-ring', weight: 26 },
      { slug: 'pixel-crown', weight: 20 },
      { slug: 'heart-locket', weight: 16 },
      { slug: 'golden-ticket', weight: 10 },
      { slug: 'durovs-cap', weight: 7 },
      { slug: 'plush-pepe', weight: 4 },
      { slug: 'cyber-katana', weight: 2 },
      { slug: 'durovs-glove', weight: 1 },
    ],
  },
  {
    slug: 'royal',
    name: 'Royal Case',
    description: 'Королевское хранилище: только Epic и Legendary предметы.',
    price: 32000,
    accent: '#F5B544',
    sortOrder: 4,
    entries: [
      { slug: 'gram-coin', weight: 120 },
      { slug: 'golden-key', weight: 110 },
      { slug: 'bonded-ring', weight: 100 },
      { slug: 'pixel-crown', weight: 90 },
      { slug: 'heart-locket', weight: 80 },
      { slug: 'golden-ticket', weight: 70 },
      { slug: 'durovs-cap', weight: 55 },
      { slug: 'plush-pepe', weight: 22 },
      { slug: 'cyber-katana', weight: 16 },
      { slug: 'durovs-glove', weight: 8 },
      { slug: 'crystal-skull', weight: 4 },
    ],
  },
  {
    slug: 'cosmic',
    name: 'Cosmic Case',
    description: 'Максимальные шансы на Legendary для настоящих коллекционеров.',
    price: 85000,
    accent: '#4ADE80',
    sortOrder: 5,
    entries: [
      { slug: 'golden-ticket', weight: 120 },
      { slug: 'durovs-cap', weight: 110 },
      { slug: 'heart-locket', weight: 100 },
      { slug: 'plush-pepe', weight: 60 },
      { slug: 'cyber-katana', weight: 50 },
      { slug: 'durovs-glove', weight: 35 },
      { slug: 'crystal-skull', weight: 20 },
    ],
  },
];

export interface SeedCosmetic {
  id: string;
  name: string;
  kind: 'frame' | 'badge' | 'banner';
  price: number;
  preview: string;
  description: string;
}

export const SEED_COSMETICS: SeedCosmetic[] = [
  { id: 'frame-aurora', name: 'Aurora Frame', kind: 'frame', price: 500, preview: 'linear-gradient(135deg,#4ADE80,#229ED9,#A855F7)', description: 'Переливающаяся рамка вокруг аватара.' },
  { id: 'frame-gold', name: 'Golden Frame', kind: 'frame', price: 1200, preview: 'linear-gradient(135deg,#FFE7A3,#F5B544,#C77B12)', description: 'Золотая рамка для коллекционеров.' },
  { id: 'frame-neon', name: 'Neon Frame', kind: 'frame', price: 900, preview: 'linear-gradient(135deg,#F472B6,#A855F7,#38BDF8)', description: 'Неоновая подсветка профиля.' },
  { id: 'badge-vip', name: 'VIP Badge', kind: 'badge', price: 700, preview: 'linear-gradient(135deg,#F5B544,#C77B12)', description: 'Значок VIP рядом с ником.' },
  { id: 'badge-whale', name: 'Whale Badge', kind: 'badge', price: 1500, preview: 'linear-gradient(135deg,#38BDF8,#1B87BB)', description: 'Значок для крупных коллекционеров.' },
  { id: 'badge-star', name: 'Star Badge', kind: 'badge', price: 300, preview: 'linear-gradient(135deg,#FFE7A3,#229ED9)', description: 'Простой звёздный значок.' },
];
