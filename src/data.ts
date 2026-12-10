import { publicAsset } from './lib/assets';

export type Currency = 'stars' | 'gram';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type Gift = {
  id: string;
  name: string;
  collection: string;
  image: string;
  stars: number;
  gram: number;
  rarity: Rarity;
};

export type OwnedGift = Gift & {
  ownedId: string;
  serial: string;
  acquired: string;
};

export type Wallet = Record<Currency, number>;

export const GIFTS: Gift[] = [
  {
    id: 'star-notepad',
    name: 'Star Notepad',
    collection: 'Telegram Gifts',
    image: publicAsset('gifts/star-notepad.png'),
    stars: 42,
    gram: 0.84,
    rarity: 'common',
  },
  {
    id: 'jelly-bunny',
    name: 'Jelly Bunny',
    collection: 'Telegram Gifts',
    image: publicAsset('gifts/jelly-bunny.png'),
    stars: 96,
    gram: 1.92,
    rarity: 'rare',
  },
  {
    id: 'precious-peach',
    name: 'Precious Peach',
    collection: 'Telegram Gifts',
    image: publicAsset('gifts/precious-peach.png'),
    stars: 138,
    gram: 2.76,
    rarity: 'rare',
  },
  {
    id: 'toy-bear',
    name: 'Toy Bear',
    collection: 'Telegram Gifts',
    image: publicAsset('gifts/toy-bear.jpg'),
    stars: 184,
    gram: 3.68,
    rarity: 'rare',
  },
  {
    id: 'heart-locket',
    name: 'Heart Locket',
    collection: 'Telegram Gifts',
    image: publicAsset('gifts/heart-locket.png'),
    stars: 235,
    gram: 4.7,
    rarity: 'epic',
  },
  {
    id: 'signet-ring',
    name: 'Signet Ring',
    collection: 'Telegram Gifts',
    image: publicAsset('gifts/signet-ring.png'),
    stars: 310,
    gram: 6.2,
    rarity: 'epic',
  },
  {
    id: 'eternal-rose',
    name: 'Eternal Rose',
    collection: 'Telegram Gifts',
    image: publicAsset('gifts/eternal-rose.jpg'),
    stars: 490,
    gram: 9.8,
    rarity: 'legendary',
  },
  {
    id: 'durovs-cap',
    name: "Durov's Cap",
    collection: 'Telegram Gifts',
    image: publicAsset('gifts/durovs-cap.webp'),
    stars: 640,
    gram: 12.8,
    rarity: 'legendary',
  },
  {
    id: 'plush-pepe',
    name: 'Plush Pepe',
    collection: 'Telegram Gifts',
    image: publicAsset('gifts/plush-pepe.webp'),
    stars: 980,
    gram: 19.6,
    rarity: 'mythic',
  },
];

export const STARTING_WALLET: Wallet = {
  stars: 420,
  gram: 12.4,
};

export const STARTING_INVENTORY: OwnedGift[] = [
  {
    ...GIFTS[0],
    ownedId: 'starter-note-001',
    serial: '#0241',
    acquired: 'Демо-старт',
  },
  {
    ...GIFTS[1],
    ownedId: 'starter-bunny-002',
    serial: '#0817',
    acquired: 'Демо-старт',
  },
];

export type CaseDrop = {
  giftId: string;
  weight: number;
};

export type LootCase = {
  id: string;
  name: string;
  subtitle: string;
  image: string;
  stars: number;
  gram: number;
  accent: string;
  drops: CaseDrop[];
};

export const CASES: LootCase[] = [
  {
    id: 'first-drop',
    name: 'Первый дроп',
    subtitle: 'Лёгкий старт коллекции',
    image: publicAsset('gifts/star-notepad.png'),
    stars: 45,
    gram: 0.9,
    accent: 'mint',
    drops: [
      { giftId: 'star-notepad', weight: 42 },
      { giftId: 'jelly-bunny', weight: 28 },
      { giftId: 'precious-peach', weight: 18 },
      { giftId: 'toy-bear', weight: 10 },
      { giftId: 'heart-locket', weight: 2 },
    ],
  },
  {
    id: 'sweet-luck',
    name: 'Сладкая удача',
    subtitle: 'Яркие подарки Telegram',
    image: publicAsset('gifts/precious-peach.png'),
    stars: 120,
    gram: 2.4,
    accent: 'peach',
    drops: [
      { giftId: 'jelly-bunny', weight: 32 },
      { giftId: 'precious-peach', weight: 28 },
      { giftId: 'toy-bear', weight: 20 },
      { giftId: 'heart-locket', weight: 13 },
      { giftId: 'signet-ring', weight: 6 },
      { giftId: 'eternal-rose', weight: 1 },
    ],
  },
  {
    id: 'night-vault',
    name: 'Ночной сейф',
    subtitle: 'За редким коллекционным лутом',
    image: publicAsset('gifts/durovs-cap.webp'),
    stars: 260,
    gram: 5.2,
    accent: 'violet',
    drops: [
      { giftId: 'heart-locket', weight: 34 },
      { giftId: 'signet-ring', weight: 26 },
      { giftId: 'eternal-rose', weight: 20 },
      { giftId: 'durovs-cap', weight: 14 },
      { giftId: 'plush-pepe', weight: 6 },
    ],
  },
];

export const getGift = (id: string): Gift => GIFTS.find((gift) => gift.id === id) ?? GIFTS[0];

export const makeOwnedGift = (gift: Gift, serial?: string): OwnedGift => {
  const token = Math.random().toString(36).slice(2, 7).toUpperCase();
  return {
    ...gift,
    ownedId: `${gift.id}-${Date.now()}-${token}`,
    serial: serial ?? `#${Math.floor(1000 + Math.random() * 8999)}`,
    acquired: 'Только что',
  };
};

export const formatAmount = (value: number, currency: Currency): string =>
  currency === 'stars'
    ? Math.round(value).toLocaleString('ru-RU')
    : value.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const currencyName = (currency: Currency): string =>
  currency === 'stars' ? 'Telegram Stars' : 'GRAM на TON';

export const currencySymbol = (currency: Currency): string =>
  currency === 'stars' ? '⭐' : 'GRAM';
