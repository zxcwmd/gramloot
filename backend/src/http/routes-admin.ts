import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { asyncHandler, ApiError } from '../lib/errors.js';
import { requireAdmin } from '../modules/auth.js';
import { listAudit, logAudit, toAuditView } from '../modules/audit.js';
import {
  createItem,
  createCase,
  deleteCase,
  deleteItem,
  listItems,
  setCaseItems,
  updateCase,
  updateItem,
} from '../modules/catalog.js';
import { getCase, listAllCases } from '../modules/cases.js';
import { allConfigs, readConfig, writeConfig } from '../modules/games/config.js';
import { withChances } from '../modules/games/defaults.js';
import type { SlotsConfig } from '../types.js';
import {
  adminOverview,
  adminUserDetail,
  adjustUserBalance,
  listUsers,
  setUserBanned,
  setUserRole,
} from '../modules/admin.js';
import { listAllPayments, refundPayment } from '../modules/payments.js';
import {
  cancelImport,
  confirmImport,
  createImportPreview,
  getImportBatch,
  listImportBatches,
  previewFragmentFeed,
  uploadImage,
} from '../modules/import.js';
import { rocketService } from '../modules/rocket.js';
import type { Rarity } from '../types.js';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

const raritySchema = z.enum(['common', 'uncommon', 'rare', 'epic', 'legendary']);

/* --------------------------------------------------------------- overview --- */

adminRouter.get(
  '/overview',
  asyncHandler((_req, res) => {
    res.json({
      overview: adminOverview(),
      audit: listAudit(12).map(toAuditView),
      paymentsMode: config.paymentsMode,
      fragmentFeedConfigured: Boolean(config.fragmentFeedUrl),
      rocket: rocketService.debugState,
      games: allConfigs(),
    });
  }),
);

/* ------------------------------------------------------------------ items --- */

adminRouter.get(
  '/items',
  asyncHandler((req, res) => {
    const query = z
      .object({ search: z.string().max(80).optional(), limit: z.coerce.number().int().min(1).max(1000).default(300) })
      .parse(req.query);
    res.json({
      items: listItems({ includeHidden: true, search: query.search, limit: query.limit }),
      cases: listAllCases(),
    });
  }),
);

const itemBody = z.object({
  name: z.string().min(2).max(80),
  collection: z.string().min(2).max(60),
  rarity: raritySchema,
  valueCoins: z.number().int().min(100).max(10_000_000),
  imageUrl: z.string().min(1).max(500),
  source: z.string().max(80).optional(),
  description: z.string().max(400).nullable().optional(),
  status: z.enum(['active', 'hidden']).optional(),
});

adminRouter.post(
  '/items',
  asyncHandler((req, res) => {
    const body = itemBody.parse(req.body);
    const item = createItem({ ...body, rarity: body.rarity as Rarity });
    logAudit(req.user!.id, 'item.create', item.id, item);
    res.status(201).json({ item });
  }),
);

adminRouter.patch(
  '/items/:id',
  asyncHandler((req, res) => {
    const body = itemBody.partial().parse(req.body);
    const item = updateItem(String(req.params.id), { ...body, rarity: body.rarity as Rarity | undefined });
    logAudit(req.user!.id, 'item.update', item.id, body);
    res.json({ item });
  }),
);

adminRouter.delete(
  '/items/:id',
  asyncHandler((req, res) => {
    const result = deleteItem(String(req.params.id));
    logAudit(req.user!.id, 'item.delete', String(req.params.id), result);
    res.json(result);
  }),
);

adminRouter.post(
  '/upload',
  asyncHandler(async (req, res) => {
    const body = z.object({ imageBase64: z.string().min(32) }).parse(req.body);
    const url = await uploadImage(body.imageBase64);
    logAudit(req.user!.id, 'upload.image', null, { url });
    res.status(201).json({ url });
  }),
);

/* ------------------------------------------------------------------ cases --- */

adminRouter.get(
  '/cases',
  asyncHandler((_req, res) => {
    res.json({ cases: listAllCases(), items: listItems({ includeHidden: true, limit: 1000 }) });
  }),
);

const caseBody = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(300).nullable().optional(),
  priceCoins: z.number().int().min(10).max(10_000_000),
  imageUrl: z.string().min(1).max(500),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

adminRouter.post(
  '/cases',
  asyncHandler((req, res) => {
    const body = caseBody.parse(req.body);
    const id = createCase(body);
    logAudit(req.user!.id, 'case.create', id, body);
    res.status(201).json({ case: getCase(id) });
  }),
);

adminRouter.patch(
  '/cases/:id',
  asyncHandler((req, res) => {
    const body = caseBody.partial().parse(req.body);
    updateCase(String(req.params.id), body);
    logAudit(req.user!.id, 'case.update', String(req.params.id), body);
    res.json({ case: getCase(String(req.params.id)) });
  }),
);

adminRouter.delete(
  '/cases/:id',
  asyncHandler((req, res) => {
    deleteCase(String(req.params.id));
    logAudit(req.user!.id, 'case.delete', String(req.params.id));
    res.json({ ok: true });
  }),
);

