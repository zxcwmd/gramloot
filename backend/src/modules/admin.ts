import { all, get, tx, run } from '../db/database.js';
import { ApiError } from '../lib/errors.js';
import { toUserDto, type UserRow } from './mappers.js';
import { changeBalance, getLedger, type Currency } from './economy.js';
import { listInventory, inventoryStats } from './inventory.js';
import { logAudit } from './audit.js';
import { toPaymentDto, type PaymentRow } from './mappers.js';

export interface AdminOverview {
  users: number;
  items: number;
  cases: number;
  coinsInCirculation: number;
  gramInCirculation: number;
  gramSold: number;
  starsRevenue: number;
  rounds24h: number;
  drops24h: number;
  pendingPayments: number;
}

export function adminOverview(): AdminOverview {
  const count = (sql: string, ...params: unknown[]) => Number(get<{ value: number }>(sql, ...params)?.value ?? 0);
  return {
    users: count('SELECT COUNT(*) AS value FROM users'),
    items: count("SELECT COUNT(*) AS value FROM items WHERE status = 'active'"),
    cases: count('SELECT COUNT(*) AS value FROM cases'),
    coinsInCirculation: count('SELECT COALESCE(SUM(coins),0) AS value FROM users'),
    gramInCirculation: count('SELECT COALESCE(SUM(gram),0) AS value FROM users'),
    gramSold: count("SELECT COALESCE(SUM(gram_amount),0) AS value FROM payments WHERE status = 'paid'"),
    starsRevenue: count("SELECT COALESCE(SUM(stars_amount),0) AS value FROM payments WHERE status = 'paid'"),
    rounds24h: count("SELECT COUNT(*) AS value FROM rounds WHERE created_at >= datetime('now','-1 day')"),
    drops24h: count(
      "SELECT COUNT(*) AS value FROM user_items WHERE acquired_at >= datetime('now','-1 day')",
    ),
    pendingPayments: count("SELECT COUNT(*) AS value FROM payments WHERE status = 'pending'"),
  };
}

export interface AdminUserRow {
  id: string;
  telegramId: number;
  name: string;
  username: string | null;
  role: string;
  coins: number;
  gram: number;
  isBanned: boolean;
  itemCount: number;
  createdAt: string;
  lastSeenAt: string;
}

export function listUsers(params: { search?: string; limit?: number; offset?: number } = {}): AdminUserRow[] {
  const args: unknown[] = [];
  let where = '';
  if (params.search) {
    where = 'WHERE LOWER(u.first_name) LIKE ? OR LOWER(COALESCE(u.username, \'\')) LIKE ? OR CAST(u.telegram_id AS TEXT) LIKE ?';
    const query = `%${params.search.trim().toLowerCase()}%`;
    args.push(query, query, query);
  }
  const limit = Math.min(Math.max(1, params.limit ?? 100), 300);
  const offset = Math.max(0, params.offset ?? 0);

  return all<{
    id: string;
    telegram_id: number;
    first_name: string;
    username: string | null;
    role: string;
    coins: number;
    gram: number;
    is_banned: number;
    created_at: string;
    last_seen_at: string;
    item_count: number;
  }>(
    `SELECT u.id, u.telegram_id, u.first_name, u.username, u.role, u.coins, u.gram, u.is_banned,
            u.created_at, u.last_seen_at,
            (SELECT COUNT(*) FROM user_items ui WHERE ui.user_id = u.id AND ui.used_at IS NULL) AS item_count
     FROM users u ${where}
     ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
    ...args,
    limit,
    offset,
  ).map((row) => ({
    id: row.id,
    telegramId: row.telegram_id,
    name: row.first_name,
    username: row.username,
    role: row.role,
    coins: row.coins,
    gram: row.gram,
    isBanned: Boolean(row.is_banned),
    itemCount: Number(row.item_count),
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
  }));
}

export function adminUserDetail(userId: string) {
  const user = get<UserRow>('SELECT * FROM users WHERE id = ?', userId);
  if (!user) throw ApiError.notFound('Пользователь не найден');

  const rounds = all<{ id: string; game: string; bet: number; payout: number; created_at: string; result: string }>(
    'SELECT id, game, bet, payout, created_at, result FROM rounds WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 25',
    userId,
  ).map((row) => ({
    id: row.id,
    game: row.game,
    bet: row.bet,
    payout: row.payout,
    createdAt: row.created_at,
    result: safeJson(row.result),
  }));

  const payments = all<PaymentRow>(
    'SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
    userId,
  ).map(toPaymentDto);

  return {
    user: toUserDto(user),
    inventory: listInventory(userId, { limit: 100 }),
    stats: inventoryStats(userId),
    ledger: getLedger(userId, 40),
    rounds,
    payments,
  };
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export function adjustUserBalance(params: {
  actorId: string;
  actorName: string;
  userId: string;
  currency: Currency;
  delta: number;
  reason: string;
}): { balance: number } {
  const { actorId, userId, currency, delta, reason } = params;
  if (!reason || reason.trim().length < 3) {
    throw ApiError.badRequest('Укажите причину корректировки (минимум 3 символа)');
  }
  if (!Number.isFinite(delta) || delta === 0) throw ApiError.badRequest('Сумма корректировки должна быть не равна нулю');

  return tx(() => {
    const user = get<{ id: string }>('SELECT id FROM users WHERE id = ?', userId);
    if (!user) throw ApiError.notFound('Пользователь не найден');

    const balance = changeBalance({
      userId,
      currency,
      delta: Math.trunc(delta),
      type: 'admin_adjustment',
      refId: `adj_${Date.now()}_${Math.abs(Math.trunc(delta))}`,
      note: `${params.actorName}: ${reason.trim()}`,
    });

    logAudit(actorId, 'user.balance_adjust', userId, { currency, delta: Math.trunc(delta), reason: reason.trim(), balance });
    return { balance };
  });
}

export function setUserRole(actor: { id: string; role: string }, userId: string, role: 'user' | 'admin') {
  if (actor.role !== 'owner') throw ApiError.forbidden('Назначать администраторов может только владелец');
  const user = get<UserRow>('SELECT * FROM users WHERE id = ?', userId);
  if (!user) throw ApiError.notFound('Пользователь не найден');
  if (user.role === 'owner') throw ApiError.forbidden('Нельзя изменить роль владельца');

  run('UPDATE users SET role = ? WHERE id = ?', role, userId);
  logAudit(actor.id, 'user.role', userId, { role });
  return toUserDto(get<UserRow>('SELECT * FROM users WHERE id = ?', userId)!);
}

export function setUserBanned(actorId: string, userId: string, banned: boolean) {
  const user = get<UserRow>('SELECT * FROM users WHERE id = ?', userId);
  if (!user) throw ApiError.notFound('Пользователь не найден');
  if (user.role === 'owner') throw ApiError.forbidden('Нельзя заблокировать владельца');
  run('UPDATE users SET is_banned = ? WHERE id = ?', banned ? 1 : 0, userId);
  logAudit(actorId, 'user.ban', userId, { banned });
  return toUserDto(get<UserRow>('SELECT * FROM users WHERE id = ?', userId)!);
}
