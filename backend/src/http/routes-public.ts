import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { asyncHandler, ApiError } from '../lib/errors.js';
import {
  attachUser,
  loginAsDevUser,
  loginWithTelegram,
  logout,
  requireAuth,
} from '../modules/auth.js';
import { all, get, run, tx } from '../db/database.js';
import { toUserDto, toLedgerDto, type UserRow } from '../modules/mappers.js';
import { getBalance, changeBalance, getLedger, ledgerExists } from '../modules/economy.js';
import { inventoryStats, listInventory } from '../modules/inventory.js';
import { getCase, listCases, openCase, recentCaseDrops } from '../modules/cases.js';
import { getSlotsPublicConfig, spinSlots } from '../modules/slots.js';
import { attemptUpgrade, buildPreview, getUpgradeConfig } from '../modules/upgrades.js';
import { rocketService } from '../modules/rocket.js';
import { allConfigs, readConfig } from '../modules/games/config.js';
import { listItems } from '../modules/catalog.js';
import { buyCosmetic, getShop, equipCosmetic } from '../modules/shop.js';
import {
  cancelPayment,
  createPayment,
  demoCompletePayment,
  findPaymentByPayload,
  fulfilPayment,
} from '../modules/payments.js';
import { rateLimit } from './rate-limit.js';
import { answerPreCheckoutQuery, sendMessage, sendWebAppButton } from '../lib/telegram.js';

export const publicRouter = Router();

const DAILY_BONUS = 2500;

/* ------------------------------------------------------------------ auth --- */

publicRouter.post(
  '/auth/session',
  rateLimit({ key: 'auth', limit: 30 }),
  asyncHandler((req, res) => {
    const body = z.object({ initData: z.string().min(1, 'initData обязателен') }).parse(req.body);
    const result = loginWithTelegram(body.initData);
    res.json(result);
  }),
);

publicRouter.post(
  '/auth/dev',
  rateLimit({ key: 'auth-dev', limit: 30 }),
  asyncHandler((req, res) => {
    const body = z.object({ kind: z.enum(['player', 'admin']).default('player') }).parse(req.body ?? {});
    const result = loginAsDevUser(body.kind);
    res.json(result);
  }),
);

publicRouter.delete(
  '/auth/session',
  asyncHandler((req, res) => {
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) logout(header.slice(7));
    res.json({ ok: true });
  }),
);

/* -------------------------------------------------------------------- me --- */

publicRouter.get(
  '/me',
  requireAuth,
  asyncHandler((req, res) => {
    const user = get<UserRow>('SELECT * FROM users WHERE id = ?', req.user!.id)!;
    const stats = inventoryStats(user.id);
    const wallet = getBalance(user.id);
    const dailyAvailableAt = user.daily_bonus_at
      ? new Date(new Date(user.daily_bonus_at).getTime() + 86_400_000).toISOString()
      : new Date(0).toISOString();

    res.json({
      user: toUserDto(user),
      wallet,
      inventory: stats,
      dailyBonus: {
        amount: DAILY_BONUS,
        available: new Date(dailyAvailableAt).getTime() <= Date.now(),
        availableAt: dailyAvailableAt,
      },
      paymentsMode: config.paymentsMode,
      botConfigured: config.botTokenConfigured,
      devAuth: config.allowDevAuth,
    });
  }),
);

publicRouter.get(
  '/me/ledger',
  requireAuth,
  asyncHandler((req, res) => {
    const query = z
      .object({
        currency: z.enum(['coins', 'gram']).optional(),
        limit: z.coerce.number().int().min(1).max(200).default(50),
      })
      .parse(req.query);
    const rows = getLedger(req.user!.id, query.limit, query.currency);
    res.json({ entries: rows.map((row) => toLedgerDto({ ...row })) });
  }),
);

publicRouter.get(
  '/me/inventory',
  requireAuth,
  asyncHandler((req, res) => {
    const query = z
      .object({
        search: z.string().max(80).optional(),
        rarity: z.enum(['all', 'common', 'uncommon', 'rare', 'epic', 'legendary']).default('all'),
        sort: z.enum(['value_desc', 'value_asc', 'date_desc', 'date_asc']).default('value_desc'),
        limit: z.coerce.number().int().min(1).max(500).default(200),
      })
      .parse(req.query);

    res.json({
      entries: listInventory(req.user!.id, query),
      stats: inventoryStats(req.user!.id),
    });
  }),
);

