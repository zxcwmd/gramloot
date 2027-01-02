import { all, get, run, tx } from '../db/database.js';
import { ApiError } from '../lib/errors.js';
import { randomToken } from '../lib/crypto.js';

export type Currency = 'coins' | 'gram';

export interface BalanceChange {
  userId: string;
  currency: Currency;
  delta: number;
  type: string;
  refId?: string | null;
  note?: string | null;
  /** Admin corrections may be negative; regular game spends are always clamped at 0. */
  allowNegative?: boolean;
}

export interface LedgerRowDto {
  id: string;
  currency: Currency;
  delta: number;
  balance_after: number;
  type: string;
  note: string | null;
  created_at: string;
}

export function getBalance(userId: string): { coins: number; gram: number } {
  const row = get<{ coins: number; gram: number }>('SELECT coins, gram FROM users WHERE id = ?', userId);
  if (!row) throw ApiError.notFound('Пользователь не найден');
  return { coins: Number(row.coins), gram: Number(row.gram) };
}

/**
 * Единственная точка изменения баланса. Вызывается внутри транзакции игры,
 * поэтому списание ставки и запись результата атомарны.
 */
export function changeBalance({
  userId,
  currency,
  delta,
  type,
  refId = null,
  note = null,
  allowNegative = false,
}: BalanceChange): number {
  const column = currency === 'coins' ? 'coins' : 'gram';
  const amount = Math.trunc(delta);
  if (!Number.isFinite(amount)) throw ApiError.badRequest('Некорректная сумма');

  return tx(() => {
    const row = get<{ coins: number; gram: number }>(`SELECT coins, gram FROM users WHERE id = ?`, userId);
    if (!row) throw ApiError.notFound('Пользователь не найден');
    const current = Number(row[column]);
    const next = current + amount;

    if (next < 0 && !allowNegative) {
      throw ApiError.insufficientFunds(
        currency === 'coins' ? 'Недостаточно Gram-монет для этой операции' : 'Недостаточно премиального Gram',
      );
    }

    const stored = Math.max(0, next);
    run(`UPDATE users SET ${column} = ? WHERE id = ?`, stored, userId);
    run(
      `INSERT INTO ledger (id, user_id, currency, delta, balance_after, type, ref_id, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      `led_${randomToken(8)}`,
      userId,
      currency,
      amount,
      stored,
      type,
      refId,
      note,
    );

    return stored;
  });
}

export function ledgerExists(userId: string, type: string, refId: string): boolean {
  return Boolean(
    get('SELECT id FROM ledger WHERE user_id = ? AND type = ? AND ref_id = ? LIMIT 1', userId, type, refId),
  );
}

export function getLedger(userId: string, limit = 50, currency?: Currency): LedgerRowDto[] {
  const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 200);
  if (currency) {
    return all<LedgerRowDto>(
      `SELECT id, currency, delta, balance_after, type, note, created_at FROM ledger
       WHERE user_id = ? AND currency = ? ORDER BY created_at DESC, rowid DESC LIMIT ?`,
      userId,
      currency,
      safeLimit,
    );
  }
  return all<LedgerRowDto>(
    `SELECT id, currency, delta, balance_after, type, note, created_at FROM ledger
     WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?`,
    userId,
    safeLimit,
  );
}
