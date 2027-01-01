import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { config, telegramConfigured, serverRoot } from './config.js';
import { createGiftStore } from './db/repository.js';
import { TelegramGiftClient, TelegramError } from './telegram/client.js';
import { GiftAssetLoader } from './services/assetLoader.js';
import multer from 'multer';
import { FragmentImporter, FragmentImportError, normalizeCollectionKey } from './services/fragmentImporter.js';
import { verifyInitData } from './services/initData.js';
import type { NftGiftRecord } from './types.js';

const CASE_IDS = ['starter', 'telegram', 'neon', 'rocket-case', 'royal', 'legendary'];

/** Коллекции GramLOOT, для которых авто-синхронизация ищет модели на Fragment. */
const DEFAULT_FRAGMENT_COLLECTIONS = [
  'PlushPepe', 'PreciousPeach', 'VintageCigar', 'DurovsCap', 'HeartLocket', 'NekoHelmet',
  'SwissWatch', 'IonGem', 'MoonPendant', 'EternalRose', 'AstralShard', 'LootBag',
];

const app = express();
app.use(cors({ origin: config.frontendOrigin === '*' ? '*' : config.frontendOrigin.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '256kb' }));

/* ---------------- rate limiting (скользящее окно по IP) ---------------- */
const buckets = new Map<string, number[]>();
function rateLimit(windowMs: number, max: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
    hits.push(now);
    buckets.set(key, hits);
    if (hits.length > max) {
      res.status(429).json({ ok: false, code: 'RATE_LIMITED', message: 'Слишком много запросов, попробуйте чуть позже' });
      return;
    }
    next();
  };
}

/* ---------------- зависимости ---------------- */
const store = await createGiftStore({
  databaseUrl: config.databaseUrl,
  sqlitePath: config.sqlitePath,
  assetsDir: config.assetsDir,
});
await store.init();

// Ранее сохранённый каталог: assets/catalog.json подмешивается в пустую базу,
// чтобы GramLOOT работал и без доступа к Telegram API.
try {
  const seedFile = path.join(config.assetsDir, 'catalog.json');
  if (fs.existsSync(seedFile)) {
    const parsed = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
    const gifts: NftGiftRecord[] = Array.isArray(parsed.gifts) ? parsed.gifts : Array.isArray(parsed) ? parsed : [];
    if (gifts.length > 0) {
      const seeded = await store.seedIfEmpty(gifts);
      if (seeded > 0) console.log(`[catalog] импортировано ранее сохранённых записей: ${seeded}`);
    }
  }
} catch (err) {
  console.warn('[catalog] не удалось импортировать сохранённый каталог:', err instanceof Error ? err.message : err);
}

const telegram = new TelegramGiftClient();
const loader = new GiftAssetLoader(store, telegram, config.assetsDir);

// Fragment Importer: отдельный модуль БЕЗ MTProto (без API ID/Hash и сессий).
const fragmentImporter = new FragmentImporter({
  store,
  assetsDir: config.assetsDir,
  timeoutMs: config.fragmentTimeoutMs,
  maxPageBytes: config.fragmentMaxPageBytes,
  maxFileBytes: config.fragmentMaxFileBytes,
});

// раздаём скачанные оригинальные модели: /assets/gifts/<collection>/<slug>/model.webp
app.use('/assets', express.static(config.assetsDir, { maxAge: '7d', immutable: false }));

