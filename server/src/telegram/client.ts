import { TelegramClient, Api } from 'teleproto';
import { StringSession } from 'teleproto/sessions';
import { config, telegramConfigured } from '../config.js';

export class TelegramError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function floodWaitSeconds(err: unknown): number | null {
  const anyErr = err as any;
  if (typeof anyErr?.seconds === 'number') return anyErr.seconds;
  const text = `${anyErr?.errorMessage || ''} ${anyErr?.message || ''}`;
  const m = text.match(/FLOOD_WAIT[_ ](\d+)/i);
  return m ? Number(m[1]) : null;
}

function isTemporary(err: unknown): boolean {
  const text = `${(err as any)?.errorMessage || ''} ${(err as any)?.message || ''}`.toUpperCase();
  return /TIMEOUT|INTERNAL|NETWORK|CONNECTION|SERVER_ERROR|temporar|timed out/i.test(text);
}

/**
 * Серверный MTProto-клиент (TeleProto — поддерживаемый форк GramJS,
 * слой Telegram 239). Все вызовы идут только с сервера: api_id/api_hash
 * и сессия никогда не попадают во frontend.
 */
export class TelegramGiftClient {
  private client: TelegramClient | null = null;
  private readyPromise: Promise<TelegramClient> | null = null;

  get configured(): boolean {
    return telegramConfigured;
  }

  get sessionPresent(): boolean {
    return Boolean(config.telegramSession);
  }

  private async ensure(): Promise<TelegramClient> {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = (async () => {
      if (!telegramConfigured) {
        throw new TelegramError(
          'TELEGRAM_NOT_CONFIGURED',
          'Telegram API не настроен: задайте TELEGRAM_API_ID и TELEGRAM_API_HASH в server/.env (получить можно на my.telegram.org). Каталог при этом недоступен для синхронизации — используется ранее сохранённый.',
        );
      }
      if (!this.client) {
        this.client = new TelegramClient(
          new StringSession(config.telegramSession || undefined),
          config.telegramApiId,
          config.telegramApiHash,
          { connectionRetries: 5, requestRetries: 3, autoReconnect: true },
        );
      }
      await this.invokeWithRetry('connect', () => this.client!.connect());
      const authorized = await this.client.checkAuthorization();
      if (!authorized) {
        throw new TelegramError(
          'SESSION_NOT_AUTHORIZED',
          'MTProto-сессия не авторизована. Выполните интерактивный вход: npm --prefix server run telegram:login — и укажите полученную строку сессии в TELEGRAM_SESSION.',
        );
      }
      return this.client;
    })();
    try {
      return await this.readyPromise;
    } catch (err) {
      this.readyPromise = null;
      throw err;
    }
  }

  /** Выполнение MTProto-вызова с обработкой FLOOD_WAIT и временных ошибок. */
  async invokeWithRetry<T>(label: string, fn: () => Promise<T>, maxRetries = 5): Promise<T> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (err) {
        lastErr = err;
        const flood = floodWaitSeconds(err);
        if (flood != null && attempt < maxRetries) {
          const waitMs = Math.min(flood + 1, 600) * 1000;
          console.warn(`[telegram] ${label}: FLOOD_WAIT ${flood}s — ждём и повторяем`);
          await sleep(waitMs);
          continue;
        }
        if (isTemporary(err) && attempt < maxRetries) {
          const waitMs = Math.min(2000 * 2 ** attempt, 30000);
          console.warn(`[telegram] ${label}: временная ошибка, повтор через ${waitMs}ms`);
          await sleep(waitMs);
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  }

  /** payments.getStarGifts — каталог базовых подарков. null = NotModified (hash актуален). */
  async getStarGifts(hash = 0): Promise<{ hash: number; gifts: any[] } | null> {
    const client = await this.ensure();
    const res: any = await this.invokeWithRetry('payments.getStarGifts', () =>
      client.invoke(new Api.payments.GetStarGifts({ hash })),
    );
    if (!res || String(res.className || '').includes('NotModified')) return null;
    return { hash: res.hash ?? hash, gifts: Array.isArray(res.gifts) ? res.gifts : [] };
  }

  /** payments.getStarGiftUpgradeAttributes — модели/фоны/узоры коллекционных подарков. */
  async getStarGiftUpgradeAttributes(giftId: any): Promise<any[]> {
    const client = await this.ensure();
    const res: any = await this.invokeWithRetry('payments.getStarGiftUpgradeAttributes', () =>
      client.invoke(new Api.payments.GetStarGiftUpgradeAttributes({ giftId })),
    );
    return Array.isArray(res?.attributes) ? res.attributes : [];
  }

  /** payments.getUniqueStarGift — конкретный коллекционный подарок по slug из t.me/nft/<slug>. */
  async getUniqueStarGift(slug: string): Promise<any> {
    const client = await this.ensure();
    const res: any = await this.invokeWithRetry('payments.getUniqueStarGift', () =>
      client.invoke(new Api.payments.GetUniqueStarGift({ slug })),
    );
    return res?.gift ?? res;
  }

  /** Скачивание документа модели (starGiftAttributeModel.document). */
  async downloadDocument(document: any): Promise<Buffer> {
    const client = await this.ensure();
    const res: any = await this.invokeWithRetry('downloadMedia(document)', () =>
      client.downloadMedia(document, {}),
    );
    if (Buffer.isBuffer(res)) return res;
    if (typeof res === 'string') {
      const fs = await import('node:fs');
      return fs.readFileSync(res);
    }
    if (res instanceof Uint8Array) return Buffer.from(res);
    throw new TelegramError('DOWNLOAD_FAILED', 'Telegram вернул пустой документ модели');
  }

  async disconnect(): Promise<void> {
    try {
      await this.client?.disconnect();
    } catch {
      /* noop */
    }
    this.client = null;
    this.readyPromise = null;
  }
}