publicRouter.post(
  '/me/daily-bonus',
  requireAuth,
  rateLimit({ key: 'daily', limit: 10 }),
  asyncHandler((req, res) => {
    const userId = req.user!.id;
    const result = tx(() => {
      const user = get<UserRow>('SELECT * FROM users WHERE id = ?', userId)!;
      if (user.daily_bonus_at) {
        const nextAt = new Date(user.daily_bonus_at).getTime() + 86_400_000;
        if (nextAt > Date.now()) {
          throw ApiError.conflict('Бонус уже получен', { availableAt: new Date(nextAt).toISOString() });
        }
      }
      run('UPDATE users SET daily_bonus_at = CURRENT_TIMESTAMP WHERE id = ?', userId);
      const refId = `daily_${new Date().toISOString().slice(0, 10)}_${userId}`;
      if (!ledgerExists(userId, 'daily_bonus', refId)) {
        changeBalance({
          userId,
          currency: 'coins',
          delta: DAILY_BONUS,
          type: 'daily_bonus',
          refId,
          note: 'Ежедневный бонус',
        });
      }
      return { wallet: getBalance(userId) };
    });
    res.json({ ...result, amount: DAILY_BONUS });
  }),
);

publicRouter.post(
  '/me/equip',
  requireAuth,
  asyncHandler((req, res) => {
    const body = z
      .object({ kind: z.enum(['frame', 'badge']), cosmeticId: z.string().min(1).nullable() })
      .parse(req.body);
    const result = equipCosmetic(req.user!.id, body.kind, body.cosmeticId);
    res.json(result);
  }),
);

publicRouter.get(
  '/me/rounds',
  requireAuth,
  asyncHandler((req, res) => {
    const rows = all<{ id: string; game: string; bet: number; payout: number; result: string; created_at: string }>(
      'SELECT id, game, bet, payout, result, created_at FROM rounds WHERE user_id = ? ORDER BY rowid DESC LIMIT 30',
      req.user!.id,
    );
    res.json({
      rounds: rows.map((row) => ({
        id: row.id,
        game: row.game,
        bet: row.bet,
        payout: row.payout,
        result: safeParse(row.result),
        createdAt: row.created_at,
      })),
    });
  }),
);

function safeParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/* ----------------------------------------------------------------- items --- */

publicRouter.get(
  '/items',
  asyncHandler((req, res) => {
    const query = z
      .object({ search: z.string().max(80).optional(), limit: z.coerce.number().int().min(1).max(500).default(200) })
      .parse(req.query);
    res.json({ items: listItems({ search: query.search, limit: query.limit }) });
  }),
);

publicRouter.get(
  '/meta',
  asyncHandler((_req, res) => {
    res.json({
      app: 'GramLOOT',
      version: '1.0.0',
      currencies: {
        coins: 'Бесплатные Gram-монеты для игровых режимов',
        gram: 'Премиальный Gram из Telegram Stars — только для косметики',
      },
      disclaimer:
        'GramLOOT — развлекательное приложение с виртуальной экономикой. Нет реальных ставок, вывода средств и обмена виртуальных монет на деньги.',
      paymentsMode: config.paymentsMode,
      fragment: {
        automatedFeedConfigured: Boolean(config.fragmentFeedUrl),
        note: 'Fragment не публикует официальный API. Автоматический импорт работает только через разрешённый фид, настроенный администратором; в остальных случаях используйте ручной импорт.',
      },
    });
  }),
);

/* ------------------------------------------------------------------ cases --- */

publicRouter.get(
  '/cases',
  asyncHandler((_req, res) => {
    res.json({ cases: listCases() });
  }),
);

publicRouter.get(
  '/cases/:id',
  asyncHandler((req, res) => {
    res.json({ case: getCase(String(req.params.id)) });
  }),
);

publicRouter.get(
  '/cases-drops',
  asyncHandler((_req, res) => {
    res.json({ drops: recentCaseDrops(14) });
  }),
);