/* ---------------- helpers ---------------- */
function sendError(res: Response, err: unknown) {
  if (err instanceof FragmentImportError) {
    res.status(err.status).json({ ok: false, code: err.code, message: err.message });
    return;
  }
  if (err instanceof TelegramError) {
    const status = err.code === 'TELEGRAM_NOT_CONFIGURED' || err.code === 'SESSION_NOT_AUTHORIZED' ? 503 : 502;
    res.status(status).json({ ok: false, code: err.code, message: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : String(err);
  console.error('[api]', message);
  res.status(500).json({ ok: false, code: 'INTERNAL', message });
}

function tokenOk(req: Request): boolean {
  if (!config.adminToken) return false;
  const given = String(req.header('x-admin-token') || '');
  const a = Buffer.from(given);
  const b = Buffer.from(config.adminToken);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!config.adminToken) {
    res.status(503).json({
      ok: false,
      code: 'ADMIN_DISABLED',
      message: 'Админ-панель выключена: задайте ADMIN_TOKEN в server/.env и перезапустите сервер',
    });
    return;
  }
  if (!tokenOk(req)) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Неверный или отсутствующий x-admin-token' });
    return;
  }
  next();
}

/* ---------------- публичные ручки ---------------- */
app.get('/api/health', rateLimit(60_000, 300), async (_req, res) => {
  const [count, lastSyncAt] = await Promise.all([store.count(), store.getMeta('lastSyncAt')]);
  res.json({
    ok: true,
    driver: store.driver,
    telegram: {
      configured: telegramConfigured,
      sessionPresent: telegram.sessionPresent,
    },
    adminConfigured: Boolean(config.adminToken),
    catalog: { count, lastSyncAt: lastSyncAt ? Number(lastSyncAt) : null },
    sync: syncState,
  });
});

app.get('/api/catalog', rateLimit(60_000, 300), async (req, res) => {
  try {
    const q = req.query;
    const { items, total } = await store.list({
      search: typeof q.search === 'string' ? q.search : undefined,
      collection: typeof q.collection === 'string' ? q.collection : undefined,
      rarity: typeof q.rarity === 'string' ? q.rarity : undefined,
      sort: (['name', 'rarity', 'stars', 'updated'].includes(String(q.sort)) ? String(q.sort) : 'rarity') as any,
      order: q.order === 'asc' ? 'asc' : 'desc',
      limit: Math.min(500, Math.max(1, Number(q.limit || 200))),
      offset: Math.max(0, Number(q.offset || 0)),
    });
    res.json({ ok: true, items, total });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/catalog/collections', rateLimit(60_000, 300), async (_req, res) => {
  res.json({ ok: true, collections: await store.collections() });
});

app.get('/api/catalog/:slug', rateLimit(60_000, 300), async (req, res) => {
  const rec = await store.getBySlug(req.params.slug);
  if (!rec) {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Подарок не найден в каталоге' });
    return;
  }
  res.json({ ok: true, item: rec });
});

app.get('/api/cases/config', rateLimit(60_000, 300), async (_req, res) => {
  res.json({ ok: true, cases: await store.getCaseCollections() });
});

/** Проверка initData (для будущих серверных игровых ручек): баланс/инвентарь на сервере, не на клиенте. */
app.post('/api/auth/verify-init-data', rateLimit(60_000, 120), (req, res) => {
  const initData = String(req.body?.initData || '');
  const result = verifyInitData(initData, config.botToken);
  if (!result.ok) {
    res.status(401).json({ ok: false, code: 'INIT_DATA_INVALID', message: result.reason || 'Невалидная initData' });
    return;
  }
  res.json({ ok: true, user: result.user ?? null });
});

/* ---------------- админка ---------------- */
const syncState: { running: boolean; startedAt: number | null; finishedAt: number | null; error: string | null; lastResult: unknown } = {
  running: false,
  startedAt: null,
  finishedAt: null,
  error: null,
  lastResult: null,
};

async function runSyncInBackground() {
  if (syncState.running) return;
  syncState.running = true;
  syncState.startedAt = Date.now();
  syncState.error = null;
  try {
    const result = await loader.syncCatalog({ downloadAssets: true });
    syncState.lastResult = result;
    await store.setMeta('lastSyncResult', JSON.stringify(result));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    syncState.error = message;
    await store.addError({ scope: 'sync', message });
  } finally {
    syncState.running = false;
    syncState.finishedAt = Date.now();
  }
}

app.get('/api/admin/status', rateLimit(60_000, 300), requireAdmin, async (_req, res) => {
  const [count, collections, lastSyncAt, lastSyncResult, errors] = await Promise.all([
    store.count(),
    store.collections(),
    store.getMeta('lastSyncAt'),
    store.getMeta('lastSyncResult'),
    store.listErrors(50),
  ]);
  const { items } = await store.list({ limit: 500 });
  res.json({
    ok: true,
    driver: store.driver,
    telegram: { configured: telegramConfigured, sessionPresent: telegram.sessionPresent },
    catalog: {
      count,
      collections,
      withImage: items.filter((i) => i.imageUrl).length,
      withAnimation: items.filter((i) => i.animationUrl).length,
      assetErrors: items.filter((i) => i.assetStatus === 'error').length,
      lastSyncAt: lastSyncAt ? Number(lastSyncAt) : null,
      lastSyncResult: lastSyncResult ? JSON.parse(lastSyncResult) : null,
    },
    sync: syncState,
    errors,
  });
});

app.post('/api/admin/sync', rateLimit(60_000, 10), requireAdmin, async (_req, res) => {
  if (syncState.running) {
    res.status(409).json({ ok: false, code: 'SYNC_RUNNING', message: 'Синхронизация уже идёт' });
    return;
  }
  //.Background: скачивание моделей может занять время; клиент поллит /api/admin/status.
  void runSyncInBackground();
  res.status(202).json({ ok: true, started: true, message: 'Синхронизация запущена в фоне' });
});

app.get('/api/admin/errors', rateLimit(60_000, 300), requireAdmin, async (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit || 100)));
  res.json({ ok: true, errors: await store.listErrors(limit) });
});

