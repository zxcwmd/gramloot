import { all, get, run, tx } from '../db/database.js';
import { config } from '../config.js';
import { ApiError } from '../lib/errors.js';
import { randomToken } from '../lib/crypto.js';
import { changeBalance, getBalance } from './economy.js';
import { toPaymentDto, type PaymentRow } from './mappers.js';
import type { PaymentDto } from '../types.js';
import { findPackage, SHOP_PACKAGES } from './shop/catalog.js';
import { createStarsInvoiceLink, refundStarPayment } from '../lib/telegram.js';
import { randomUUID } from 'node:crypto';

export interface CreatePaymentResult {
  payment: PaymentDto;
  invoiceUrl: string | null;
  mode: 'stars' | 'demo';
  stars: number;
  gram: number;
}

function paymentRow(id: string): PaymentRow {
  const row = get<PaymentRow>('SELECT * FROM payments WHERE id = ?', id);
  if (!row) throw ApiError.notFound('Платёж не найден');
  return row;
}

export function listPayments(userId: string, limit = 25): PaymentDto[] {
  return all<PaymentRow>(
    'SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?',
    userId,
    Math.min(Math.max(1, limit), 100),
  ).map(toPaymentDto);
}

export function listAllPayments(limit = 100): Array<PaymentDto & { userId: string; chargeId: string | null }> {
  return all<PaymentRow & { user_id: string; telegram_charge_id: string | null }>(
    'SELECT * FROM payments ORDER BY created_at DESC, rowid DESC LIMIT ?',
    Math.min(Math.max(1, limit), 300),
  ).map((row) => ({
    ...toPaymentDto(row),
    userId: row.user_id,
    chargeId: row.telegram_charge_id ?? null,
  }));
}

export async function createPayment(userId: string, packageId: string): Promise<CreatePaymentResult> {
  const pkg = findPackage(packageId);
  if (!pkg) throw ApiError.notFound('Пакет Gram не найден');
  if (pkg.stars < config.minStars) throw ApiError.badRequest('Некорректная цена пакета');

  const paymentId = `pay_${randomUUID()}`;
  const payload = `glp_${randomToken(12)}`;

  run(
    `INSERT INTO payments (id, user_id, package_id, package_title, gram_amount, stars_amount, status, invoice_payload)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
    paymentId,
    userId,
    pkg.id,
    pkg.title,
    pkg.gram,
    pkg.stars,
    payload,
  );

  if (config.paymentsMode === 'demo' || !config.botTokenConfigured) {
    return {
      payment: toPaymentDto(paymentRow(paymentId)),
      invoiceUrl: null,
      mode: 'demo',
      stars: pkg.stars,
      gram: pkg.gram,
    };
  }

  try {
    const url = await createStarsInvoiceLink({
      title: `GramLOOT · ${pkg.title}`,
      description: `${pkg.gram} Gram для косметики GramLOOT. Внутриигровая валюта, не является криптовалютой.`,
      payload,
      amountStars: pkg.stars,
      label: `${pkg.gram} Gram`,
    });
    run('UPDATE payments SET invoice_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', url, paymentId);
    return {
      payment: toPaymentDto(paymentRow(paymentId)),
      invoiceUrl: url,
      mode: 'stars',
      stars: pkg.stars,
      gram: pkg.gram,
    };
  } catch (error) {
    run(`UPDATE payments SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, paymentId);
    console.error('[payments] createInvoiceLink failed:', error);
    throw new ApiError(502, 'invoice_failed', 'Не удалось создать счёт Telegram Stars. Попробуйте позже.');
  }
}

/**
 * Идемпотентное начисление Gram. Единственный путь выдачи товара:
 * вызвать можно только с уникальным telegram_charge_id.
 */
export function fulfilPayment(params: {
  paymentId?: string;
  payload?: string;
  chargeId: string;
  starsAmount: number;
  currency: string;
  rawUpdate?: unknown;
}): { payment: PaymentDto; gram: number; balance: number; alreadyProcessed: boolean } {
  if (params.currency !== 'XTR') {
    throw ApiError.badRequest('Ожидается оплата в Telegram Stars (XTR)');
  }
  if (!params.chargeId) throw ApiError.badRequest('Отсутствует идентификатор платежа');

  return tx(() => {
    const row = params.paymentId
      ? get<PaymentRow>('SELECT * FROM payments WHERE id = ?', params.paymentId)
      : get<PaymentRow>('SELECT * FROM payments WHERE invoice_payload = ?', params.payload ?? '');
    if (!row) throw ApiError.notFound('Платёж не найден');

    if (row.status === 'paid') {
      return {
        payment: toPaymentDto(row),
        gram: Number(row.gram_amount),
        balance: getBalance(row.user_id).gram,
        alreadyProcessed: true,
      };
    }
    if (row.status === 'refunded') throw ApiError.conflict('Платёж был возвращён');

    const existingCharge = get<{ id: string }>(
      'SELECT id FROM payments WHERE telegram_charge_id = ?',
      params.chargeId,
    );
    if (existingCharge && existingCharge.id !== row.id) {
      throw ApiError.conflict('Этот платёж уже был зачтён другому заказу');
    }

    if (Math.trunc(params.starsAmount) !== Number(row.stars_amount)) {
      throw ApiError.badRequest('Сумма платежа не совпадает с заказом');
    }

    run(
      `UPDATE payments SET status = 'paid', paid_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP,
         telegram_charge_id = ?, raw_update = ? WHERE id = ? AND status = 'pending'`,
      params.chargeId,
      params.rawUpdate ? JSON.stringify(params.rawUpdate) : null,
      row.id,
    );

    const fresh = paymentRow(row.id);
    const balance = changeBalance({
      userId: fresh.user_id,
      currency: 'gram',
      delta: Number(fresh.gram_amount),
      type: 'payment',
      refId: fresh.id,
      note: `Покупка ${fresh.gram_amount} Gram (${fresh.stars_amount} ⭐)`,
    });

    return { payment: toPaymentDto(fresh), gram: Number(fresh.gram_amount), balance, alreadyProcessed: false };
  });
}