publicRouter.post(
  '/cases/:id/open',
  requireAuth,
  rateLimit({ key: 'case-open', limit: 40 }),
  asyncHandler((req, res) => {
    const idempotencyKey =
      (typeof req.headers['idempotency-key'] === 'string' && req.headers['idempotency-key']) ||
      z.object({ idempotencyKey: z.string().min(8).max(120) }).parse(req.body).idempotencyKey;
    const result = openCase(req.user!.id, String(req.params.id), idempotencyKey);
    res.json(result);
  }),
);

/* ------------------------------------------------------------------ games --- */

publicRouter.get(
  '/games',
  asyncHandler((_req, res) => {
    res.json({
      configs: { ...allConfigs(), slots: getSlotsPublicConfig(), upgrades: readConfig('upgrades') },
    });
  }),
);

publicRouter.get(
  '/games/slots',
  asyncHandler((_req, res) => {
    res.json({ config: getSlotsPublicConfig() });
  }),
);

publicRouter.post(
  '/games/slots/spin',
  requireAuth,
  rateLimit({ key: 'slots', limit: 60 }),
  asyncHandler((req, res) => {
    const body = z
      .object({ bet: z.number().int().positive(), idempotencyKey: z.string().min(8).max(120) })
      .parse(req.body);
    res.json(spinSlots(req.user!.id, body.bet, body.idempotencyKey));
  }),
);

publicRouter.get(
  '/games/upgrades/config',
  asyncHandler((_req, res) => {
    res.json({ config: getUpgradeConfig() });
  }),
);

publicRouter.get(
  '/games/upgrades/preview',
  requireAuth,
  asyncHandler((req, res) => {
    const query = z.object({ inventoryId: z.string().min(1) }).parse(req.query);
    res.json(buildPreview(req.user!.id, query.inventoryId));
  }),
);

publicRouter.post(
  '/games/upgrades/attempt',
  requireAuth,
  rateLimit({ key: 'upgrade', limit: 40 }),
  asyncHandler((req, res) => {
    const key =
      (typeof req.headers['idempotency-key'] === 'string' && req.headers['idempotency-key']) || undefined;
    const body = z
      .object({
        inventoryId: z.string().min(1),
        targetItemId: z.string().min(1),
        idempotencyKey: z.string().min(8).max(120).optional(),
      })
      .parse(req.body);
    const idempotencyKey = key || body.idempotencyKey;
    if (!idempotencyKey) throw ApiError.badRequest('Требуется idempotencyKey');
    res.json(attemptUpgrade(req.user!.id, body.inventoryId, body.targetItemId, idempotencyKey));
  }),
);

/* ----------------------------------------------------------------- rocket --- */

publicRouter.get(
  '/games/rocket/state',
  asyncHandler((req, res) => {
    attachUser(req);
    res.json(rocketService.snapshot(req.user?.id));
  }),
);

publicRouter.get(
  '/games/rocket/history',
  asyncHandler((_req, res) => {
    res.json({ history: rocketService.getHistory(30), config: rocketService.getConfig() });
  }),
);

publicRouter.get('/games/rocket/stream', (req, res) => {
  attachUser(req);
  const userId = req.user?.id;

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');

  const send = (event: string, payload: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    send('snapshot', rocketService.snapshot(userId));
  } catch {
    /* rocket not ready yet */
  }

  const unsubscribe = rocketService.subscribe((event) => {
    send(event.type, event.payload);
  });

  const heartbeat = setInterval(() => {
    try {
      res.write(`event: ping\ndata: ${JSON.stringify({ serverTime: Date.now() })}\n\n`);
    } catch {
      /* closed */
    }
  }, 15_000);
  heartbeat.unref?.();

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
    res.end();
  });
});

publicRouter.post(
  '/games/rocket/bet',
  requireAuth,
  rateLimit({ key: 'rocket-bet', limit: 40 }),
  asyncHandler((req, res) => {
    const body = z
      .object({
        amount: z.number().int().positive(),
        autoCashout: z.number().min(1.05).max(1000).nullable().optional(),
        idempotencyKey: z.string().min(8).max(120),
      })
      .parse(req.body);
    res.json(rocketService.placeBet(req.user!.id, body.amount, body.autoCashout ?? null, body.idempotencyKey));
  }),
);

publicRouter.post(
  '/games/rocket/cashout',
  requireAuth,
  rateLimit({ key: 'rocket-cashout', limit: 60 }),
  asyncHandler((req, res) => {
    res.json(rocketService.cashOut(req.user!.id));
  }),
);