/** Ручное добавление предмета по ссылке https://t.me/nft/<slug> */
app.post('/api/admin/gifts/manual', rateLimit(60_000, 30), requireAdmin, async (req, res) => {
  try {
    const url = String(req.body?.url || '').trim();
    const m = url.match(/t\.me\/nft\/([A-Za-z0-9_-]+)/) || url.match(/^([A-Za-z0-9_-]+)$/);
    if (!m) {
      res.status(400).json({ ok: false, code: 'BAD_URL', message: 'Нужна ссылка вида https://t.me/nft/<slug>' });
      return;
    }
    const rec = await loader.syncUniqueBySlug(m[1]);
    res.json({ ok: true, item: rec });
  } catch (err) {
    sendError(res, err);
  }
});

/** Повторная загрузка ассетов одной записи. */
app.post('/api/admin/gifts/:id/retry-assets', rateLimit(60_000, 60), requireAdmin, async (req, res) => {
  try {
    const rec = (await store.getById(req.params.id)) || (await store.getBySlug(req.params.id));
    if (!rec) {
      res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Запись не найдена' });
      return;
    }
    const fresh = await loader.retryAssets(rec);
    res.json({ ok: true, item: fresh });
  } catch (err) {
    sendError(res, err);
  }
});

/** Удаление записи каталога (только админ; действие пишется в аудит). */
app.delete('/api/admin/gifts/:slug', rateLimit(60_000, 60), requireAdmin, async (req, res) => {
  try {
    const existing = (await store.getBySlug(req.params.slug)) || (await store.getById(req.params.slug));
    if (!existing) {
      res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Запись не найдена' });
      return;
    }
    const removed = await store.deleteGift(existing.slug);
    await store.addAudit({ actor: 'admin', action: 'gift.delete', target: existing.slug, details: existing.collection });
    res.json({ ok: true, item: removed });
  } catch (err) {
    sendError(res, err);
  }
});