/** Demo payments only exist when PAYMENTS_MODE=demo and no real bot is connected. */
export function demoCompletePayment(userId: string, paymentId: string): ReturnType<typeof fulfilPayment> {
  if (config.paymentsMode !== 'demo') {
    throw ApiError.forbidden('Тестовые платежи отключены: включён режим Telegram Stars');
  }
  const row = get<PaymentRow>('SELECT * FROM payments WHERE id = ? AND user_id = ?', paymentId, userId);
  if (!row) throw ApiError.notFound('Платёж не найден');
  return fulfilPayment({
    paymentId,
    chargeId: `demo_${paymentId}`,
    starsAmount: Number(row.stars_amount),
    currency: 'XTR',
    rawUpdate: { demo: true },
  });
}

export function cancelPayment(userId: string, paymentId: string): PaymentDto {
  const row = get<PaymentRow>('SELECT * FROM payments WHERE id = ? AND user_id = ?', paymentId, userId);
  if (!row) throw ApiError.notFound('Платёж не найден');
  if (row.status === 'paid') throw ApiError.conflict('Оплаченный платёж нельзя отменить');
  run(`UPDATE payments SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending'`, paymentId);
  return toPaymentDto(paymentRow(paymentId));
}

export async function refundPayment(paymentId: string): Promise<PaymentDto> {
  const row = get<PaymentRow & { user_id: string; telegram_charge_id: string | null }>(
    'SELECT * FROM payments WHERE id = ?',
    paymentId,
  );
  if (!row) throw ApiError.notFound('Платёж не найден');
  if (row.status !== 'paid') throw ApiError.conflict('Возврат возможен только для оплаченного платежа');
  if (!row.telegram_charge_id) throw ApiError.conflict('У платежа нет telegram_payment_charge_id');

  if (config.botTokenConfigured) {
    const user = get<{ telegram_id: number }>('SELECT telegram_id FROM users WHERE id = ?', row.user_id);
    if (!user) throw ApiError.notFound('Пользователь платежа не найден');
    await refundStarPayment(Number(user.telegram_id), row.telegram_charge_id);
  }

  tx(() => {
    run(
      `UPDATE payments SET status = 'refunded', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'paid'`,
      paymentId,
    );
    const balance = getBalance(row.user_id).gram;
    const amountToRemove = Math.min(balance, Number(row.gram_amount));
    if (amountToRemove > 0) {
      changeBalance({
        userId: row.user_id,
        currency: 'gram',
        delta: -amountToRemove,
        type: 'payment_refund',
        refId: `${paymentId}:refund`,
        note: `Возврат платежа ${paymentId}`,
      });
    }
    // Заблокированные ранее покупки косметики не отзываем автоматически,
    // но фиксируем возврат в журнале.
    run(
      `INSERT INTO admin_audit (id, actor_id, action, target, payload)
       VALUES (?, NULL, 'payment.refund', ?, ?)`,
      `aud_${randomToken(8)}`,
      paymentId,
      JSON.stringify({ chargeId: row.telegram_charge_id, stars: row.stars_amount, deductedGram: amountToRemove }),
    );
  });

  return toPaymentDto(paymentRow(paymentId));
}

export function findPaymentByPayload(payload: string): PaymentRow | undefined {
  return get<PaymentRow>('SELECT * FROM payments WHERE invoice_payload = ?', payload);
}

export interface StarsWebhookUpdate {
  update_id?: number;
  pre_checkout_query?: {
    id: string;
    from: { id: number };
    currency: string;
    total_amount: number;
    invoice_payload: string;
  };
  message?: {
    from?: { id: number };
    successful_payment?: {
      currency: string;
      total_amount: number;
      invoice_payload: string;
      telegram_payment_charge_id: string;
      provider_payment_charge_id?: string;
    };
  };
}

export { SHOP_PACKAGES };
