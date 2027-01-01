import crypto from 'node:crypto';

export interface InitDataUser {
  id: number;
  username?: string;
  first_name?: string;
}

/**
 * Проверка Telegram Mini App initData по официальной схеме:
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 *
 * secret = HMAC-SHA256(key="WebAppData", data=bot_token)
 * expected = HMAC-SHA256(key=secret, data=data_check_string)
 */
export function verifyInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = 24 * 3600,
): { ok: boolean; user?: InitDataUser; reason?: string } {
  if (!botToken) return { ok: false, reason: 'bot token not configured on server' };
  if (!initData) return { ok: false, reason: 'empty initData' };
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return { ok: false, reason: 'missing hash' };
    params.delete('hash');
    const entries = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');

    const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const expected = crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex');

    const a = Buffer.from(expected);
    const b = Buffer.from(hash);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, reason: 'signature mismatch' };
    }

    const authDate = Number(params.get('auth_date') || 0);
    if (authDate && Date.now() / 1000 - authDate > maxAgeSeconds) {
      return { ok: false, reason: 'initData expired' };
    }

    const userRaw = params.get('user');
    let user: InitDataUser | undefined;
    if (userRaw) {
      try {
        user = JSON.parse(userRaw) as InitDataUser;
      } catch {
        user = undefined;
      }
    }
    return { ok: true, user };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'parse error' };
  }
}