/** Ручное создание/правка записи каталога (метаданные без скачивания). */
app.put('/api/admin/gifts/:slug', rateLimit(60_000, 120), requireAdmin, async (req, res) => {
  try {
    const slug = req.params.slug;
    const existing = await store.getBySlug(slug);
    const now = Date.now();
    const rec: NftGiftRecord = {
      id: existing?.id || `manual-${slug}`,
      giftId: existing?.giftId ?? null,
      slug,
      name: String(req.body?.name || existing?.name || slug),
      modelName: req.body?.modelName ?? existing?.modelName ?? null,
      collection: String(req.body?.collection || existing?.collection || slug),
      imageUrl: req.body?.imageUrl ?? existing?.imageUrl ?? null,
      animationUrl: req.body?.animationUrl ?? existing?.animationUrl ?? null,
      rarity: req.body?.rarity || existing?.rarity || 'common',
      rarityPermille: req.body?.rarityPermille ?? existing?.rarityPermille ?? null,
      background: req.body?.background ?? existing?.background ?? null,
      pattern: req.body?.pattern ?? existing?.pattern ?? null,
      sourceUrl: req.body?.sourceUrl || existing?.sourceUrl || `https://t.me/nft/${slug}`,
      edition: req.body?.edition ?? existing?.edition ?? null,
      stars: req.body?.stars ?? existing?.stars ?? null,
      documentId: existing?.documentId ?? null,
      source: (req.body?.source as any) ?? existing?.source ?? null,
      rarityUnknown: existing?.rarityUnknown ?? undefined,
      mimeType: existing?.mimeType ?? null,
      format: existing?.format ?? null,
      assetStatus: existing?.assetStatus ?? 'none',
      assetError: existing?.assetError ?? null,
      updatedAt: now,
    };
    res.json({ ok: true, item: await store.upsertGift(rec) });
  } catch (err) {
    sendError(res, err);
  }
});

/** Настройка игровых коллекций кейсов: { cases: { telegram: ["PlushPepe", ...] } } */
app.put('/api/admin/cases/config', rateLimit(60_000, 60), requireAdmin, async (req, res) => {
  try {
    const input = (req.body?.cases || {}) as Record<string, unknown>;
    const clean: Record<string, string[]> = {};
    for (const caseId of CASE_IDS) {
      const v = input[caseId];
      if (Array.isArray(v)) clean[caseId] = v.map(String).filter(Boolean);
    }
    await store.setCaseCollections(clean);
    res.json({ ok: true, cases: clean });
  } catch (err) {
    sendError(res, err);
  }
});

/* ---------------- Fragment Importer (админ, без MTProto) ----------------
   Принимаются только fragment.com/gift/… и t.me/nft/…; картинки грузятся
   только с nft.fragment.com / fragment.com, редиректы на чужие домены запрещены,
   формат/размер/прозрачность проверяются по содержимому. В каталог — только
   после подтверждения администратора (preview -> confirm). */
const fragmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.fragmentMaxFileBytes, files: 1 },
});