adminRouter.put(
  '/cases/:id/items',
  asyncHandler((req, res) => {
    const body = z
      .object({
        entries: z
          .array(z.object({ itemId: z.string().min(1), weight: z.number().int().min(1).max(1_000_000) }))
          .min(1)
          .max(100),
      })
      .parse(req.body);
    setCaseItems(String(req.params.id), body.entries);
    logAudit(req.user!.id, 'case.items', String(req.params.id), body.entries);
    res.json({ case: getCase(String(req.params.id)) });
  }),
);

adminRouter.post(
  '/cases/:id/preview-roulette',
  asyncHandler((req, res) => {
    // Предпросмотр рулетки: сервер генерирует демонстрационную последовательность
    // по текущим весам, не списывая средства и не выдавая предмет.
    const caseData = getCase(String(req.params.id));
    if (!caseData.contents || caseData.contents.length === 0) throw ApiError.badRequest('Кейс пуст');
    res.json({
      strip: Array.from({ length: 20 }, () => {
        const contents = caseData.contents!;
        const total = contents.reduce((sum, entry) => sum + entry.weight, 0);
        let roll = Math.random() * total;
        for (const entry of contents) {
          roll -= entry.weight;
          if (roll < 0) return entry.item;
        }
        return contents[contents.length - 1].item;
      }),
      contents: caseData.contents,
    });
  }),
);

/* ------------------------------------------------------------------ games --- */

const slotsSchema = z.object({
  enabled: z.boolean(),
  minBet: z.number().int().min(1).max(100_000),
  maxBet: z.number().int().min(10).max(10_000_000),
  rules: z.string().max(600),
  symbols: z
    .array(
      z.object({
        id: z.string().min(1).max(24),
        label: z.string().min(1).max(24),
        icon: z.string().min(1).max(8),
        weight: z.number().int().min(1).max(10_000),
        payoutThree: z.number().min(0).max(100_000),
        payoutTwo: z.number().min(0).max(1000),
      }),
    )
    .min(3)
    .max(12),
});

const upgradesSchema = z.object({
  enabled: z.boolean(),
  edgePercent: z.number().min(0).max(50),
  minChancePercent: z.number().min(0.1).max(100),
  maxChancePercent: z.number().min(1).max(100),
  rules: z.string().max(600),
});

const rocketSchema = z.object({
  enabled: z.boolean(),
  minBet: z.number().int().min(1).max(100_000),
  maxBet: z.number().int().min(10).max(10_000_000),
  growthPerSecond: z.number().min(0.01).max(0.3),
  houseEdgePercent: z.number().min(0).max(20),
  waitingSeconds: z.number().int().min(3).max(30),
  cooldownSeconds: z.number().int().min(2).max(20),
  maxMultiplier: z.number().min(2).max(1000),
  rules: z.string().max(600),
});

const casesSchema = z.object({
  enabled: z.boolean(),
  rules: z.string().max(600).optional(),
});

adminRouter.get(
  '/games',
  asyncHandler((_req, res) => {
    const slots = readConfig<SlotsConfig>('slots');
    res.json({ configs: { ...allConfigs(), slots: { ...slots, symbols: withChances(slots.symbols) } } });
  }),
);

adminRouter.put(
  '/games/:key',
  asyncHandler((req, res) => {
    const key = z.enum(['slots', 'upgrades', 'rocket', 'cases']).parse(req.params.key);
    const schemas = { slots: slotsSchema, upgrades: upgradesSchema, rocket: rocketSchema, cases: casesSchema } as const;
    const parsed = schemas[key].parse(req.body);
    if (key === 'slots' && (parsed as z.infer<typeof slotsSchema>).minBet > (parsed as z.infer<typeof slotsSchema>).maxBet) {
      throw ApiError.badRequest('Минимальная ставка не может быть больше максимальной');
    }
    if (
      key === 'upgrades' &&
      (parsed as z.infer<typeof upgradesSchema>).minChancePercent > (parsed as z.infer<typeof upgradesSchema>).maxChancePercent
    ) {
      throw ApiError.badRequest('Минимальный шанс не может быть больше максимального');
    }
    if (
      key === 'rocket' &&
      (parsed as z.infer<typeof rocketSchema>).minBet > (parsed as z.infer<typeof rocketSchema>).maxBet
    ) {
      throw ApiError.badRequest('Минимальная ставка не может быть больше максимальной');
    }

    writeConfig(key, parsed);
    logAudit(req.user!.id, 'games.update', key, parsed);
    res.json({ ok: true, config: parsed, appliedTo: 'Изменения применяются к новым раундам' });
  }),
);

/* ------------------------------------------------------------------ users --- */

adminRouter.get(
  '/users',
  asyncHandler((req, res) => {
    const query = z
      .object({
        search: z.string().max(80).optional(),
        limit: z.coerce.number().int().min(1).max(300).default(100),
        offset: z.coerce.number().int().min(0).default(0),
      })
      .parse(req.query);
    res.json({ users: listUsers(query), offset: query.offset });
  }),
);

