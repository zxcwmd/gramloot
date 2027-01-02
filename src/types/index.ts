export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface User {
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

export interface Wallet {
  coins: number;
  gram: number;
}

export interface Item {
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

export interface InventoryEntry {
  id: string;
  item: Item;
  acquiredAt: string;
  source: string;
}

export interface InventoryStats {
  total: number;
  byRarity: Record<Rarity, number>;
  bestItem: Item | null;
}

export interface CaseItem {
  item: Item;
  weight: number;
  chance: number;
}

export interface LootCase {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  priceCoins: number;
  imageUrl: string;
  accent: string;
  isActive: boolean;
  itemCount: number;
  preview: Item[];
  contents?: CaseItem[];
}

export interface LedgerEntry {
  id: string;
  currency: 'coins' | 'gram';
  delta: number;
  balanceAfter: number;
  type: string;
  note: string | null;
  createdAt: string;
}

export interface DailyBonusState {
  amount: number;
  available: boolean;
  availableAt: string;
}

export interface MeResponse {
  user: User;
  wallet: Wallet;
  inventory: InventoryStats;
  dailyBonus: DailyBonusState;
  paymentsMode: 'stars' | 'demo';
  botConfigured: boolean;
  devAuth: boolean;
}

export interface AuthResponse {
  token: string;
  expiresAt: string;
  user: User;
}

export interface SlotsSymbol {
  id: string;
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
  rules: string;
  symbols: SlotsSymbol[];
  theoreticalRtpPercent?: number;
}

export interface SpinResult {
  roundId: string;
  symbols: [string, string, string];
  symbolDetails: [SlotsSymbol, SlotsSymbol, SlotsSymbol];
  bet: number;
  multiplier: number;
  payout: number;
  winPositions: number[];
  balance: number;
  replayed: boolean;
}

export interface UpgradeConfig {
  enabled: boolean;
  edgePercent: number;
  minChancePercent: number;
  maxChancePercent: number;
  rules: string;
}

export interface UpgradeTarget {
  item: Item;
  chancePercent: number;
  potentialValue: number;
}

export interface UpgradePreview {
  source: { inventoryId: string; item: Item };
  targets: UpgradeTarget[];
  config: UpgradeConfig;
}

export interface UpgradeAttemptResult {
  roundId: string;
  success: boolean;
  chancePercent: number;
  roll: number;
  sourceItem: Item;
  targetItem: Item;
  inventoryId: string | null;
  replayed: boolean;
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

export interface RocketBetState {
  amount: number;
  autoCashout: number | null;
  cashedOut: boolean;
  multiplier: number | null;
  payout: number | null;
}

export interface RocketHistoryEntry {
  roundId: string;
  crashPoint: number;
  at: number;
}

export interface RocketSnapshot {
  roundId: string;
  status: 'waiting' | 'running' | 'crashed';
  serverTime: number;
  waitingEndsAt: number | null;
  startedAt: number | null;
  multiplier: number;
  history: RocketHistoryEntry[];
  config: RocketConfig;
  bet: RocketBetState | null;
  nextRoundInMs: number | null;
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

export interface Cosmetic {
  id: string;
  name: string;
  kind: 'frame' | 'badge' | 'banner';
  priceGram: number;
  preview: string;
  description: string | null;
  owned: boolean;
}

export interface Payment {
  id: string;
  packageId: string;
  title: string;
  gram: number;
  stars: number;
  status: 'pending' | 'paid' | 'cancelled' | 'failed' | 'refunded';
  createdAt: string;
  paidAt: string | null;
}

export interface ShopOverview {
  packages: ShopPackage[];
  cosmetics: Cosmetic[];
  payments: Payment[];
  gram: number;
  mode: 'stars' | 'demo';
  paymentsModeLabel: string;
  rule: string;
}

export interface CaseOpenResult {
  roundId: string;
  caseId: string;
  caseName: string;
  item: Item;
  inventoryId: string;
  strip: Item[];
  winnerIndex: number;
  price: number;
  balance: number;
  replayed: boolean;
}

export interface AdminOverview {
  users: number;
  items: number;
  cases: number;
  coinsInCirculation: number;
  gramInCirculation: number;
  gramSold: number;
  starsRevenue: number;
  rounds24h: number;
  drops24h: number;
  pendingPayments: number;
}

export interface AdminUserRow {
  id: string;
  telegramId: number;
  name: string;
  username: string | null;
  role: string;
  coins: number;
  gram: number;
  isBanned: boolean;
  itemCount: number;
  createdAt: string;
  lastSeenAt: string;
}

export interface AdminUserDetail {
  user: User;
  inventory: InventoryEntry[];
  stats: InventoryStats;
  ledger: LedgerEntry[];
  rounds: Array<{ id: string; game: string; bet: number; payout: number; createdAt: string; result: unknown }>;
  payments: Payment[];
}

export interface AuditEntry {
  id: string;
  action: string;
  target: string | null;
  payload: unknown;
  createdAt: string;
  actor: string;
}

export interface ImportRow {
  id: string;
  status: 'valid' | 'invalid' | 'duplicate';
  reason: string | null;
  item: {
    name: string;
    collection: string;
    rarity: Rarity;
    valueCoins: number;
    imageUrl: string;
    externalId: string | null;
    description: string | null;
  } | null;
  raw: Record<string, unknown>;
}

export interface ImportBatchSummary {
  id: string;
  source: string;
  status: 'preview' | 'confirmed' | 'cancelled';
  note: string | null;
  createdAt: string;
  confirmedAt: string | null;
  actor: string;
  total: number;
  pending: number;
}

export interface ImportBatch extends Omit<ImportBatchSummary, 'total' | 'pending'> {
  rows: ImportRow[];
}

export interface AdminGameConfigs {
  slots: SlotsConfig;
  upgrades: UpgradeConfig;
  rocket: RocketConfig;
  cases: { enabled: boolean; rules?: string };
}

export interface Toast {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info' | 'warning';
}
