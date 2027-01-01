export type NftRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export interface NftBackground {
  name?: string;
  backdropId?: number;
  centerColor?: string;
  edgeColor?: string;
  patternColor?: string;
  textColor?: string;
}

export interface NftGiftRecord {
  /** внутренний id записи каталога */
  id: string;
  /** Telegram gift id (long) — хранится строкой, без потери точности */
  giftId: string | null;
  /** уникальный slug вида PlushPepe-123 (для коллекционных) или коллекции */
  slug: string;
  name: string;
  modelName: string | null;
  /** коллекция, напр. PlushPepe */
  collection: string;
  /** публичный URL статического превью (WebP/PNG), раздаётся как /assets/... */
  imageUrl: string | null;
  /** публичный URL анимации (WebM/MP4), если модель анимированная */
  animationUrl: string | null;
  rarity: NftRarity;
  /** точная редкость из Telegram: permille (чем меньше — тем реже) */
  rarityPermille: number | null;
  background: NftBackground | null;
  pattern: string | null;
  sourceUrl: string;
  /** номер уникального подарка (#num), если известен */
  edition: number | null;
  stars: number | null;
  documentId: string | null;
  mimeType: string | null;
  format: string | null;
  assetStatus: 'none' | 'ready' | 'error';
  assetError: string | null;
  /** откуда получена виртуальная копия: telegram (MTProto) | fragment | manual */
  source?: 'telegram' | 'fragment' | 'manual' | string | null;
  /** редкость не была указана источником (Fragment) — выбрана администратором/дефолт */
  rarityUnknown?: boolean;
  updatedAt: number;
}

export interface CatalogQuery {
  search?: string;
  collection?: string;
  rarity?: string;
  sort?: 'name' | 'rarity' | 'stars' | 'updated';
  order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

export interface SyncErrorRecord {
  id: string;
  at: number;
  scope: string;
  message: string;
  slug?: string | null;
  giftId?: string | null;
}

export interface ErrorDraft extends Omit<SyncErrorRecord, 'id' | 'at'> {
  at?: number;
}

export interface AuditEntry {
  id: string;
  at: number;
  actor: string;
  action: string;
  target: string | null;
  details: string | null;
}

export interface AuditDraft extends Omit<AuditEntry, 'id' | 'at'> {
  at?: number;
}
