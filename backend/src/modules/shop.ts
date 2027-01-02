import { all, get, run, tx } from '../db/database.js';
import { config } from '../config.js';
import { ApiError } from '../lib/errors.js';
import type { CosmeticDto, ShopPackage } from '../types.js';
import { changeBalance, getBalance } from './economy.js';
import { toCosmeticDto, toPaymentDto, type CosmeticRow, type PaymentRow, type UserRow } from './mappers.js';
import { listPayments } from './payments.js';
import { SHOP_PACKAGES } from './shop/catalog.js';

export interface ShopOverview {
  packages: ShopPackage[];
  cosmetics: CosmeticDto[];
  payments: ReturnType<typeof listPayments>;
  gram: number;
  mode: 'stars' | 'demo';
  paymentsModeLabel: string;
  rule: string;
}

export const SHOP_RULE =
  'Gram — внутренняя премиальная валюта GramLOOT. Покупки в Telegram Stars доступны только для заранее известных цифровых товаров (косметика, рамки, значки). Купленный Gram нельзя использовать в слотах, кейсах, апгрейдах, ракетке, обменять на деньги или вывести.';

export function getShop(userId: string): ShopOverview {
  const ownedRows = all<{ cosmetic_id: string }>('SELECT cosmetic_id FROM user_cosmetics WHERE user_id = ?', userId);
  const owned = new Set(ownedRows.map((row) => row.cosmetic_id));
  const cosmetics = all<CosmeticRow>(
    'SELECT * FROM cosmetics WHERE is_active = 1 ORDER BY kind ASC, price_gram ASC',
  ).map((row) => toCosmeticDto(row, owned.has(row.id)));

  return {
    packages: SHOP_PACKAGES.filter((pkg) => pkg.isActive),
    cosmetics,
    payments: listPayments(userId, 25),
    gram: getBalance(userId).gram,
    mode: config.paymentsMode,
    paymentsModeLabel:
      config.paymentsMode === 'stars' ? 'Telegram Stars (XTR)' : 'Демо-платежи (без реальных списаний)',
    rule: SHOP_RULE,
  };
}

export function buyCosmetic(userId: string, cosmeticId: string): { cosmetic: CosmeticDto; balance: number } {
  return tx(() => {
    const row = get<CosmeticRow>('SELECT * FROM cosmetics WHERE id = ? AND is_active = 1', cosmeticId);
    if (!row) throw ApiError.notFound('Товар не найден');
    const owned = get('SELECT 1 AS ok FROM user_cosmetics WHERE user_id = ? AND cosmetic_id = ?', userId, cosmeticId);
    if (owned) throw ApiError.conflict('Этот товар уже приобретён');

    const balance = changeBalance({
      userId,
      currency: 'gram',
      delta: -Number(row.price_gram),
      type: 'cosmetic_purchase',
      refId: cosmeticId,
      note: `Покупка косметики «${row.name}»`,
    });

    run('INSERT INTO user_cosmetics (user_id, cosmetic_id) VALUES (?, ?)', userId, cosmeticId);
    return { cosmetic: toCosmeticDto(row, true), balance };
  });
}

export function equipCosmetic(userId: string, kind: 'frame' | 'badge', cosmeticId: string | null): {
  equippedFrame: string | null;
  equippedBadge: string | null;
} {
  return tx(() => {
    const user = get<UserRow>('SELECT * FROM users WHERE id = ?', userId);
    if (!user) throw ApiError.notFound('Пользователь не найден');

    if (cosmeticId) {
      const owned = get<{ id: string; kind: string }>(
        `SELECT c.id, c.kind FROM user_cosmetics uc JOIN cosmetics c ON c.id = uc.cosmetic_id
         WHERE uc.user_id = ? AND uc.cosmetic_id = ?`,
        userId,
        cosmeticId,
      );
      if (!owned) throw ApiError.forbidden('Сначала приобретите этот товар');
      if (owned.kind !== kind) throw ApiError.badRequest('Некорректный тип косметики');
    }

    if (kind === 'frame') {
      run('UPDATE users SET equipped_frame = ? WHERE id = ?', cosmeticId, userId);
    } else {
      run('UPDATE users SET equipped_badge = ? WHERE id = ?', cosmeticId, userId);
    }

    const fresh = get<UserRow>('SELECT * FROM users WHERE id = ?', userId)!;
    return { equippedFrame: fresh.equipped_frame, equippedBadge: fresh.equipped_badge };
  });
}

export function getPackages(): ShopPackage[] {
  return SHOP_PACKAGES.filter((pkg) => pkg.isActive);
}

export function findPayment(paymentId: string): PaymentRow | undefined {
  return get<PaymentRow>('SELECT * FROM payments WHERE id = ?', paymentId);
}

export function pendingPaymentsCount(userId: string): number {
  const row = get<{ count: number }>(
    `SELECT COUNT(*) AS count FROM payments WHERE user_id = ? AND status = 'pending'`,
    userId,
  );
  return Number(row?.count ?? 0);
}

export function toPayment(row: PaymentRow) {
  return toPaymentDto(row);
}
