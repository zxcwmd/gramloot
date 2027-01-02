export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export const RARITY_LABELS: Record<Rarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

export interface ItemDto {
  id: string;
  slug: string;
  name: string;
  collection: string;
  rarity: Rarity;
  valueCoins: number;
  source: string;
  imageUrl: string;
  description: string | null;
  status: 'active' | 'hidden';
}

export interface InventoryEntryDto {
  id: string;
  item: ItemDto;
  acquiredAt: string;
  source: string;
}

export interface CaseItemDto {
  item: ItemDto;
  weight: number;
  chance: number;
}

export interface CaseDto {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  priceCoins: number;
  imageUrl: string;
  accent: string;
  isActive: boolean;
  itemCount: number;
  preview: ItemDto[];
  contents?: CaseItemDto[];
}

export interface UserDto {
  id: string;
  telegramId: number;
  username: string | null;
  firstName: string;
  lastName: string | null;
  photoUrl: string | null;
  coins: number;
  gram: number;
  role: 'user' | 'admin' | 'owner';
  isAdmin: boolean;
  isBanned: boolean;
  isPremium: boolean;
  equippedFrame: string | null;
  equippedBadge: string | null;
  dailyBonusAt: string | null;
  createdAt: string;
}

export interface LedgerEntryDto {
  id: string;
  currency: 'coins' | 'gram';
  delta: number;
  balanceAfter: number;
  type: string;
  note: string | null;
  createdAt: string;
}

export type SlotsSymbolId = string;

export interface SlotsSymbol {
  id: SlotsSymbolId;
  label: string;
  icon: string;
  weight: number;
  chance: number;
  payoutThree: number;
  payoutTwo: number;
}

export interface SlotsConfig {
  enabled: boolean;
  minBet: number;
  maxBet: number;
  symbols: SlotsSymbol[];
  rules: string;
}

export interface UpgradeConfig {
  enabled: boolean;
  edgePercent: number;
  minChancePercent: number;
  maxChancePercent: number;
  rules: string;
}

export interface RocketConfig {
  enabled: boolean;
  minBet: number;
  maxBet: number;
  growthPerSecond: number;
  houseEdgePercent: number;
  waitingSeconds: number;
  cooldownSeconds: number;
  maxMultiplier: number;
  rules: string;
}

export interface ShopPackage {
  id: string;
  title: string;
  gram: number;
  stars: number;
  bonusPercent: number;
  accent: string;
  tagline: string;
  isActive: boolean;
}

export interface CosmeticDto {
  id: string;
  name: string;
  kind: 'frame' | 'badge' | 'banner';
  priceGram: number;
  preview: string;
  description: string | null;
  owned: boolean;
}

export interface PaymentDto {
  id: string;
  packageId: string;
  title: string;
  gram: number;
  stars: number;
  status: 'pending' | 'paid' | 'cancelled' | 'failed' | 'refunded';
  createdAt: string;
  paidAt: string | null;
}
