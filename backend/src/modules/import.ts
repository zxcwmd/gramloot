import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { all, get, run, tx } from '../db/database.js';
import { config } from '../config.js';
import { ApiError } from '../lib/errors.js';
import { randomToken } from '../lib/crypto.js';
import { RARITIES, type Rarity } from '../types.js';
import { logAudit } from './audit.js';
import { stripSerial } from './mappers.js';

export interface RawImportItem {
  name?: unknown;
  collection?: unknown;
  rarity?: unknown;
  valueCoins?: unknown;
  imageBase64?: unknown;
  imageUrl?: unknown;
  externalId?: unknown;
  description?: unknown;
}

export interface ValidatedImportItem {
  name: string;
  collection: string;
  rarity: Rarity;
  valueCoins: number;
  imageUrl: string;
  externalId: string | null;
  description: string | null;
}

export interface ImportPreviewRow {
  id: string;
  status: 'valid' | 'invalid' | 'duplicate';
  reason: string | null;
  item: ValidatedImportItem | null;
  raw: RawImportItem;
}

const IMAGE_SIGNATURES: Array<{ ext: string; mime: string; test: (buffer: Buffer) => boolean }> = [
  {
    ext: 'png',
    mime: 'image/png',
    test: (buffer) => buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47,
  },
  {
    ext: 'webp',
    mime: 'image/webp',
    test: (buffer) =>
      buffer.length > 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP',
  },
  {
    ext: 'jpg',
    mime: 'image/jpeg',
    test: (buffer) => buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
  },
];

function detectImage(buffer: Buffer): { ext: string; mime: string } | null {
  const match = IMAGE_SIGNATURES.find((signature) => signature.test(buffer));
  return match ? { ext: match.ext, mime: match.mime } : null;
}

function isAllowedImageHost(url: URL): boolean {
  const allowed = [...config.importAllowedHosts, ...config.fragmentAllowedHosts];
  const host = url.hostname.toLowerCase();
  return allowed.some((entry) => host === entry.toLowerCase() || host.endsWith(`.${entry.toLowerCase()}`));
}

async function saveImage(buffer: Buffer): Promise<string> {
  if (buffer.length === 0) throw new Error('Пустой файл изображения');
  if (buffer.length > config.maxImportImageBytes) {
    throw new Error(`Изображение больше ${(config.maxImportImageBytes / 1024 / 1024).toFixed(1)} МБ`);
  }
  const detected = detectImage(buffer);
  if (!detected) throw new Error('Разрешены только PNG, WebP или JPEG (проверка сигнатуры файла)');

  const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 24);
  const filename = `${hash}.${detected.ext}`;
  const target = path.join(config.uploadsDir, filename);
  if (!fs.existsSync(target)) {
    fs.mkdirSync(config.uploadsDir, { recursive: true });
    fs.writeFileSync(target, buffer);
  }
  return `/uploads/${filename}`;
}