adminRouter.get(
  '/users/:id',
  asyncHandler((req, res) => {
    res.json(adminUserDetail(String(req.params.id)));
  }),
);

adminRouter.post(
  '/users/:id/balance',
  asyncHandler((req, res) => {
    const body = z
      .object({
        currency: z.enum(['coins', 'gram']),
        delta: z.number().int().min(-10_000_000).max(10_000_000),
        reason: z.string().min(3).max(200),
      })
      .parse(req.body);
    const result = adjustUserBalance({
      actorId: req.user!.id,
      actorName: req.user!.role,
      userId: String(req.params.id),
      ...body,
    });
    res.json(result);
  }),
);

adminRouter.post(
  '/users/:id/role',
  asyncHandler((req, res) => {
    const body = z.object({ role: z.enum(['user', 'admin']) }).parse(req.body);
    const user = setUserRole({ id: req.user!.id, role: req.user!.role }, String(req.params.id), body.role);
    res.json({ user });
  }),
);

adminRouter.post(
  '/users/:id/ban',
  asyncHandler((req, res) => {
    const body = z.object({ banned: z.boolean() }).parse(req.body);
    const user = setUserBanned(req.user!.id, String(req.params.id), body.banned);
    res.json({ user });
  }),
);

/* --------------------------------------------------------------- payments --- */

adminRouter.get(
  '/payments',
  asyncHandler((_req, res) => {
    res.json({ payments: listAllPayments(150), mode: config.paymentsMode });
  }),
);

adminRouter.post(
  '/payments/:id/refund',
  asyncHandler(async (req, res) => {
    const payment = await refundPayment(String(req.params.id));
    logAudit(req.user!.id, 'payment.refund', String(req.params.id), { stars: payment.stars, gram: payment.gram });
    res.json({ payment });
  }),
);

/* ----------------------------------------------------------------- audit --- */

adminRouter.get(
  '/audit',
  asyncHandler((req, res) => {
    const query = z.object({ limit: z.coerce.number().int().min(1).max(300).default(100) }).parse(req.query);
    res.json({ entries: listAudit(query.limit).map(toAuditView) });
  }),
);

/* ---------------------------------------------------------------- import --- */

adminRouter.post(
  '/import/preview',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        note: z.string().max(200).optional(),
        items: z
          .array(
            z
              .object({
                name: z.string().max(200).optional(),
                collection: z.string().max(200).optional(),
                rarity: z.string().max(40).optional(),
                valueCoins: z.union([z.number(), z.string().max(40)]).optional(),
                imageBase64: z.string().max(6_000_000).optional(),
                imageUrl: z.string().max(600).optional(),
                externalId: z.string().max(200).optional(),
                description: z.string().max(600).optional(),
              })
              .passthrough(),
          )
          .min(1)
          .max(config.maxImportItems),
      })
      .parse(req.body);

    const preview = await createImportPreview({
      actorId: req.user!.id,
      source: 'manual',
      items: body.items,
      note: body.note,
    });
    res.json(preview);
  }),
);

adminRouter.post(
  '/import/feed',
  asyncHandler(async (req, res) => {
    const result = await previewFragmentFeed(req.user!.id);
    logAudit(req.user!.id, 'import.feed', result.preview?.batchId ?? null, { configured: result.configured });
    res.json(result);
  }),
);

adminRouter.get(
  '/import/batches',
  asyncHandler((_req, res) => {
    res.json({ batches: listImportBatches(40), feedConfigured: Boolean(config.fragmentFeedUrl) });
  }),
);

adminRouter.get(
  '/import/batches/:id',
  asyncHandler((req, res) => {
    res.json({ batch: getImportBatch(String(req.params.id)) });
  }),
);

adminRouter.post(
  '/import/batches/:id/confirm',
  asyncHandler((req, res) => {
    res.json(confirmImport(String(req.params.id), req.user!.id));
  }),
);

adminRouter.post(
  '/import/batches/:id/cancel',
  asyncHandler((req, res) => {
    res.json({ batch: cancelImport(String(req.params.id), req.user!.id) });
  }),
);

/* ------------------------------------------------------------ integrations --- */

adminRouter.get(
  '/integrations',
  asyncHandler((_req, res) => {
    res.json({
      botConfigured: config.botTokenConfigured,
      paymentsMode: config.paymentsMode,
      webhookSecretConfigured: Boolean(config.webhookSecret),
      ownerIds: config.ownerIds,
      adminIds: config.adminIds,
      fragmentFeedConfigured: Boolean(config.fragmentFeedUrl),
      fragmentAllowedHosts: config.fragmentAllowedHosts,
      importAllowedHosts: config.importAllowedHosts,
      devAuth: config.allowDevAuth,
      hint:
        'Fragment не предоставляет официальный публичный API. Укажите FRAGMENT_FEED_URL на разрешённый JSON-фид или используйте ручной импорт.',
    });
  }),
);

