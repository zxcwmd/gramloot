export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export interface ItemTemplate {
  id: string;
  name: string;
  rarity: Rarity;
  value: number; // стоимость в виртуальных монетах
  /** ключ иконки из ItemArt */
  icon: ItemIconKind;
  /** Виртуальная копия коллекционного подарка Telegram (метаданные каталога NFT). */
  nft?: {
    collection: string;
    slug: string;
    sourceUrl: string;
    modelName?: string | null;
    edition?: number | null;
  };
  hue: number; // оттенок для градиента 0..360
  emoji: string;
}

export type ItemIconKind =
  | 'plane'
  | 'gift'
  | 'crown'
  | 'gem'
  | 'rocket'
  | 'star'
  | 'coin'
  | 'moon'
  | 'diamond'
  | 'heart'
  | 'shield'
  | 'zap'
  | 'trophy'
  | 'key'
  | 'sparkles'
  | 'package'
  | 'bell'
  | 'clover'
  | 'cap'
  | 'flower'
  | 'watch';

export interface OwnedItem {
  uid: string;
  itemId: string;
  obtainedAt: number;
  source: string; // откуда получен: название кейса / апгрейд / бонус
  /** снапшот шаблона предмета в момент получения (динамические NFT-модели из каталога) */
  template?: ItemTemplate;
}

export type GameKind = 'slots' | 'cases' | 'upgrade' | 'rocket';

export interface RoundRecord {
  id: string;
  game: GameKind;
  at: number;
  bet: number;
  payout: number;
  detail: string;
  win: boolean;
}

export interface GameStats {
  plays: number;
  wins: number;
  totalBet: number;
  totalWon: number;
  biggestWin: number;
}

export interface Settings {
  sound: boolean;
  haptics: boolean;
  theme: 'auto' | 'dark' | 'light';
}

export interface SaveData {
  version: 1;
  balance: number;
  inventory: OwnedItem[];
  history: RoundRecord[];
  stats: Record<GameKind, GameStats>;
  historyShown?: never;
  achievementsClaimed: string[];
  claimedTasks: string[];
  claimedPromos: string[];
  daily: {
    lastClaimDate: string | null; // YYYY-MM-DD
    streak: number;
    lastClaimAt: number;
  };
  claimedReferralMilestones: number[];
  referralShares: number;
  settings: Settings;
  starterGranted: boolean;
  createdAt: number;
  lastSeenAt: number;
}

export interface TgProfile {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
  isPremium?: boolean;
  inTelegram: boolean;
  colorScheme: 'light' | 'dark';
}