async function loadImage(item: RawImportItem): Promise<string> {
  if (typeof item.imageBase64 === 'string' && item.imageBase64.startsWith('data:')) {
    const match = /^data:(image\/(png|webp|jpeg));base64,(.+)$/i.exec(item.imageBase64.trim());
    if (!match) throw new Error('Некорректный data URL изображения');
    const buffer = Buffer.from(match[3], 'base64');
    return saveImage(buffer);
  }

  if (typeof item.imageUrl === 'string' && item.imageUrl.trim()) {
    let url: URL;
    try {
      url = new URL(item.imageUrl);
    } catch {
      throw new Error('Некорректный URL изображения');
    }
    if (url.protocol !== 'https:') throw new Error('Разрешены только https-изображения');
    if (!isAllowedImageHost(url)) {
      throw new Error(
        `Домен ${url.hostname} не входит в список разрешённых (IMPORT_ALLOWED_HOSTS / FRAGMENT_ALLOWED_HOSTS)`,
      );
    }

    const response = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: 'follow' });
    if (!response.ok) throw new Error(`Источник изображения ответил ${response.status}`);
    const contentLength = Number(response.headers.get('content-length') ?? 0);
    if (contentLength && contentLength > config.maxImportImageBytes) {
      throw new Error('Изображение превышает лимит размера');
    }
    const declaredType = response.headers.get('content-type') ?? '';
    if (declaredType && !/^image\/(png|webp|jpeg)/i.test(declaredType)) {
      throw new Error(`Недопустимый content-type: ${declaredType}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    return saveImage(buffer);
  }

  throw new Error('Изображение обязательно: загрузите PNG/WebP или укажите разрешённый URL');
}

function normaliseText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLength);
}

export function validateItemInput(raw: RawImportItem):
  | { ok: true; value: Omit<ValidatedImportItem, 'imageUrl'> }
  | { ok: false; reason: string } {
  const name = normaliseText(raw.name, 80);
  if (!name) return { ok: false, reason: 'Название обязательно (до 80 символов)' };
  const cleanedName = stripSerial(name);
  if (!cleanedName) return { ok: false, reason: 'Название не должно состоять только из серийного номера' };

  const collection = normaliseText(raw.collection, 60);
  if (!collection) return { ok: false, reason: 'Коллекция обязательна' };

  const rarity = typeof raw.rarity === 'string' ? raw.rarity.toLowerCase() : '';
  if (!RARITIES.includes(rarity as Rarity)) {
    return { ok: false, reason: `Редкость должна быть одной из: ${RARITIES.join(', ')}` };
  }

  const valueCoins = Number(raw.valueCoins);
  if (!Number.isFinite(valueCoins) || valueCoins < 100 || valueCoins > 10_000_000) {
    return { ok: false, reason: 'Стоимость должна быть от 100 до 10 000 000 Gram-монет' };
  }

  const externalId = normaliseText(raw.externalId, 120) ?? null;
  const description = normaliseText(raw.description, 400);

  return {
    ok: true,
    value: {
      name: cleanedName,
      collection,
      rarity: rarity as Rarity,
      valueCoins: Math.trunc(valueCoins),
      externalId,
      description,
    },
  };
}

function isDuplicate(item: { name: string; collection: string; externalId: string | null }): boolean {
  if (item.externalId) {
    const byExternal = get('SELECT id FROM items WHERE external_id = ?', item.externalId);
    if (byExternal) return true;
  }
  return Boolean(
    get(
      'SELECT id FROM items WHERE LOWER(name) = LOWER(?) AND LOWER(collection) = LOWER(?)',
      item.name,
      item.collection,
    ),
  );
}

export async function uploadImage(dataUrl: string): Promise<string> {
  const match = /^data:(image\/(png|webp|jpeg));base64,(.+)$/i.exec(dataUrl.trim());
  if (!match) throw ApiError.badRequest('Ожидается data URL изображения (PNG, WebP или JPEG)');
  const buffer = Buffer.from(match[3], 'base64');
  try {
    return await saveImage(buffer);
  } catch (error) {
    throw ApiError.badRequest(error instanceof Error ? error.message : 'Не удалось сохранить изображение');
  }
}

export async function createImportPreview(params: {
  actorId: string;
  source: string;
  items: RawImportItem[];
  note?: string;
}): Promise<{ batchId: string; rows: ImportPreviewRow[] }> {
  if (!Array.isArray(params.items) || params.items.length === 0) {
    throw ApiError.badRequest('Нет предметов для импорта');
  }
  if (params.items.length > config.maxImportItems) {
    throw ApiError.badRequest(`За один раз можно импортировать не более ${config.maxImportItems} предметов`);
  }

  const batchId = `imp_${randomToken(8)}`;
  const seen = new Set<string>();
  const rows: ImportPreviewRow[] = [];

  for (const raw of params.items) {
    const validation = validateItemInput(raw);
    if (!validation.ok) {
      rows.push({
        id: `impi_${randomToken(6)}`,
        status: 'invalid',
        reason: validation.reason,
        item: null,
        raw,
      });
      continue;
    }

    const key = `${validation.value.name.toLowerCase()}|${validation.value.collection.toLowerCase()}`;
    if (seen.has(key) || isDuplicate(validation.value)) {
      rows.push({
        id: `impi_${randomToken(6)}`,
        status: 'duplicate',
        reason: 'Такой предмет уже есть в каталоге',
        item: { ...validation.value, imageUrl: '' },
        raw,
      });
      continue;
    }
    seen.add(key);

    try {
      const imageUrl = await loadImage(raw);
      rows.push({
        id: `impi_${randomToken(6)}`,
        status: 'valid',
        reason: null,
        item: { ...validation.value, imageUrl },
        raw: { ...raw, imageBase64: undefined },
      });
    } catch (error) {
      rows.push({
        id: `impi_${randomToken(6)}`,
        status: 'invalid',
        reason: error instanceof Error ? error.message : 'Не удалось обработать изображение',
        item: { ...validation.value, imageUrl: '' },
        raw,
      });
    }
  }

  tx(() => {
    run(
      `INSERT INTO import_batches (id, source, status, note, created_by) VALUES (?, ?, 'preview', ?, ?)`,
      batchId,
      params.source,
      params.note ?? null,
      params.actorId,
    );
    for (const row of rows) {
      run(
        'INSERT INTO import_items (id, batch_id, payload, status, reason) VALUES (?, ?, ?, ?, ?)',
        row.id,
        batchId,
        JSON.stringify({ item: row.item, raw: row.raw }),
        row.status,
        row.reason,
      );
    }
  });

  logAudit(params.actorId, 'import.preview', batchId, {
    source: params.source,
    total: rows.length,
    valid: rows.filter((row) => row.status === 'valid').length,
  });

  return { batchId, rows };
}

export interface ImportBatchView {
  id: string;
  source: string;
  status: 'preview' | 'confirmed' | 'cancelled';
  note: string | null;
  createdAt: string;
  confirmedAt: string | null;
  actor: string | null;
  rows: ImportPreviewRow[];
}

export function getImportBatch(batchId: string): ImportBatchView {
  const batch = get<{
    id: string;
    source: string;
    status: 'preview' | 'confirmed' | 'cancelled';
    note: string | null;
    created_at: string;
    confirmed_at: string | null;
    actor_name: string | null;
    actor_username: string | null;
  }>(
    `SELECT b.*, u.first_name AS actor_name, u.username AS actor_username
     FROM import_batches b LEFT JOIN users u ON u.id = b.created_by WHERE b.id = ?`,
    batchId,
  );
  if (!batch) throw ApiError.notFound('Партия импорта не найдена');

  const rows = all<{ id: string; status: ImportPreviewRow['status']; reason: string | null; payload: string; item_id: string | null }>(
    'SELECT id, status, reason, payload, item_id FROM import_items WHERE batch_id = ? ORDER BY rowid ASC',
    batchId,
  ).map((row) => {
    const payload = JSON.parse(row.payload) as { item: ValidatedImportItem | null; raw: RawImportItem };
    return {
      id: row.id,
      status: row.status,
      reason: row.reason,
      item: payload.item,
      raw: payload.raw,
    } satisfies ImportPreviewRow;
  });

  return {
    id: batch.id,
    source: batch.source,
    status: batch.status,
    note: batch.note,
    createdAt: batch.created_at,
    confirmedAt: batch.confirmed_at,
    actor: batch.actor_username ? `@${batch.actor_username}` : batch.actor_name ?? 'system',
    rows,
  };
}

export function listImportBatches(limit = 30): Array<Omit<ImportBatchView, 'rows'> & { total: number; pending: number }> {
  return all<{
    id: string;
    source: string;
    status: 'preview' | 'confirmed' | 'cancelled';
    note: string | null;
    created_at: string;
    confirmed_at: string | null;
    actor_name: string | null;
    actor_username: string | null;
    total: number;
    pending: number;
  }>(
    `SELECT b.*, u.first_name AS actor_name, u.username AS actor_username,
            (SELECT COUNT(*) FROM import_items ii WHERE ii.batch_id = b.id) AS total,
            (SELECT COUNT(*) FROM import_items ii WHERE ii.batch_id = b.id AND ii.status = 'valid') AS pending
     FROM import_batches b LEFT JOIN users u ON u.id = b.created_by
     ORDER BY b.created_at DESC, b.rowid DESC LIMIT ?`,
    Math.min(Math.max(1, limit), 100),
  ).map((row) => ({
    id: row.id,
    source: row.source,
    status: row.status,
    note: row.note,
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at,
    actor: row.actor_username ? `@${row.actor_username}` : row.actor_name ?? 'system',
    total: Number(row.total),
    pending: Number(row.pending),
  }));
}

export function confirmImport(batchId: string, actorId: string): { imported: number; batch: ImportBatchView } {
  return tx(() => {
    const batch = get<{ id: string; status: string }>('SELECT id, status FROM import_batches WHERE id = ?', batchId);
    if (!batch) throw ApiError.notFound('Партия импорта не найдена');
    if (batch.status !== 'preview') throw ApiError.conflict('Партия уже обработана');

    const rows = all<{ id: string; payload: string; status: string }>(
      `SELECT id, payload, status FROM import_items WHERE batch_id = ? AND status = 'valid'`,
      batchId,
    );

    let imported = 0;
    for (const row of rows) {
      const payload = JSON.parse(row.payload) as { item: ValidatedImportItem | null };
      const item = payload.item;
      if (!item || !item.imageUrl) continue;
      if (isDuplicate(item)) continue;

      const itemId = `itm_${randomToken(8)}`;
      const slugBase = item.name
        .toLowerCase()
        .replace(/[^a-z0-9а-яё]+/gi, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);
      const slug = `${slugBase || 'item'}-${randomToken(3)}`;

      run(
        `INSERT INTO items (id, slug, name, collection, rarity, value_coins, source, external_id, image_url, description, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', CURRENT_TIMESTAMP)`,
        itemId,
        slug,
        item.name,
        item.collection,
        item.rarity,
        item.valueCoins,
        'Fragment import',
        item.externalId,
        item.imageUrl,
        item.description,
      );
      run('UPDATE import_items SET item_id = ? WHERE id = ?', itemId, row.id);
      imported += 1;
    }

    run(
      `UPDATE import_batches SET status = 'confirmed', confirmed_at = CURRENT_TIMESTAMP WHERE id = ?`,
      batchId,
    );

    logAudit(actorId, 'import.confirm', batchId, { imported });
    return { imported, batch: getImportBatch(batchId) };
  });
}