/* ------------------------------------------------------------------- shop --- */

publicRouter.get(
  '/shop',
  requireAuth,
  asyncHandler((req, res) => {
    res.json(getShop(req.user!.id));
  }),
);

publicRouter.post(
  '/shop/payments',
  requireAuth,
  rateLimit({ key: 'payment', limit: 20 }),
  asyncHandler(async (req, res) => {
    const body = z.object({ packageId: z.string().min(1) }).parse(req.body);
    const result = await createPayment(req.user!.id, body.packageId);
    res.json(result);
  }),
);

publicRouter.post(
  '/shop/payments/:id/demo-complete',
  requireAuth,
  rateLimit({ key: 'payment-demo', limit: 20 }),
  asyncHandler((req, res) => {
    const result = demoCompletePayment(req.user!.id, String(req.params.id));
    res.json(result);
  }),
);

publicRouter.post(
  '/shop/payments/:id/cancel',
  requireAuth,
  asyncHandler((req, res) => {
    res.json({ payment: cancelPayment(req.user!.id, String(req.params.id)) });
  }),
);

publicRouter.post(
  '/shop/cosmetics/:id/buy',
  requireAuth,
  rateLimit({ key: 'cosmetic-buy', limit: 30 }),
  asyncHandler((req, res) => {
    res.json(buyCosmetic(req.user!.id, String(req.params.id)));
  }),
);

/* -------------------------------------------------------------- telegram --- */

publicRouter.post(
  '/telegram/webhook',
  asyncHandler(async (req, res) => {
    if (config.webhookSecret) {
      const header = req.headers['x-telegram-bot-api-secret-token'];
      if (header !== config.webhookSecret) {
        throw ApiError.unauthorized('Неверный секрет вебхука');
      }
    }

    const update = req.body ?? {};

    if (update.pre_checkout_query) {
      const query = update.pre_checkout_query as {
        id: string;
        invoice_payload: string;
        total_amount: number;
        currency: string;
      };
      const payment = findPaymentByPayload(query.invoice_payload);
      const valid =
        Boolean(payment) &&
        payment!.status === 'pending' &&
        query.currency === 'XTR' &&
        Math.trunc(query.total_amount) === Number(payment!.stars_amount);

      if (!config.botTokenConfigured) {
        res.json({ ok: true });
        return;
      }

      await answerPreCheckoutQuery(
        query.id,
        valid,
        valid ? undefined : 'Заказ не найден или сумма не совпадает. Создайте новый счёт в приложении.',
      );
      res.json({ ok: true });
      return;
    }

    const payment = update.message?.successful_payment;
    if (payment) {
      try {
        fulfilPayment({
          payload: payment.invoice_payload,
          chargeId: payment.telegram_payment_charge_id,
          starsAmount: payment.total_amount,
          currency: payment.currency,
          rawUpdate: update,
        });
      } catch (error) {
        console.error('[webhook] fulfil failed:', error);
      }
      res.json({ ok: true });
      return;
    }

    const text: string | undefined = update.message?.text;
    const chatId: number | undefined = update.message?.chat?.id ?? update.message?.from?.id;

    if (typeof text === 'string' && chatId) {
      // Вебхук всегда отвечает 200, чтобы Telegram не ретраил доставку.
      res.json({ ok: true });
      try {
        if (text.startsWith('/start')) {
          const intro =
            'GramLOOT — коллекционные подарки и мини-игры на виртуальные монеты.\n' +
            'Монеты Gram-coin нельзя вывести или обменять на реальные деньги. Отдельная валюта Gram (XTR) нужна только для косметики.';
          if (config.publicUrl) {
            await sendWebAppButton({ chatId, text: intro, url: config.publicUrl, label: 'Открыть GramLOOT' });
          } else {
            await sendMessage(chatId, intro);
          }
        } else if (text.startsWith('/paysupport')) {
          await sendMessage(
            chatId,
            'Поддержка по платежам GramLOOT: опишите проблему и приложите номер операции из раздела «Магазин → История» внутри приложения. ' +
              'Запросы на возврат покупок в Telegram Stars рассматриваются в течение 24 часов.',
          );
        }
      } catch (error) {
        console.error('[webhook] reply failed:', error);
      }
      return;
    }

    res.json({ ok: true });
  }),
);