app.get('/api/admin/audit', rateLimit(60_000, 120), requireAdmin, async (_req, res) => {
  try {
    res.json({ ok: true, audit: await store.listAudit(200) });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/admin/fragment/imports', rateLimit(60_000, 120), requireAdmin, async (_req, res) => {
  try {
    res.json({ ok: true, imports: fragmentImporter.listDrafts() });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/admin/fragment/preview', rateLimit(60_000, 20), requireAdmin, async (req, res) => {
  try {
    const url = String(req.body?.url || '');
    if (!url) {
      res.status(400).json({ ok: false, code: 'BAD_URL', message: 'Укажите ссылку вида https://fragment.com/gift/PlushPepe-1234' });
      return;
    }
    const draft = await fragmentImporter.previewFromUrl(url, 'admin');
    res.json({ ok: true, draft });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/admin/fragment/upload', rateLimit(60_000, 20), requireAdmin, fragmentUpload.single('file'), async (req, res) => {
  try {
    const file = (req as any).file as { buffer: Buffer; originalname?: string } | undefined;
    if (!file?.buffer?.length) {
      res.status(400).json({ ok: false, code: 'BAD_FILE', message: 'Файл не загрузился. Нужен PNG или WebP.' });
      return;
    }
    const editionRaw = req.body?.edition;
    const edition = editionRaw === '' || editionRaw == null ? null : Number(editionRaw);
    const draft = await fragmentImporter.previewFromUpload({
      buffer: file.buffer,
      originalName: file.originalname,
      collection: String(req.body?.collection || ''),
      edition,
      rarity: (req.body?.rarity as any) || null,
    }, 'admin');
    res.json({ ok: true, draft });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/admin/fragment/imports/:id/confirm', rateLimit(60_000, 60), requireAdmin, async (req, res) => {
  try {
    const item = await fragmentImporter.confirmDraft(req.params.id, {
      rarity: (req.body?.rarity as any) || null,
      acknowledgeBackground: Boolean(req.body?.acknowledgeBackground),
    }, 'admin');
    res.json({ ok: true, item });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/admin/fragment/imports/:id/reject', rateLimit(60_000, 60), requireAdmin, async (req, res) => {
  try {
    const draft = await fragmentImporter.rejectDraft(req.params.id, 'admin');
    res.json({ ok: true, draft });
  } catch (err) {
    sendError(res, err);
  }
});


/** Авто-синхронизация с Fragment: сама находит модели нужных коллекций и добавляет в игру. */
async function runFragmentAutoSync(opts: { autoConfirm: boolean; actor: string; collections?: string[]; limitPerCollection?: number }) {
  const caseMap = await store.getCaseCollections().catch(() => ({} as Record<string, string[]>));
  const fromCases = Object.values(caseMap || {}).flat().filter(Boolean);
  const requested = (opts.collections || []).map(String).filter(Boolean);
  const seen = new Set<string>();
  const collections = [...DEFAULT_FRAGMENT_COLLECTIONS, ...fromCases, ...requested].filter((c) => {
    const k = normalizeCollectionKey(c);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const summary = await fragmentImporter.autoSync(collections, {
    autoConfirm: opts.autoConfirm,
    actor: opts.actor,
    limitPerCollection: opts.limitPerCollection ?? 2,
  });
  console.log(`[fragment-auto] добавлено: ${summary.added}, предпросмотров: ${summary.previews}, пропущено: ${summary.skipped}, не найдено: ${summary.notFound}, ошибок: ${summary.errors}`);
  return summary;
}

app.post('/api/admin/fragment/auto-sync', rateLimit(60_000, 10), requireAdmin, async (req, res) => {
  try {
    const summary = await runFragmentAutoSync({
      autoConfirm: Boolean(req.body?.autoConfirm),
      actor: 'admin',
      collections: Array.isArray(req.body?.collections) ? req.body.collections : undefined,
      limitPerCollection: req.body?.limitPerCollection != null ? Number(req.body.limitPerCollection) : 2,
    });
    res.json({ ok: true, summary });
  } catch (err) {
    sendError(res, err);
  }
});

/* ---------------- запуск ---------------- */
app.listen(config.port, config.host, () => {
  console.log(`[gramloot-nft] API http://${config.host}:${config.port} (driver=${store.driver}, assets=${path.join(config.assetsDir, 'gifts')})`);
  console.log(`[gramloot-nft] Telegram API: ${telegramConfigured ? 'настроен' : 'НЕ настроен (синхронизация недоступна, работает сохранённый каталог)'}`);
  if (config.autoSyncOnStart && telegramConfigured) {
    void runSyncInBackground();
  }
  if (config.fragmentAutoSync === 'startup') {
    void runFragmentAutoSync({ autoConfirm: config.fragmentAutoSyncConfirm, actor: 'auto-sync' })
      .catch((err) => console.warn('[fragment-auto] ошибка авто-синхронизации:', err instanceof Error ? err.message : err));
  }
  if (config.fragmentAutoSyncIntervalHours > 0) {
    const ms = config.fragmentAutoSyncIntervalHours * 3_600_000;
    setInterval(() => {
      void runFragmentAutoSync({ autoConfirm: config.fragmentAutoSyncConfirm, actor: 'auto-sync' })
        .catch((err) => console.warn('[fragment-auto] ошибка авто-синхронизации:', err instanceof Error ? err.message : err));
    }, ms).unref?.();
    console.log(`[fragment-auto] периодическая авто-синхронизация каждые ${config.fragmentAutoSyncIntervalHours} ч`);
  }
  void serverRoot;
});
