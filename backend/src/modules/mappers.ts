import { config } from '../config.js';
import type { CaseDto, CaseItemDto, CosmeticDto, ItemDto, LedgerEntryDto, PaymentDto, Rarity, UserDto } from '../types.js';

export interface UserRow {
  id: string;
  telegram_id: number;
  username: string | null;
  first_name: string;
  last_name: string | null;
  photo_url: string | null;
  language_code: string | null;
  is_premium: number;
  coins: number;
  gram: number;
  role: 'user' | 'admin' | 'owner';
  is_banned: number;
  daily_bonus_at: string | null;
  equipped_frame: string | null;
  equipped_badge: string | null;
  created_at: string;
  last_seen_at: string;
}

export interface ItemRow {
  id: string;
  slug: string;
  name: string;
  collection: string;
  rarity: Rarity;
  value_coins: number;
  source: string;
  external_id: string | null;
  image_url: string;
  description: string | null;
  status: 'active' | 'hidden';
  created_at: string;
  updated_at: string;
}

export interface CaseRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price_coins: number;
  image_url: string;
  accent: string;
  is_active: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface LedgerRow {
  id: string;
  currency: 'coins' | 'gram';
  delta: number;
  balance_after: number;
  type: string;
  note: string | null;
  created_at: string;
}

export interface CosmeticRow {
  id: string;
  name: string;
  kind: 'frame' | 'badge' | 'banner';
  price_gram: number;
  preview: string;
  description: string | null;
  is_active: number;
}

export interface PaymentRow {
  id: string;
  user_id: string;
  package_id: string;
  package_title: string;
  gram_amount: number;
  stars_amount: number;
  status: PaymentDto['status'];
  invoice_payload: string;
  invoice_url: string | null;
  telegram_charge_id: string | null;
  created_at: string;
  paid_at: string | null;
}

export function isAdminRole(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'owner';
}

export function toUserDto(row: UserRow): UserDto {
  return {
    id: row.id,
    telegramId: row.telegram_id,
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    photoUrl: row.photo_url,
    coins: row.coins,
    gram: row.gram,
    role: row.role,
    isAdmin: isAdminRole(row.role) || config.ownerIds.includes(row.telegram_id),
    isBanned: Boolean(row.is_banned),
    isPremium: Boolean(row.is_premium),
    equippedFrame: row.equipped_frame,
    equippedBadge: row.equipped_badge,
    dailyBonusAt: row.daily_bonus_at,
    createdAt: row.created_at,
  };
}

export function stripSerial(name: string): string {
  return name.replace(/\s*#\d+\s*$/, '').trim();
}

export function toItemDto(row: ItemRow): ItemDto {
  return {
    id: row.id,
    slug: row.slug,
    name: stripSerial(row.name),
    collection: row.collection,
    rarity: row.rarity,
    valueCoins: row.value_coins,
    source: row.source,
    imageUrl: row.image_url,
    description: row.description,
    status: row.status,
  };
}

export function toLedgerDto(row: LedgerRow): LedgerEntryDto {
  return {
    id: row.id,
    currency: row.currency,
    delta: row.delta,
    balanceAfter: row.balance_after,
    type: row.type,
    note: row.note,
    createdAt: row.created_at,
  };
}

export function toCosmeticDto(row: CosmeticRow, owned: boolean): CosmeticDto {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    priceGram: row.price_gram,
    preview: row.preview,
    description: row.description,
    owned,
  };
}

export function toPaymentDto(row: PaymentRow): PaymentDto {
  return {
    id: row.id,
    packageId: row.package_id,
    title: row.package_title,
    gram: row.gram_amount,
    stars: row.stars_amount,
    status: row.status,
    createdAt: row.created_at,
    paidAt: row.paid_at,
  };
}

export function toCaseDto(
  row: CaseRow,
  items: Array<{ item: ItemDto; weight: number; chance: number }>,
  withContents: boolean,
): CaseDto {
  const dto: CaseDto = {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    priceCoins: row.price_coins,
    imageUrl: row.image_url,
    accent: row.accent,
    isActive: Boolean(row.is_active),
    itemCount: items.length,
    preview: items
      .slice()
      .sort((a, b) => b.item.valueCoins - a.item.valueCoins)
      .slice(0, 3)
      .map((entry) => entry.item),
  };
  if (withContents) dto.contents = items as CaseItemDto[];
  return dto;
}
