import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
/** Works both from `backend/src` (tsx) and `backend/dist` (compiled). */
export const ROOT_DIR = path.resolve(here, '..', '..');

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function int(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function list(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProduction = nodeEnv === 'production';

const botToken = process.env.BOT_TOKEN?.trim() ?? '';
const paymentsModeRaw = (process.env.PAYMENTS_MODE ?? 'auto').toLowerCase();
const paymentsMode: 'stars' | 'demo' = paymentsModeRaw === 'demo'
  ? 'demo'
  : paymentsModeRaw === 'stars'
    ? 'stars'
    : botToken
      ? 'stars'
      : 'demo';

export const config = {
  nodeEnv,
  isProduction,
  port: int(process.env.PORT, 3001),
  rootDir: ROOT_DIR,
  dataDir: path.resolve(ROOT_DIR, process.env.DATA_DIR ?? 'backend/storage'),
  dbPath: path.resolve(ROOT_DIR, process.env.DB_PATH ?? 'backend/storage/gramloot.db'),
  uploadsDir: path.resolve(ROOT_DIR, process.env.UPLOADS_DIR ?? 'backend/storage/images'),
  frontendDist: path.resolve(ROOT_DIR, process.env.FRONTEND_DIST ?? 'dist'),

  botToken,
  botTokenConfigured: botToken.length > 0,
  webhookSecret: process.env.WEBHOOK_SECRET?.trim() ?? '',
  publicUrl: (process.env.PUBLIC_URL ?? '').replace(/\/$/, ''),

  /** Telegram numeric IDs with unconditional admin access (owner). */
  ownerIds: list(process.env.TELEGRAM_OWNER_ID).map(Number).filter(Number.isFinite),
  adminIds: list(process.env.ADMIN_TELEGRAM_IDS).map(Number).filter(Number.isFinite),

  allowDevAuth: bool(process.env.ALLOW_DEV_AUTH, !isProduction),
  devAdminTelegramId: int(process.env.DEV_ADMIN_TELEGRAM_ID, 900000001),
  authMaxAgeSeconds: int(process.env.AUTH_MAX_AGE_SECONDS, 86_400),
  sessionTtlDays: int(process.env.SESSION_TTL_DAYS, 30),

  paymentsMode,
  gramPerStar: int(process.env.GRAM_PER_STAR, 100),
  minStars: int(process.env.MIN_STARS, 1),

  fragmentFeedUrl: process.env.FRAGMENT_FEED_URL?.trim() ?? '',
  fragmentFeedToken: process.env.FRAGMENT_FEED_TOKEN?.trim() ?? '',
  fragmentAllowedHosts: list(process.env.FRAGMENT_ALLOWED_HOSTS).length
    ? list(process.env.FRAGMENT_ALLOWED_HOSTS)
    : ['fragment.com', 'www.fragment.com'],
  importAllowedHosts: list(process.env.IMPORT_ALLOWED_HOSTS),
  maxImportImageBytes: int(process.env.MAX_IMPORT_IMAGE_BYTES, 2 * 1024 * 1024),
  maxImportItems: int(process.env.MAX_IMPORT_ITEMS, 200),

  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  logLevel: process.env.LOG_LEVEL ?? 'info',
} as const;

export function ensureRuntimeDirs(): void {
  for (const dir of [config.dataDir, config.uploadsDir, path.dirname(config.dbPath)]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export const paymentsModeLabel = config.paymentsMode === 'stars'
  ? 'Telegram Stars (XTR)'
  : 'demo (тестовый режим, без реальных платежей)';