export function cancelImport(batchId: string, actorId: string): ImportBatchView {
  const batch = get<{ id: string; status: string }>('SELECT id, status FROM import_batches WHERE id = ?', batchId);
  if (!batch) throw ApiError.notFound('Партия импорта не найдена');
  if (batch.status !== 'preview') throw ApiError.conflict('Партия уже обработана');
  run(`UPDATE import_batches SET status = 'cancelled' WHERE id = ?`, batchId);
  logAudit(actorId, 'import.cancel', batchId);
  return getImportBatch(batchId);
}

export interface FeedPreviewResult {
  source: string;
  configured: boolean;
  message: string;
  preview?: { batchId: string; rows: ImportPreviewRow[] };
}

/**
 * Импорт из разрешённого источника (JSON-фид, настроенный администратором).
 * Fragment не предоставляет публичного API, поэтому мы не парсим его страницы
 * и не обходим защиту. Если фид не настроен — возвращаем понятное сообщение
 * и предлагаем ручной импорт.
 */
export async function previewFragmentFeed(actorId: string): Promise<FeedPreviewResult> {
  if (!config.fragmentFeedUrl) {
    return {
      source: 'fragment',
      configured: false,
      message:
        'Автоматический источник не настроен. Fragment не публикует официальный API, поэтому GramLOOT не парсит его страницы и не обходит защиту. Используйте ручной импорт разрешённых изображений и метаданных.',
    };
  }

  let payload: unknown;
  try {
    const response = await fetch(config.fragmentFeedUrl, {
      headers: config.fragmentFeedToken ? { Authorization: `Bearer ${config.fragmentFeedToken}` } : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    payload = await response.json();
  } catch (error) {
    throw new ApiError(
      502,
      'feed_unavailable',
      `Источник недоступен: ${error instanceof Error ? error.message : 'ошибка сети'}. Каталог продолжает работать, попробуйте позже или используйте ручной импорт.`,
    );
  }

  const list = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { items?: unknown }).items)
      ? ((payload as { items: unknown[] }).items)
      : null;
  if (!list) throw new ApiError(502, 'feed_invalid', 'Фид не содержит массив items');

  const preview = await createImportPreview({
    actorId,
    source: 'Fragment feed',
    items: list.slice(0, config.maxImportItems) as RawImportItem[],
    note: 'Автоматический предварительный импорт',
  });

  return {
    source: 'fragment',
    configured: true,
    message: 'Предпросмотр готов. Проверьте статусы и подтвердите импорт.',
    preview,
  };
}
