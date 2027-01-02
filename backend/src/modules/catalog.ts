import { all, get, run, tx } from '../db/database.js';
import { ApiError } from '../lib/errors.js';
import { randomToken } from '../lib/crypto.js';
import type { ItemDto } from '../types.js';
import type { ItemRow } from './mappers.js';
import { toItemDto } from './mappers.js';

export interface ItemInput {
  name: string;
  collection: string;
  rarity: ItemDto['rarity'];
  valueCoins: number;
  imageUrl: string;
  source?: string;
  description?: string | null;
  status?: 'active' | 'hidden';
  slug?: string;
}

export function listItems(params: { includeHidden?: boolean; search?: string; limit?: number } = {}): ItemDto[] {
  const conditions: string[] = [];
  const args: unknown[] = [];
  if (!params.includeHidden) {
    conditions.push("status = 'active'");
  }
  if (params.search) {
    conditions.push('(LOWER(name) LIKE ? OR LOWER(collection) LIKE ?)');
    const query = `%${params.search.trim().toLowerCase()}%`;
    args.push(query, query);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = Math.min(Math.max(1, params.limit ?? 300), 1000);
  return all<ItemRow>(`SELECT * FROM items ${where} ORDER BY value_coins DESC LIMIT ?`, ...args, limit).map(toItemDto);
}

export function getItemById(id: string): ItemDto {
  const row = get<ItemRow>('SELECT * FROM items WHERE id = ?', id);
  if (!row) throw ApiError.notFound('Предмет не найден');
  return toItemDto(row);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function createItem(input: ItemInput): ItemDto {
  return tx(() => {
    const id = `itm_${randomToken(8)}`;
    let slug = input.slug?.trim() || slugify(input.name) || `item-${randomToken(3)}`;
    if (get('SELECT id FROM items WHERE slug = ?', slug)) slug = `${slug}-${randomToken(3)}`;

    run(
      `INSERT INTO items (id, slug, name, collection, rarity, value_coins, source, image_url, description, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      slug,
      input.name.trim(),
      input.collection.trim(),
      input.rarity,
      Math.trunc(input.valueCoins),
      input.source?.trim() || 'GramLOOT original',
      input.imageUrl.trim(),
      input.description ?? null,
      input.status ?? 'active',
    );
    return getItemById(id);
  });
}

export function updateItem(id: string, input: Partial<ItemInput>): ItemDto {
  return tx(() => {
    const existing = get<ItemRow>('SELECT * FROM items WHERE id = ?', id);
    if (!existing) throw ApiError.notFound('Предмет не найден');

    run(
      `UPDATE items SET name = ?, collection = ?, rarity = ?, value_coins = ?, source = ?, image_url = ?,
         description = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      input.name?.trim() ?? existing.name,
      input.collection?.trim() ?? existing.collection,
      input.rarity ?? existing.rarity,
      input.valueCoins === undefined ? existing.value_coins : Math.trunc(input.valueCoins),
      input.source?.trim() ?? existing.source,
      input.imageUrl?.trim() ?? existing.image_url,
      input.description === undefined ? existing.description : input.description,
      input.status ?? existing.status,
      id,
    );
    return getItemById(id);
  });
}

export function deleteItem(id: string): { deleted: boolean; hidden: boolean } {
  return tx(() => {
    const existing = get<ItemRow>('SELECT * FROM items WHERE id = ?', id);
    if (!existing) throw ApiError.notFound('Предмет не найден');
    const used = get<{ count: number }>('SELECT COUNT(*) AS count FROM user_items WHERE item_id = ?', id);
    const inCase = get<{ count: number }>('SELECT COUNT(*) AS count FROM case_items WHERE item_id = ?', id);

    if (Number(used?.count ?? 0) > 0 || Number(inCase?.count ?? 0) > 0) {
      run(`UPDATE items SET status = 'hidden', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, id);
      return { deleted: false, hidden: true };
    }
    run('DELETE FROM items WHERE id = ?', id);
    return { deleted: true, hidden: false };
  });
}

export interface CaseInput {
  name: string;
  description?: string | null;
  priceCoins: number;
  imageUrl: string;
  accent?: string;
  isActive?: boolean;
  sortOrder?: number;
}

export function createCase(input: CaseInput): string {
  return tx(() => {
    const id = `case_${randomToken(8)}`;
    let slug = slugify(input.name) || `case-${randomToken(3)}`;
    if (get('SELECT id FROM cases WHERE slug = ?', slug)) slug = `${slug}-${randomToken(3)}`;
    run(
      `INSERT INTO cases (id, slug, name, description, price_coins, image_url, accent, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      slug,
      input.name.trim(),
      input.description ?? null,
      Math.trunc(input.priceCoins),
      input.imageUrl.trim(),
      input.accent ?? '#229ED9',
      input.isActive === false ? 0 : 1,
      input.sortOrder ?? 100,
    );
    return id;
  });
}

export function updateCase(id: string, input: Partial<CaseInput>): void {
  tx(() => {
    const existing = get<{ id: string }>('SELECT id FROM cases WHERE id = ?', id);
    if (!existing) throw ApiError.notFound('Кейс не найден');
    const current = get<{
      name: string;
      description: string | null;
      price_coins: number;
      image_url: string;
      accent: string;
      is_active: number;
      sort_order: number;
    }>('SELECT * FROM cases WHERE id = ?', id)!;

    run(
      `UPDATE cases SET name = ?, description = ?, price_coins = ?, image_url = ?, accent = ?, is_active = ?, sort_order = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      input.name?.trim() ?? current.name,
      input.description === undefined ? current.description : input.description,
      input.priceCoins === undefined ? current.price_coins : Math.trunc(input.priceCoins),
      input.imageUrl?.trim() ?? current.image_url,
      input.accent ?? current.accent,
      input.isActive === undefined ? current.is_active : input.isActive ? 1 : 0,
      input.sortOrder === undefined ? current.sort_order : Math.trunc(input.sortOrder),
      id,
    );
  });
}

export function deleteCase(id: string): void {
  tx(() => {
    const existing = get<{ id: string }>('SELECT id FROM cases WHERE id = ?', id);
    if (!existing) throw ApiError.notFound('Кейс не найден');
    run('DELETE FROM cases WHERE id = ?', id);
  });
}

export function setCaseItems(caseId: string, entries: Array<{ itemId: string; weight: number }>): void {
  tx(() => {
    const existing = get<{ id: string }>('SELECT id FROM cases WHERE id = ?', caseId);
    if (!existing) throw ApiError.notFound('Кейс не найден');
    if (entries.length === 0) throw ApiError.badRequest('Кейс должен содержать хотя бы один предмет');

    run('DELETE FROM case_items WHERE case_id = ?', caseId);
    for (const entry of entries) {
      const item = get<{ id: string }>('SELECT id FROM items WHERE id = ?', entry.itemId);
      if (!item) throw ApiError.badRequest(`Предмет ${entry.itemId} не найден`);
      run(
        'INSERT INTO case_items (case_id, item_id, weight) VALUES (?, ?, ?)',
        caseId,
        entry.itemId,
        Math.max(1, Math.trunc(entry.weight)),
      );
    }
  });
}
