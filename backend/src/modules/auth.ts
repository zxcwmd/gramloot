import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { get, run, tx } from '../db/database.js';
import { ApiError } from '../lib/errors.js';
import { hmacSha256, randomToken, safeEqualHex, sha256 } from '../lib/crypto.js';
import type { UserRow } from './mappers.js';
import { toUserDto } from './mappers.js';

export interface TelegramUserPayload {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
  is_premium?: boolean;
}

export interface InitDataValidation {
  ok: boolean;
  user?: TelegramUserPayload;
  authDate?: number;
  reason?: string;
  startParam?: string;
}

/**
 * Валидация Telegram WebApp initData.
 * Алгоритм: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 * secret = HMAC_SHA256("WebAppData", bot_token); hash = HMAC_SHA256(secret, data_check_string)
 */
export function validateInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = config.authMaxAgeSeconds,
  nowSeconds = Math.floor(Date.now() / 1000),
): InitDataValidation {
  if (!initData) return { ok: false, reason: 'initData отсутствует' };
  if (!botToken) return { ok: false, reason: 'BOT_TOKEN не настроен на сервере' };

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(initData);
  } catch {
    return { ok: false, reason: 'initData не разобран' };
  }

  const hash = params.get('hash');
  if (!hash) return { ok: false, reason: 'Подпись отсутствует' };

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = hmacSha256('WebAppData', botToken);
  const computed = hmacSha256(secretKey, dataCheckString).toString('hex');
  if (!safeEqualHex(computed, hash)) return { ok: false, reason: 'Неверная подпись initData' };

  const authDate = Number(params.get('auth_date') ?? 0);
  if (!Number.isFinite(authDate) || authDate <= 0) return { ok: false, reason: 'auth_date отсутствует' };
  if (Math.abs(nowSeconds - authDate) > maxAgeSeconds) return { ok: false, reason: 'initData устарел' };

  const rawUser = params.get('user');
  if (!rawUser) return { ok: false, reason: 'Данные пользователя отсутствуют' };

  let user: TelegramUserPayload;
  try {
    user = JSON.parse(rawUser) as TelegramUserPayload;
  } catch {
    return { ok: false, reason: 'Данные пользователя повреждены' };
  }
  if (!user || typeof user.id !== 'number') return { ok: false, reason: 'Некорректный Telegram ID' };

  return {
    ok: true,
    user,
    authDate,
    startParam: params.get('start_param') ?? undefined,
  };
}

export function resolveRole(telegramId: number, current?: string | null): 'user' | 'admin' | 'owner' {
  if (config.ownerIds.includes(telegramId)) return 'owner';
  if (current === 'owner') return 'owner';
  if (config.adminIds.includes(telegramId) || current === 'admin') return 'admin';
  return 'user';
}

export interface AuthenticatedUser {
  id: string;
  telegramId: number;
  role: 'user' | 'admin' | 'owner';
  isAdmin: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      sessionToken?: string;
    }
  }
}

function createSession(userId: string, origin: string): { token: string; expiresAt: string } {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + config.sessionTtlDays * 86_400_000).toISOString();
  run(
    'INSERT INTO sessions (token, user_id, origin, expires_at) VALUES (?, ?, ?, ?)',
    token,
    userId,
    origin,
    expiresAt,
  );
  return { token, expiresAt };
}

export interface UpsertProfile {
  telegramId: number;
  firstName: string;
  lastName?: string | null;
  username?: string | null;
  photoUrl?: string | null;
  languageCode?: string | null;
  isPremium?: boolean;
  role?: 'user' | 'admin' | 'owner';
}

