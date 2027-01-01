import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// server/.env (при запуске из папки server) + ../.env как fallback
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });

const here = path.dirname(fileURLToPath(import.meta.url));
/** папка server/ (работает и из src через tsx, и из dist после сборки) */
export const serverRoot = path.resolve(here, '..');
/** корень репозитория (там лежат assets/) */
export const repoRoot = path.resolve(serverRoot, '..');

function readSessionFile(): string {
  const file = process.env.TELEGRAM_SESSION_FILE;
  if (!file) return '';
  try {
    const p = path.isAbsolute(file) ? file : path.resolve(serverRoot, file);
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').trim() : '';
  } catch {
    return '';
  }
}

export const config = {
  port: Number(process.env.PORT || 8787),
  host: process.env.HOST || '0.0.0.0',
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',

  /** Токен доступа к админ-панели (заголовок x-admin-token). Пусто = админка выключена. */
  adminToken: process.env.ADMIN_TOKEN || '',

  telegramApiId: process.env.TELEGRAM_API_ID ? Number(process.env.TELEGRAM_API_ID) : 0,
  telegramApiHash: process.env.TELEGRAM_API_HASH || '',
  telegramSession: process.env.TELEGRAM_SESSION || readSessionFile(),
  /** Токен бота — только для проверки initData на сервере, никогда не уходит во frontend */
  botToken: process.env.TELEGRAM_BOT_TOKEN || '',

  /** postgres://... — используется PostgreSQL; пусто — встроенный SQLite */
  databaseUrl: process.env.DATABASE_URL || '',
  sqlitePath:
    process.env.SQLITE_PATH || path.resolve(repoRoot, 'assets', 'gramloot.sqlite'),

  /** Корень ассетов: assets/gifts/<collection>/<slug>/{model.webp,animation.webm,metadata.json} */
  assetsDir: process.env.ASSETS_DIR
    ? path.resolve(serverRoot, process.env.ASSETS_DIR)
    : path.resolve(repoRoot, 'assets'),

  autoSyncOnStart: process.env.AUTO_SYNC_ON_START === 'true',

  /** Fragment Importer: лимиты и таймауты публичного импорта (без MTProto). */
  fragmentTimeoutMs: Math.min(30_000, Math.max(1_000, Number(process.env.FRAGMENT_TIMEOUT_MS || 8_000))),
  fragmentMaxPageBytes: Math.min(10_000_000, Math.max(100_000, Number(process.env.FRAGMENT_MAX_PAGE_BYTES || 2_000_000))),
  fragmentMaxFileBytes: Math.min(50_000_000, Math.max(100_000, Number(process.env.FRAGMENT_MAX_FILE_BYTES || 12_000_000))),
  /** Авто-синхронизация с Fragment: off | startup. Работает без Telegram API. */
  fragmentAutoSync: (process.env.FRAGMENT_AUTO_SYNC || 'off').toLowerCase(),
  /** При авто-синхронизации добавлять прозрачные модели сразу (фон — только вручную). */
  fragmentAutoSyncConfirm: process.env.FRAGMENT_AUTO_SYNC_CONFIRM === 'true',
  /** Периодический повтор авто-синхронизации, часов (0 = выключено). */
  fragmentAutoSyncIntervalHours: Math.min(720, Math.max(0, Number(process.env.FRAGMENT_AUTO_SYNC_INTERVAL_HOURS || 0))),
};

export const telegramConfigured = Boolean(config.telegramApiId && config.telegramApiHash);
