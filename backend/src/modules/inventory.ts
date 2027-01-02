import { all, get, run } from '../db/database.js';
import { ApiError } from '../lib/errors.js';
import { randomToken } from '../lib/crypto.js';
import type { InventoryEntryDto, ItemDto } from '../types.js';
import type { ItemRow } from './mappers.js';
import { toItemDto } from './mappers.js';

export interface InventoryFilters {
  search?: string;
  rarity?: string;
  sort?: 'value_desc' | 'value_asc' | 'date_desc' | 'date_asc';
  limit?: number;
}

export function listInventory(userId: string, filters: InventoryFilters = {}): InventoryEntryDto[] {
  const conditions = ['ui.user_id = ?', 'ui.used_at IS NULL'];
  const params: unknown[] = [userId];

  if (filters.search) {
    conditions.push('(LOWER(i.name) LIKE ? OR LOWER(i.collection) LIKE ?)');
    const query = `%${filters.search.trim().toLowerCase()}%`;
    params.push(query, query);
  }
  if (filters.rarity && filters.rarity !== 'all') {
    conditions.push('i.rarity = ?');
    params.push(filters.rarity);
  }

  const order =
    filters.sort === 'value_asc'
      ? 'i.value_coins ASC, ui.acquired_at DESC'
      : filters.sort === 'date_asc'
        ? 'ui.acquired_at ASC'
        : filters.sort === 'date_desc'
          ? 'ui.acquired_at DESC'
          : 'i.value_coins DESC, ui.acquired_at DESC';

  const limit = Math.min(Math.max(1, filters.limit ?? 200), 500);

  const rows = all<{ ui_id: string; acquired_at: string; source: string } & ItemRow>(
    `SELECT ui.id AS ui_id, ui.acquired_at, ui.source, i.*
     FROM user_items ui JOIN items i ON i.id = ui.item_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY ${order}
     LIMIT ?`,
    ...params,
    limit,
  );

  return rows.map((row) => ({
    id: row.ui_id,
    item: toItemDto(row),
    acquiredAt: row.acquired_at,
    source: row.source,
  }));
}

export function inventoryStats(userId: string): { total: number; byRarity: Record<string, number>; bestItem: ItemDto | null } {
  const rows = all<{ rarity: string; count: number }>(
    `SELECT i.rarity, COUNT(*) AS count FROM user_items ui JOIN items i ON i.id = ui.item_id
     WHERE ui.user_id = ? AND ui.used_at IS NULL GROUP BY i.rarity`,
    userId,
  );
  const byRarity: Record<string, number> = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 };
  let total = 0;
  for (const row of rows) {
    byRarity[row.rarity] = Number(row.count);
    total += Number(row.count);
  }
  const best = get<ItemRow>(
    `SELECT i.* FROM user_items ui JOIN items i ON i.id = ui.item_id
     WHERE ui.user_id = ? AND ui.used_at IS NULL ORDER BY i.value_coins DESC LIMIT 1`,
    userId,
  );
  return { total, byRarity, bestItem: best ? toItemDto(best) : null };
}

export function addItemToInventory(userId: string, itemId: string, source: string): string {
  const item = get<{ id: string }>('SELECT id FROM items WHERE id = ?', itemId);
  if (!item) throw ApiError.notFound('Предмет не найден');
  const id = `ui_${randomToken(8)}`;
  run(
    'INSERT INTO user_items (id, user_id, item_id, source, acquired_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)',
    id,
    userId,
    itemId,
    source,
  );
  return id;
}

export interface OwnedItem {
  userItemId: string;
  item: ItemDto;
  acquiredAt: string;
}

export function getOwnedItem(userId: string, userItemId: string): OwnedItem | null {
  const row = get<{ ui_id: string; acquired_at: string } & ItemRow>(
    `SELECT ui.id AS ui_id, ui.acquired_at, i.* FROM user_items ui JOIN items i ON i.id = ui.item_id
     WHERE ui.id = ? AND ui.user_id = ? AND ui.used_at IS NULL`,
    userItemId,
    userId,
  );
  if (!row) return null;
  return { userItemId: row.ui_id, item: toItemDto(row), acquiredAt: row.acquired_at };
}

export function consumeUserItem(userId: string, userItemId: string, reason: string): void {
  const result = run(
    'UPDATE user_items SET used_at = CURRENT_TIMESTAMP, used_reason = ? WHERE id = ? AND user_id = ? AND used_at IS NULL',
    reason,
    userItemId,
    userId,
  );
  if (result.changes === 0) throw ApiError.conflict('Предмет уже использован или не найден');
}