export function upsertTelegramUser(profile: UpsertProfile): UserRow {
  return tx(() => {
    const existing = get<UserRow>('SELECT * FROM users WHERE telegram_id = ?', profile.telegramId);
    const role = resolveRole(profile.telegramId, existing?.role ?? profile.role ?? null);

    if (!existing) {
      const id = `usr_${sha256(`tg:${profile.telegramId}`).slice(0, 16)}`;
      run(
        `INSERT INTO users (id, telegram_id, username, first_name, last_name, photo_url, language_code, is_premium, role, coins, gram)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 5000, 0)`,
        id,
        profile.telegramId,
        profile.username ?? null,
        profile.firstName || 'Игрок',
        profile.lastName ?? null,
        profile.photoUrl ?? null,
        profile.languageCode ?? null,
        profile.isPremium ? 1 : 0,
        role,
      );
      run(
        `INSERT INTO ledger (id, user_id, currency, delta, balance_after, type, note)
         VALUES (?, ?, 'coins', 5000, 5000, 'welcome_bonus', 'Приветственный бонус новому игроку')`,
        `led_${randomToken(8)}`,
        id,
      );
      return get<UserRow>('SELECT * FROM users WHERE id = ?', id)!;
    }

    run(
      `UPDATE users SET
         username = ?, first_name = ?, last_name = ?, photo_url = ?, language_code = ?,
         is_premium = ?, role = ?, last_seen_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      profile.username ?? existing.username,
      profile.firstName || existing.first_name,
      profile.lastName ?? existing.last_name,
      profile.photoUrl ?? existing.photo_url,
      profile.languageCode ?? existing.language_code,
      profile.isPremium ? 1 : existing.is_premium,
      role,
      existing.id,
    );

    return get<UserRow>('SELECT * FROM users WHERE id = ?', existing.id)!;
  });
}

export function loginWithTelegram(initData: string): { token: string; expiresAt: string; user: ReturnType<typeof toUserDto> } {
  const validation = validateInitData(initData, config.botToken);
  if (!validation.ok || !validation.user) {
    throw ApiError.unauthorized(`Telegram авторизация не пройдена: ${validation.reason ?? 'неизвестная ошибка'}`);
  }
  const profile = validation.user;
  const user = upsertTelegramUser({
    telegramId: profile.id,
    firstName: profile.first_name ?? 'Игрок',
    lastName: profile.last_name ?? null,
    username: profile.username ?? null,
    photoUrl: profile.photo_url ?? null,
    languageCode: profile.language_code ?? null,
    isPremium: Boolean(profile.is_premium),
  });
  if (user.is_banned) throw ApiError.forbidden('Аккаунт заблокирован администратором');
  const session = createSession(user.id, 'telegram');
  return { ...session, user: toUserDto(user) };
}

/** Dev-only login used by the local demo launcher (ALLOW_DEV_AUTH=true). */
export function loginAsDevUser(kind: 'player' | 'admin'): { token: string; expiresAt: string; user: ReturnType<typeof toUserDto> } {
  if (!config.allowDevAuth) {
    throw ApiError.forbidden('Dev-авторизация отключена (ALLOW_DEV_AUTH=false)');
  }

  const telegramId = kind === 'admin' ? config.ownerIds[0] ?? config.devAdminTelegramId : 900_000_002;
  const user = upsertTelegramUser({
    telegramId,
    firstName: kind === 'admin' ? 'GramLOOT Owner' : 'Алексей',
    lastName: kind === 'admin' ? 'Admin' : 'Коллекционер',
    username: kind === 'admin' ? 'gramloot_owner' : 'loot_hunter',
    role: kind === 'admin' ? 'owner' : 'user',
  });
  const session = createSession(user.id, 'dev');
  return { ...session, user: toUserDto(user) };
}

export function getSession(token: string): { user: UserRow; expiresAt: string } | null {
  const row = get<{ user_id: string; expires_at: string }>(
    'SELECT user_id, expires_at FROM sessions WHERE token = ?',
    token,
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    run('DELETE FROM sessions WHERE token = ?', token);
    return null;
  }
  const user = get<UserRow>('SELECT * FROM users WHERE id = ?', row.user_id);
  if (!user) return null;
  return { user, expiresAt: row.expires_at };
}

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();
  const queryToken = typeof req.query.token === 'string' ? req.query.token : null;
  if (queryToken) return queryToken;
  const headerToken = req.headers['x-session-token'];
  if (typeof headerToken === 'string' && headerToken) return headerToken;
  return null;
}

export function attachUser(req: Request): UserRow | null {
  const token = extractToken(req);
  if (!token) return null;
  const session = getSession(token);
  if (!session) return null;
  const role = resolveRole(session.user.telegram_id, session.user.role);
  req.user = {
    id: session.user.id,
    telegramId: session.user.telegram_id,
    role,
    isAdmin: role === 'admin' || role === 'owner',
  };
  req.sessionToken = token;
  return session.user;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const user = attachUser(req);
    if (!user) throw ApiError.unauthorized();
    if (user.is_banned) throw ApiError.forbidden('Аккаунт заблокирован');
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  try {
    const user = attachUser(req);
    if (!user) throw ApiError.unauthorized();
    if (!req.user?.isAdmin) throw ApiError.forbidden('Административные права проверяются на сервере');
    next();
  } catch (error) {
    next(error);
  }
}

export function logout(token: string): void {
  run('DELETE FROM sessions WHERE token = ?', token);
}
