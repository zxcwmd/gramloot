import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { NftGiftRecord, NftRarity } from '../types.js';
import type { GiftStore } from '../db/repository.js';
import { slugify } from '../telegram/mapping.js';
import { detectFormat, type DetectedFormat } from './assetLoader.js';

/**
 * Безопасный импорт коллекционных подарков с Fragment — ОТДЕЛЬНЫЙ модуль,
 * никак не связан с MTProto: Telegram API ID/Hash и пользовательские сессии
 * не используются и не требуются.
 *
 * Принцип: ссылка администратора -> строгая валидация домена/kind -> публичная
 * страница Fragment -> кандидатные изображения только с доверенных доменов
 * Fragment -> проверка фактического формата/размера/прозрачности (sharp) ->
 * ВРЕМЕННЫЙ предпросмотр (staging) -> подтверждение администратора -> каталог.
 * Ничего не попадает в игровой каталог без подтверждения; фоновые картинки
 * не выдаются за прозрачные модели, фон не вырезается «по цвету».
 */

const PAGE_HOSTS = new Set(['fragment.com', 'www.fragment.com']);
const IMAGE_HOSTS = new Set(['fragment.com', 'www.fragment.com', 'nft.fragment.com']);
const TELEGRAM_HOSTS = new Set(['t.me', 'www.t.me']);

export type FragmentSourceType = 'fragment' | 'telegram' | 'manual';
export type TransparencyStatus = 'transparent' | 'background' | 'unknown';
export type DraftStatus = 'pending' | 'confirmed' | 'rejected';

export class FragmentImportError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export interface ParsedGiftLink {
  slug: string;
  collectionPart: string;
  edition: number;
  collectionName: string;
  sourceType: Exclude<FragmentSourceType, 'manual'>;
  sourceUrl: string;
  fetchUrl: string;
}

export interface ImageAnalysis {
  format: DetectedFormat;
  mimeType: string;
  width: number | null;
  height: number | null;
  animated: boolean;
  hasAlpha: boolean | null;
  transparentRatio: number | null;
  cornerTransparentRatio: number | null;
  transparency: TransparencyStatus;
  assetKind: 'model' | 'animation' | 'background-image';
  fileSize: number;
  sha256: string;
}

export interface FragmentDraft {
  id: string;
  status: DraftStatus;
  sourceType: FragmentSourceType;
  /** нормализованная исходная ссылка (t.me/nft/… или fragment.com/gift/…) */
  sourceUrl: string;
  slug: string;
  /** сырая часть коллекции из slug, напр. PlushPepe */
  collection: string;
  /** отображаемое имя ТОЛЬКО коллекции, напр. Plush Pepe */
  collectionName: string;
  /** номер экземпляра — только метаданные, под картинкой не показывается */
  edition: number;
  modelName: string | null;
  backdropName: string | null;
  pattern: string | null;
  rarity: NftRarity | null;
  rarityPermille: number | null;
  /** сохранённый в staging файл и его публичный предпросмотр */
  fileName: string;
  previewUrl: string;
  analysis: ImageAnalysis;
  warning: string | null;
  createdAt: number;
  updatedAt: number;
  confirmedSlug: string | null;
}

const KIND_TO_MIME: Record<string, string> = {
  webp: 'image/webp',
  png: 'image/png',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webm: 'video/webm',
  mp4: 'video/mp4',
};

const KNOWN_COLLECTIONS: Record<string, string> = {
  plushpepe: 'Plush Pepe',
  durovcap: 'Durov’s Cap',
  durovcap2: 'Durov’s Cap',
  preciouspeach: 'Precious Peach',
  heartlocket: 'Heart Locket',
  astralshard: 'Astral Shard',
  moonpendant: 'Moon Pendant',
  nekohelmet: 'Neko Helmet',
  lootbag: 'Loot Bag',
  eternalrose: 'Eternal Rose',
  iongem: 'Ion Gem',
  vintagecigar: 'Vintage Cigar',
  swisswatch: 'Swiss Watch',
};

/** PlushPepe -> "Plush Pepe", DurovsCap -> "Durov’s Cap", PreciousPeach -> "Precious Peach". */
export function collectionDisplayName(collectionPart: string): string {
  const cleaned = collectionPart.trim().replace(/[_-]+/g, ' ');
  if (cleaned.includes(' ')) {
    return cleaned
      .split(/\s+/)
      .map((w) => (w.toLowerCase() === 'durovs' ? 'Durov’s' : w))
      .join(' ');
  }
  const key = collectionPart.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (key === 'durovscap' || key === 'durovcap') return 'Durov’s Cap';
  if (KNOWN_COLLECTIONS[key]) return KNOWN_COLLECTIONS[key];
  const spaced = collectionPart
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/(\d)([A-Za-z])/g, '$1 $2');
  return spaced
    .split(' ')
    .map((w) => (w.toLowerCase() === 'durovs' ? 'Durov’s' : w))
    .join(' ');
}

/** Нормализует ввод администратора ("Plush Pepe" / "PlushPepe") к части slug. */
export function normalizeCollectionPart(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new FragmentImportError('BAD_COLLECTION', 'Укажите коллекцию подарка');
  if (/\s/.test(trimmed)) {
    return trimmed
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join('')
      .replace(/[^A-Za-z0-9]/g, '');
  }
  return trimmed.replace(/[^A-Za-z0-9]/g, '');
}

function parseGiftSlug(rawSlug: string): { collectionPart: string; edition: number } {
  const m = rawSlug.match(/^([A-Za-z][A-Za-z0-9]*)-(\d{1,12})$/);
  if (!m) {
    throw new FragmentImportError(
      'BAD_GIFT_SLUG',
      'Нужна ссылка на конкретный подарок вида https://fragment.com/gift/PlushPepe-1234 или https://t.me/nft/PlushPepe-1234',
    );
  }
  return { collectionPart: m[1], edition: Number(m[2]) };
}

function assertSafeUrl(url: URL, allowedHosts: Set<string>): void {
  if (url.protocol !== 'https:') {
    throw new FragmentImportError('BAD_URL', 'Разрешены только HTTPS-ссылки');
  }
  if (url.username || url.password || url.port) {
    throw new FragmentImportError('BAD_URL', 'Ссылки с логином/паролем или нестандартным портом запрещены');
  }
  if (!allowedHosts.has(url.hostname.toLowerCase())) {
    throw new FragmentImportError('BLOCKED_DOMAIN', `Домен ${url.hostname} не разрешён. Разрешены только fragment.com и t.me/nft`);
  }
}

/**
 * Принимает ТОЛЬКО:
 *  - https://fragment.com/gift/<Collection>-<номер>
 *  - https://t.me/nft/<Collection>-<номер>  (страница всё равно берётся с Fragment)
 * Всё остальное (любые другие домены/пути) отклоняется до всякого сетевого запроса.
 */
export function parseAcceptedGiftUrl(input: string): ParsedGiftLink {
  let url: URL;
  try {
    url = new URL(String(input || '').trim());
  } catch {
    throw new FragmentImportError('BAD_URL', 'Некорректная ссылка');
  }
  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split('/').filter(Boolean).map((s) => {
    try { return decodeURIComponent(s); } catch { return s; }
  });

  if (PAGE_HOSTS.has(host)) {
    assertSafeUrl(url, PAGE_HOSTS);
    if (segments.length !== 2 || segments[0] !== 'gift') {
      throw new FragmentImportError('BAD_URL', 'Ссылка Fragment должна быть вида https://fragment.com/gift/PlushPepe-1234');
    }
    const { collectionPart, edition } = parseGiftSlug(segments[1]);
    const slug = `${collectionPart.toLowerCase()}-${edition}`;
    return {
      slug,
      collectionPart,
      edition,
      collectionName: collectionDisplayName(collectionPart),
      sourceType: 'fragment',
      sourceUrl: `https://fragment.com/gift/${slug}`,
      fetchUrl: `https://fragment.com/gift/${slug}`,
    };
  }

  if (TELEGRAM_HOSTS.has(host)) {
    assertSafeUrl(url, TELEGRAM_HOSTS);
    if (segments.length !== 2 || segments[0] !== 'nft') {
      throw new FragmentImportError('BAD_URL', 'Ссылка Telegram должна быть вида https://t.me/nft/PlushPepe-1234');
    }
    const { collectionPart, edition } = parseGiftSlug(segments[1]);
    const slug = `${collectionPart.toLowerCase()}-${edition}`;
    return {
      slug,
      collectionPart,
      edition,
      collectionName: collectionDisplayName(collectionPart),
      sourceType: 'telegram',
      sourceUrl: `https://t.me/nft/${segments[1]}`,
      fetchUrl: `https://fragment.com/gift/${slug}`,
    };
  }

  throw new FragmentImportError('BLOCKED_DOMAIN', `Домен ${host || '(пустой)'} не разрешён. Принимаются только fragment.com и t.me/nft`);
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)));
}

function stripTags(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ').trim();
}

function rarityFromPercent(percent: number): NftRarity {
  if (percent <= 0.5) return 'mythic';
  if (percent <= 1) return 'legendary';
  if (percent <= 3) return 'epic';
  if (percent <= 10) return 'rare';
  return 'common';
}

export interface PageMetadata {
  collectionName: string;
  modelName: string | null;
  modelPercent: number | null;
  backdropName: string | null;
  pattern: string | null;
  rarity: NftRarity | null;
  rarityPermille: number | null;
}

export function extractPageMetadata(html: string, fallbackCollectionName: string): PageMetadata {
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  let titleName: string | null = null;
  if (titleMatch) {
    const decoded = decodeEntities(titleMatch[1]).trim();
    const cleaned = decoded
      .replace(/\s*#\d+[\s\S]*$/, '')
      .replace(/\s*[–—-]\s*Fragment\s*$/i, '')
      .trim();
    if (cleaned) titleName = cleaned;
  }
  const text = stripTags(html);
  const attr = (label: string): { name: string; percent: number | null } | null => {
    const re = new RegExp(`${label}\\s+(.+?)\\s+(\\d+(?:\\.\\d+)?)\\s*%`, 'i');
    const m = text.match(re);
    if (!m) return null;
    return { name: m[1].trim(), percent: Number(m[2]) };
  };
  const model = attr('Model');
  const backdrop = attr('Backdrop');
  const symbol = attr('Symbol');
  return {
    collectionName: titleName || fallbackCollectionName,
    modelName: model?.name ?? null,
    modelPercent: model?.percent ?? null,
    backdropName: backdrop?.name ?? null,
    pattern: symbol?.name ?? null,
    rarity: model?.percent != null ? rarityFromPercent(model.percent) : null,
    rarityPermille: model?.percent != null ? Math.round(model.percent * 10) : null,
  };
}

function parseAttrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z-]+)\s*=\s*"([^"]*)"|([a-zA-Z-]+)\s*=\s*'([^']*)'/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tag))) {
    const key = (m[1] || m[3] || '').toLowerCase();
    const value = m[2] ?? m[4] ?? '';
    if (key) out[key] = decodeEntities(value);
  }
  return out;
}

/** Кандидаты изображений со страницы Fragment — только доверенные домены. */
export function extractImageCandidates(html: string, pageUrl: string, slug: string): string[] {
  const scored = new Map<string, number>();
  const consider = (raw: string | undefined, score: number) => {
    if (!raw) return;
    let url: URL;
    try {
      url = new URL(raw, pageUrl);
    } catch {
      return;
    }
    try {
      assertSafeUrl(url, IMAGE_HOSTS);
    } catch {
      return; // чужие домены не трогаем вообще
    }
    const key = url.toString();
    scored.set(key, Math.max(scored.get(key) ?? 0, score));
  };

  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = parseAttrs(m[0]);
    const kind = `${attrs.property || ''} ${attrs.name || ''} ${attrs.itemprop || ''}`.toLowerCase();
    if (kind.includes('og:image') || kind.includes('twitter:image') || kind.includes('image')) {
      consider(attrs.content, 100);
    }
  }
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = parseAttrs(m[0]);
    if ((attrs.rel || '').toLowerCase().includes('image_src')) consider(attrs.href, 90);
  }
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const attrs = parseAttrs(m[0]);
    const srcRaw = attrs.src || attrs['data-src'] || '';
    if (!srcRaw || /(logo|avatar|favicon|emoji|flag|icon)/i.test(srcRaw) || /(logo|avatar)/i.test(attrs.class || '')) continue;
    let src = srcRaw;
    if (attrs.srcset) {
      const entries = attrs.srcset.split(',').map((e) => e.trim()).filter(Boolean);
      const withWidth = entries
        .map((e) => {
          const [u, desc] = e.split(/\s+/);
          return { u, w: desc?.endsWith('w') ? Number(desc.slice(0, -1)) || 0 : 0 };
        })
        .sort((a, b) => b.w - a.w);
      if (withWidth[0]?.u) src = withWidth[0].u;
    }
    let score = 40;
    const lower = src.toLowerCase();
    if (lower.includes(slug.toLowerCase())) score += 50;
    if (lower.includes('gift')) score += 10;
    consider(src, score);
  }

  return [...scored.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([u]) => u);
}

/** Анализ фактического содержимого: формат по сигнатуре + прозрачность по пикселям. */
export async function analyzeImageBuffer(buffer: Buffer, declaredMime?: string | null): Promise<ImageAnalysis> {
  const format = detectFormat(buffer, declaredMime);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const base = {
    format,
    mimeType: KIND_TO_MIME[format] || declaredMime || 'application/octet-stream',
    width: null as number | null,
    height: null as number | null,
    animated: false,
    hasAlpha: null as boolean | null,
    transparentRatio: null as number | null,
    cornerTransparentRatio: null as number | null,
    fileSize: buffer.length,
    sha256,
  } satisfies Omit<ImageAnalysis, 'transparency' | 'assetKind'>;

  if (format === 'webm' || format === 'mp4') {
    return { ...base, animated: true, transparency: 'unknown', assetKind: 'animation' };
  }
  if (format !== 'webp' && format !== 'png' && format !== 'jpeg' && format !== 'gif') {
    throw new FragmentImportError(
      'UNSUPPORTED_FORMAT',
      `Неподдерживаемый формат файла (${declaredMime || format}). Нужен PNG/WebP (или WebM/MP4 анимация) — содержимое не исполнялось.`,
    );
  }

  const sharpMod: any = await import('sharp');
  const sharp = sharpMod.default ?? sharpMod;
  let meta: any;
  try {
    meta = await sharp(buffer, { animated: false }).metadata();
  } catch {
    throw new FragmentImportError('BAD_IMAGE', 'Файл повреждён или не является изображением, которое можно проанализировать');
  }
  const width = meta.width as number;
  const height = meta.height as number;
  if (!width || !height || width * height > 16_777_216) {
    throw new FragmentImportError('BAD_IMAGE', `Слишком большой размер изображения (${width}x${height})`);
  }
  const animated = (meta.pages || 1) > 1;

  if (format === 'jpeg' || meta.hasAlpha === false) {
    return {
      ...base, width, height, animated, hasAlpha: false, transparentRatio: 0, cornerTransparentRatio: 0,
      transparency: 'background', assetKind: 'background-image',
    };
  }

  const { data, info } = await sharp(buffer, { animated: false }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const channels = info.channels as number;
  const totalPixels = width * height;
  const step = Math.max(1, Math.floor(totalPixels / 250_000));
  let transparent = 0;
  let sampled = 0;
  for (let p = 0; p < totalPixels; p += step) {
    const alpha = data[p * channels + 3];
    if (alpha < 10) transparent++;
    sampled++;
  }
  const transparentRatio = sampled ? transparent / sampled : 0;

  const patch = Math.max(1, Math.min(64, Math.round(Math.min(width, height) * 0.04)));
  let cornerTransparent = 0;
  let cornerTotal = 0;
  const corners: Array<[number, number]> = [[0, 0], [width - patch, 0], [0, height - patch], [width - patch, height - patch]];
  for (const [cx, cy] of corners) {
    for (let y = cy; y < cy + patch; y++) {
      for (let x = cx; x < cx + patch; x++) {
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const alpha = data[(y * width + x) * channels + 3];
        if (alpha < 10) cornerTransparent++;
        cornerTotal++;
      }
    }
  }
  const cornerTransparentRatio = cornerTotal ? cornerTransparent / cornerTotal : 0;
  const isTransparent = cornerTransparentRatio >= 0.8 && transparentRatio >= 0.03;

  return {
    ...base,
    width,
    height,
    animated,
    hasAlpha: true,
    transparentRatio,
    cornerTransparentRatio,
    transparency: isTransparent ? 'transparent' : 'background',
    assetKind: isTransparent ? 'model' : 'background-image',
  };
}

interface SafeFetchResult {
  buffer: Buffer;
  contentType: string;
  finalUrl: string;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * GET с жёсткими лимитами: таймаут, лимит размера, ручная обработка редиректов
 * (только на разрешённые домены, не более 3), без кук и без исполнения содержимого.
 */
export async function safeFetchLimited(
  startUrl: string,
  opts: { allowedHosts: Set<string>; maxBytes: number; timeoutMs: number; accept: string; fetchImpl?: typeof fetch },
): Promise<SafeFetchResult> {
  const fetchImpl = opts.fetchImpl || fetch;
  let current = startUrl;
  for (let redirect = 0; redirect <= 3; redirect++) {
    const u = new URL(current);
    assertSafeUrl(u, opts.allowedHosts);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs);
    let res: Response;
    try {
      res = await fetchImpl(u.toString(), {
        redirect: 'manual',
        signal: ctrl.signal,
        headers: {
          'User-Agent': 'GramLOOT-FragmentImporter/1.0 (+https://fragment.com)',
          Accept: opts.accept,
        },
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof FragmentImportError) throw err;
      const timedOut = (err as any)?.name === 'AbortError';
      throw new FragmentImportError(
        timedOut ? 'FRAGMENT_TIMEOUT' : 'FRAGMENT_UNAVAILABLE',
        timedOut
          ? 'Fragment не ответил вовремя (тайм-аут загрузки)'
          : `Fragment недоступен: ${err instanceof Error ? err.message : String(err)}`,
        502,
      );
    }
    clearTimeout(timer);

    if (REDIRECT_STATUSES.has(res.status)) {
      const location = res.headers.get('location');
      if (!location || redirect === 3) {
        throw new FragmentImportError('BAD_REDIRECT', 'Слишком много перенаправлений или нет заголовка Location', 502);
      }
      const next = new URL(location, u);
      assertSafeUrl(next, opts.allowedHosts); // редирект на чужой домен запрещён
      current = next.toString();
      continue;
    }
    if (!res.ok) {
      throw new FragmentImportError('FRAGMENT_HTTP', `Fragment вернул HTTP ${res.status} для ${u.hostname}`, 502);
    }
    const lenHeader = Number(res.headers.get('content-length') || 0);
    if (lenHeader > opts.maxBytes) {
      throw new FragmentImportError('TOO_LARGE', `Файл слишком большой (>${opts.maxBytes} байт)`);
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > opts.maxBytes) {
      throw new FragmentImportError('TOO_LARGE', `Файл слишком большой (>${opts.maxBytes} байт)`);
    }
    return { buffer, contentType: res.headers.get('content-type') || '', finalUrl: current };
  }
  throw new FragmentImportError('BAD_REDIRECT', 'Слишком много перенаправлений', 502);
}


/** Ключ сравнения коллекций: PlushPepe/plush-pepe -> plushpepe; DurovsCap==DurovCap. */
export function normalizeCollectionKey(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace('durovscap', 'durovcap');
}

function kebabCollection(collectionPart: string): string {
  return collectionPart
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

/** Достаёт slug подарков вида <collection>-<edition> из HTML страницы коллекции Fragment. */
export function parseCollectionGiftLinks(html: string, collectionPart: string): string[] {
  const wanted = normalizeCollectionKey(collectionPart);
  const found: string[] = [];
  const seen = new Set<string>();
  const push = (collectionToken: string, editionStr: string) => {
    if (normalizeCollectionKey(collectionToken) !== wanted) return;
    const edition = Number(editionStr);
    if (!Number.isInteger(edition) || edition < 1) return;
    const slug = `${collectionToken.replace(/[^A-Za-z0-9]/g, '').toLowerCase()}-${edition}`;
    if (!seen.has(slug)) { seen.add(slug); found.push(slug); }
  };
  for (const m of html.matchAll(/\/gift\/([A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*)-(\d{1,12})/g)) push(m[1], m[2]);
  for (const m of html.matchAll(/t\.me\/nft\/([A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*)-(\d{1,12})/g)) push(m[1], m[2]);
  return found;
}

export interface AutoSyncItemResult {
  collection: string;
  status: 'added' | 'preview' | 'skipped-existing' | 'not-found' | 'error' | 'duplicate';
  slug: string | null;
  draftId: string | null;
  message: string | null;
}

export interface AutoSyncSummary {
  startedAt: number;
  finishedAt: number;
  autoConfirm: boolean;
  collections: number;
  added: number;
  previews: number;
  skipped: number;
  notFound: number;
  errors: number;
  results: AutoSyncItemResult[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface FragmentImporterOptions {
  store: GiftStore;
  assetsDir: string;
  timeoutMs?: number;
  maxPageBytes?: number;
  maxFileBytes?: number;
  fetchImpl?: typeof fetch;
}

export class FragmentImporter {
  private drafts: FragmentDraft[] | null = null;
  private readonly draftsFile: string;
  private readonly stagingDir: string;
  private readonly timeoutMs: number;
  private readonly maxPageBytes: number;
  private readonly maxFileBytes: number;
  private readonly fetchImpl?: typeof fetch;
  private autoSyncRunning = false;

  constructor(private opts: FragmentImporterOptions) {
    this.draftsFile = path.join(opts.assetsDir, 'fragment-imports.json');
    this.stagingDir = path.join(opts.assetsDir, 'imports');
    this.timeoutMs = opts.timeoutMs ?? 8000;
    this.maxPageBytes = opts.maxPageBytes ?? 2_000_000;
    this.maxFileBytes = opts.maxFileBytes ?? 12_000_000;
    this.fetchImpl = opts.fetchImpl;
  }

  private ensureLoaded(): FragmentDraft[] {
    if (this.drafts) return this.drafts;
    try {
      fs.mkdirSync(this.opts.assetsDir, { recursive: true });
      fs.mkdirSync(this.stagingDir, { recursive: true });
      if (fs.existsSync(this.draftsFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.draftsFile, 'utf8'));
        this.drafts = Array.isArray(parsed?.drafts) ? parsed.drafts : Array.isArray(parsed) ? parsed : [];
      } else {
        this.drafts = [];
      }
    } catch {
      this.drafts = [];
    }
    return this.drafts as FragmentDraft[];
  }

  private persist() {
    const drafts = this.ensureLoaded() as FragmentDraft[];
    fs.mkdirSync(this.opts.assetsDir, { recursive: true });
    const tmp = `${this.draftsFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ drafts }, null, 2));
    fs.renameSync(tmp, this.draftsFile);
  }

  listDrafts(): FragmentDraft[] {
    return [...this.ensureLoaded()].sort((a, b) => b.createdAt - a.createdAt);
  }

  private findPendingBySlug(slug: string): FragmentDraft | undefined {
    return this.ensureLoaded().find((d) => d.slug === slug && d.status === 'pending');
  }

  private async assertCanPreview(slug: string): Promise<FragmentDraft | null> {
    const pending = this.findPendingBySlug(slug);
    if (pending) return pending; // идемпотентно: не плодим дубли предпросмотров
    const existing = await this.opts.store.getBySlug(slug);
    if (existing) {
      throw new FragmentImportError('DUPLICATE', `Подарок ${slug} уже есть в каталоге (${existing.id}) — дубликат отклонён`, 409);
    }
    return null;
  }

  private stagingFilePath(draft: Pick<FragmentDraft, 'id' | 'fileName'>): string {
    return path.join(this.stagingDir, draft.id, draft.fileName);
  }

  private async saveDraft(params: {
    sourceType: FragmentSourceType;
    sourceUrl: string;
    slug: string;
    collection: string;
    collectionName: string;
    edition: number;
    modelName: string | null;
    backdropName: string | null;
    pattern: string | null;
    rarity: NftRarity | null;
    rarityPermille: number | null;
    buffer: Buffer;
    analysis: ImageAnalysis;
    actor: string;
  }): Promise<FragmentDraft> {
    const id = crypto.randomUUID();
    const ext = params.analysis.format === 'jpeg' ? 'jpg' : params.analysis.format;
    const fileName = `source.${ext}`;
    const dir = path.join(this.stagingDir, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, fileName), params.buffer);

    const warning =
      params.analysis.transparency === 'background'
        ? 'Fragment отдал только изображение с фоном. Оно НЕ является прозрачной моделью: фон можно добавить в каталог лишь осознанным подтверждением администратора (автовырезания по цвету нет).'
        : params.analysis.transparency === 'unknown'
          ? 'Анимация: прозрачность слоя автоматически не подтверждена. Проверьте предпросмотр перед подтверждением.'
          : null;

    const draft: FragmentDraft = {
      id,
      status: 'pending',
      sourceType: params.sourceType,
      sourceUrl: params.sourceUrl,
      slug: params.slug,
      collection: params.collection,
      collectionName: params.collectionName,
      edition: params.edition,
      modelName: params.modelName,
      backdropName: params.backdropName,
      pattern: params.pattern,
      rarity: params.rarity,
      rarityPermille: params.rarityPermille,
      fileName,
      previewUrl: `/assets/imports/${id}/${fileName}`,
      analysis: params.analysis,
      warning,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      confirmedSlug: null,
    };
    this.ensureLoaded().unshift(draft);
    this.persist();
    await this.opts.store.addAudit({
      actor: params.actor,
      action: 'fragment.import.preview',
      target: draft.slug,
      details: `${draft.sourceType} · ${draft.analysis.format} · прозрачность: ${draft.analysis.transparency}`,
    });
    return draft;
  }

  /** Предпросмотр по ссылке — только публичные ресурсы Fragment, без MTProto. */
  async previewFromUrl(inputUrl: string, actor = 'admin'): Promise<FragmentDraft> {
    const parsed = parseAcceptedGiftUrl(inputUrl);
    const existingPending = await this.assertCanPreview(parsed.slug);
    if (existingPending) return existingPending;

    let pageHtml: string;
    try {
      const page = await safeFetchLimited(parsed.fetchUrl, {
        allowedHosts: new Set([...PAGE_HOSTS, ...IMAGE_HOSTS]),
        maxBytes: this.maxPageBytes,
        timeoutMs: this.timeoutMs,
        accept: 'text/html,application/xhtml+xml',
        fetchImpl: this.fetchImpl,
      });
      pageHtml = page.buffer.toString('utf8');
    } catch (err) {
      const e = err instanceof FragmentImportError ? err : new FragmentImportError('FRAGMENT_UNAVAILABLE', String(err), 502);
      await this.opts.store.addError({ scope: 'fragment-import', message: e.message, slug: parsed.slug });
      throw e; // приложение продолжает работать на ранее сохранённых ассетах
    }

    const meta = extractPageMetadata(pageHtml, parsed.collectionName);
    const candidates = extractImageCandidates(pageHtml, parsed.fetchUrl, parsed.slug);
    if (candidates.length === 0) {
      const message = 'На странице Fragment не нашлось изображений с разрешённых доменов (fragment.com / nft.fragment.com)';
      await this.opts.store.addError({ scope: 'fragment-import', message, slug: parsed.slug });
      throw new FragmentImportError('FRAGMENT_NO_IMAGE', message, 502);
    }

    let best: { buffer: Buffer; analysis: ImageAnalysis; url: string; score: number } | null = null;
    const failures: string[] = [];
    for (const url of candidates) {
      try {
        const fetched = await safeFetchLimited(url, {
          allowedHosts: IMAGE_HOSTS,
          maxBytes: this.maxFileBytes,
          timeoutMs: this.timeoutMs,
          accept: 'image/*,video/webm,video/mp4',
          fetchImpl: this.fetchImpl,
        });
        const analysis = await analyzeImageBuffer(fetched.buffer, fetched.contentType || null);
        const score =
          analysis.transparency === 'transparent' ? 100 : analysis.transparency === 'unknown' ? 60 : 10;
        if (!best || score > best.score) best = { buffer: fetched.buffer, analysis, url: fetched.finalUrl, score };
        if (score >= 100) break; // прозрачная модель найдена — дальше не качаем
      } catch (err) {
        failures.push(err instanceof Error ? err.message : String(err));
      }
    }
    if (!best) {
      const message = `Не удалось загрузить и проверить изображение с Fragment: ${failures[0] || 'unknown error'}. Ранее сохранённые ассеты не затронуты.`;
      await this.opts.store.addError({ scope: 'fragment-import', message, slug: parsed.slug });
      throw new FragmentImportError('FRAGMENT_IMAGE_FAILED', message, 502);
    }

    return this.saveDraft({
      sourceType: parsed.sourceType,
      sourceUrl: parsed.sourceUrl,
      slug: parsed.slug,
      collection: parsed.collectionPart,
      collectionName: meta.collectionName,
      edition: parsed.edition,
      modelName: meta.modelName,
      backdropName: meta.backdropName,
      pattern: meta.pattern,
      rarity: meta.rarity,
      rarityPermille: meta.rarityPermille,
      buffer: best.buffer,
      analysis: best.analysis,
      actor,
    });
  }

  /** Ручная загрузка PNG/WebP администратором (приоритет 3). */
  async previewFromUpload(
    params: { buffer: Buffer; originalName?: string; collection: string; edition?: number | null; rarity?: NftRarity | null },
    actor = 'admin',
  ): Promise<FragmentDraft> {
    if (!params.buffer?.length) throw new FragmentImportError('BAD_FILE', 'Пустой файл');
    if (params.buffer.length > this.maxFileBytes) {
      throw new FragmentImportError('TOO_LARGE', `Файл слишком большой (>${this.maxFileBytes} байт)`);
    }
    const collectionPart = normalizeCollectionPart(params.collection);
    const edition = params.edition ?? null;
    if (edition != null && (!Number.isInteger(edition) || edition < 1)) {
      throw new FragmentImportError('BAD_EDITION', 'Номер экземпляра должен быть положительным целым числом');
    }
    const slug = edition != null ? `${collectionPart.toLowerCase()}-${edition}` : collectionPart.toLowerCase();
    const existingPending = await this.assertCanPreview(slug);
    if (existingPending) return existingPending;

    const declaredMime = /\.webp$/i.test(params.originalName || '') ? 'image/webp' : /\.png$/i.test(params.originalName || '') ? 'image/png' : null;
    const analysis = await analyzeImageBuffer(params.buffer, declaredMime);
    if (analysis.format !== 'png' && analysis.format !== 'webp') {
      throw new FragmentImportError('BAD_FORMAT', 'Ручная загрузка принимает только PNG или WebP (проверяется по фактическому содержимому)');
    }

    return this.saveDraft({
      sourceType: 'manual',
      sourceUrl: `https://t.me/nft/${slug}`,
      slug,
      collection: collectionPart,
      collectionName: collectionDisplayName(collectionPart),
      edition: edition ?? 0,
      modelName: null,
      backdropName: null,
      pattern: null,
      rarity: params.rarity ?? null,
      rarityPermille: null,
      buffer: params.buffer,
      analysis,
      actor,
    });
  }

  /** Подтверждение администратора: staging -> assets/gifts/<collection>/<slug> + каталог. */
  async confirmDraft(
    draftId: string,
    opts: { rarity?: NftRarity | null; acknowledgeBackground?: boolean },
    actor = 'admin',
  ): Promise<NftGiftRecord> {
    const drafts = this.ensureLoaded();
    const draft = drafts.find((d) => d.id === draftId);
    if (!draft) throw new FragmentImportError('NOT_FOUND', 'Предпросмотр не найден', 404);
    if (draft.status !== 'pending') {
      throw new FragmentImportError('NOT_PENDING', `Предпросмотр уже обработан (статус: ${draft.status})`, 409);
    }
    if (draft.analysis.transparency === 'background' && !opts.acknowledgeBackground) {
      throw new FragmentImportError(
        'BACKGROUND_NOT_CONFIRMED',
        'Это изображение с фоном, а не прозрачная модель. Подтвердите осознанно в интерфейсе или загрузите PNG/WebP с прозрачностью.',
        400,
      );
    }
    const duplicate = await this.opts.store.getBySlug(draft.slug);
    if (duplicate) {
      throw new FragmentImportError('DUPLICATE', `Подарок ${draft.slug} уже есть в каталоге — дубликат отклонён`, 409);
    }
    const rarityValues: NftRarity[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];
    if (opts.rarity != null && !rarityValues.includes(opts.rarity)) {
      throw new FragmentImportError('BAD_RARITY', 'Некорректная редкость');
    }
    const stagingPath = this.stagingFilePath(draft);
    if (!fs.existsSync(stagingPath)) {
      throw new FragmentImportError('FILE_MISSING', 'Файл предпросмотра потерян — импортируйте ссылку ещё раз', 410);
    }

    const collectionDir = path.join(this.opts.assetsDir, 'gifts', slugify(draft.collection));
    const itemDir = path.join(collectionDir, slugify(draft.slug));
    fs.mkdirSync(itemDir, { recursive: true });
    const publicBase = `/assets/gifts/${slugify(draft.collection)}/${slugify(draft.slug)}`;

    let imageUrl: string | null = null;
    let animationUrl: string | null = null;
    let format = draft.analysis.format;

    if (draft.analysis.assetKind === 'animation') {
      const ext = draft.analysis.format;
      fs.copyFileSync(stagingPath, path.join(itemDir, `animation.${ext}`));
      animationUrl = `${publicBase}/animation.${ext}`;
    } else if (draft.analysis.animated) {
      const ext = draft.analysis.format;
      fs.copyFileSync(stagingPath, path.join(itemDir, `model.${ext}`));
      imageUrl = `${publicBase}/model.${ext}`;
    } else {
      // статичная растровая модель: превью WebP с сохранением альфы; при сбое — оригинал как есть
      try {
        const sharpMod: any = await import('sharp');
        const sharp = sharpMod.default ?? sharpMod;
        await sharp(stagingPath).webp({ quality: 88 }).toFile(path.join(itemDir, 'model.webp'));
        imageUrl = `${publicBase}/model.webp`;
        format = 'webp';
      } catch {
        const ext = draft.analysis.format === 'jpeg' ? 'jpg' : draft.analysis.format;
        fs.copyFileSync(stagingPath, path.join(itemDir, `model.${ext}`));
        imageUrl = `${publicBase}/model.${ext}`;
      }
    }

    const finalRarity: NftRarity = opts.rarity ?? draft.rarity ?? 'common';
    const record: NftGiftRecord = {
      id: `fragment-${draft.slug}`,
      giftId: null,
      slug: draft.slug,
      name: draft.collectionName,
      modelName: draft.modelName,
      collection: draft.collection,
      imageUrl,
      animationUrl,
      rarity: finalRarity,
      rarityPermille: draft.rarityPermille,
      background: draft.backdropName ? { name: draft.backdropName } : null,
      pattern: draft.pattern,
      sourceUrl: draft.sourceUrl,
      edition: draft.edition > 0 ? draft.edition : null,
      stars: null,
      documentId: null,
      mimeType: draft.analysis.mimeType,
      format: format as string,
      assetStatus: imageUrl || animationUrl ? 'ready' : 'error',
      assetError:
        draft.analysis.transparency === 'background'
          ? 'Подтверждено администратором как изображение с фоном (не прозрачная модель)'
          : draft.analysis.transparency === 'unknown'
            ? 'Анимация: прозрачность автоматически не подтверждена'
            : null,
      source: draft.sourceType === 'manual' ? 'manual' : 'fragment',
      rarityUnknown: !opts.rarity && !draft.rarity,
      updatedAt: Date.now(),
    };
    fs.writeFileSync(path.join(itemDir, 'metadata.json'), JSON.stringify({ ...record, analysis: draft.analysis }, null, 2));

    const saved = await this.opts.store.upsertGift(record);
    draft.status = 'confirmed';
    draft.confirmedSlug = saved.slug;
    draft.updatedAt = Date.now();
    this.persist();
    // staging больше не нужен: копию каталога уже сделали
    try {
      fs.rmSync(path.join(this.stagingDir, draft.id), { recursive: true, force: true });
    } catch {
      /* noop */
    }
    await this.opts.store.addAudit({
      actor,
      action: 'fragment.import.confirm',
      target: saved.slug,
      details: `${draft.sourceType} · ${saved.format} · прозрачность: ${draft.analysis.transparency} · редкость: ${saved.rarity}`,
    });
    return saved;
  }


  /** Ищет публичные slug подарков коллекции на страницах Fragment (только fragment.com). */
  async discoverCollectionSlugs(collectionPart: string, limit = 2): Promise<string[]> {
    const collectionPages = [
      `https://fragment.com/gifts/${kebabCollection(collectionPart)}`,
      `https://fragment.com/gifts/${collectionPart.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      `https://fragment.com/gifts/${collectionPart}`,
    ].filter((v, i, a) => a.indexOf(v) === i);
    for (const pageUrl of collectionPages) {
      try {
        const page = await safeFetchLimited(pageUrl, {
          allowedHosts: PAGE_HOSTS,
          maxBytes: this.maxPageBytes,
          timeoutMs: this.timeoutMs,
          accept: 'text/html,application/xhtml+xml',
          fetchImpl: this.fetchImpl,
        });
        const slugs = parseCollectionGiftLinks(page.buffer.toString('utf8'), collectionPart);
        if (slugs.length > 0) return slugs.slice(0, Math.max(1, limit));
      } catch {
        /* страница коллекции недоступна — пробуем следующий кандидат/фолбэк */
      }
    }
    // Фолбэк: проверяем несколько предсказуемых номеров экземпляров на fragment.com.
    const probes = [1, 2, 3, 7, 10, 42, 100, 777, 1000, 2024, 2032];
    const found: string[] = [];
    for (const edition of probes) {
      if (found.length >= Math.max(1, limit)) break;
      const slug = `${collectionPart.toLowerCase().replace(/[^a-z0-9]/g, '')}-${edition}`;
      try {
        await safeFetchLimited(`https://fragment.com/gift/${slug}`, {
          allowedHosts: PAGE_HOSTS,
          maxBytes: this.maxPageBytes,
          timeoutMs: this.timeoutMs,
          accept: 'text/html,application/xhtml+xml',
          fetchImpl: this.fetchImpl,
        });
        found.push(slug);
      } catch {
        /* экземпляра с таким номером нет или Fragment недоступен */
      }
    }
    return found;
  }

  /**
   * Авто-синхронизация: сама находит на Fragment подарки нужных коллекций,
   * прогоняет их через безопасный preview-пайплайн и (если autoConfirm) добавляет
   * прозрачные модели в каталог. Картинки с фоном автоматически НЕ добавляются.
   * Коллекции, у которых уже есть готовая модель, пропускаются.
   */
  async autoSync(
    collections: string[],
    opts: { autoConfirm?: boolean; actor?: string; limitPerCollection?: number; delayMs?: number } = {},
  ): Promise<AutoSyncSummary> {
    if (this.autoSyncRunning) {
      throw new FragmentImportError('AUTO_SYNC_RUNNING', 'Авто-синхронизация с Fragment уже выполняется', 409);
    }
    const actor = opts.actor || 'admin';
    const autoConfirm = Boolean(opts.autoConfirm);
    const limit = Math.min(5, Math.max(1, opts.limitPerCollection ?? 2));
    const delayMs = opts.delayMs ?? 600;
    const summary: AutoSyncSummary = {
      startedAt: Date.now(), finishedAt: 0, autoConfirm,
      collections: collections.length, added: 0, previews: 0, skipped: 0, notFound: 0, errors: 0,
      results: [],
    };
    this.autoSyncRunning = true;
    try {
      const existing = await this.opts.store.list({ limit: 500 } as any);
      const readyCollections = new Set<string>();
      for (const g of existing.items || []) {
        if ((g.imageUrl || g.animationUrl) && g.assetStatus === 'ready') {
          readyCollections.add(normalizeCollectionKey(g.collection));
        }
      }
      for (const collection of collections) {
        const key = normalizeCollectionKey(collection);
        if (!key) { summary.skipped++; continue; }
        if (readyCollections.has(key)) {
          summary.results.push({ collection, status: 'skipped-existing', slug: null, draftId: null, message: 'Готовая модель уже есть в каталоге' });
          summary.skipped++;
          continue;
        }
        let slugs: string[] = [];
        try {
          slugs = await this.discoverCollectionSlugs(collection, limit);
        } catch (err) {
          summary.results.push({ collection, status: 'error', slug: null, draftId: null, message: err instanceof Error ? err.message : String(err) });
          summary.errors++;
          continue;
        }
        if (slugs.length === 0) {
          summary.results.push({ collection, status: 'not-found', slug: null, draftId: null, message: 'На Fragment не нашлось публичных страниц подарков этой коллекции' });
          summary.notFound++;
          continue;
        }
        for (const slug of slugs) {
          if (delayMs > 0) await sleep(delayMs);
          try {
            const inCatalog = await this.opts.store.getBySlug(slug);
            if (inCatalog) {
              summary.results.push({ collection, status: 'duplicate', slug, draftId: null, message: 'Уже есть в каталоге' });
              summary.skipped++;
              continue;
            }
            const draft = await this.previewFromUrl(`https://fragment.com/gift/${slug}`, actor);
            if (autoConfirm && draft.analysis.transparency !== 'background') {
              const rec = await this.confirmDraft(draft.id, { rarity: draft.rarity ?? undefined }, actor);
              readyCollections.add(normalizeCollectionKey(collection));
              summary.results.push({ collection, status: 'added', slug: rec.slug, draftId: draft.id, message: `Добавлено: ${rec.name} (${draft.analysis.transparency === 'transparent' ? 'прозрачная модель' : 'анимация'})` });
              summary.added++;
            } else {
              summary.results.push({
                collection, status: 'preview', slug: draft.slug, draftId: draft.id,
                message: autoConfirm
                  ? 'Оставлено на ручное подтверждение: только изображение с фоном'
                  : `Предпросмотр создан (${draft.analysis.transparency})`,
              });
              summary.previews++;
            }
          } catch (err) {
            const e = err instanceof FragmentImportError ? err : null;
            summary.results.push({ collection, status: e?.code === 'DUPLICATE' ? 'duplicate' : 'error', slug, draftId: null, message: e?.message || (err instanceof Error ? err.message : String(err)) });
            if (e?.code === 'DUPLICATE') summary.skipped++; else summary.errors++;
          }
        }
      }
    } finally {
      summary.finishedAt = Date.now();
      this.autoSyncRunning = false;
    }
    await this.opts.store.addAudit({
      actor, action: 'fragment.autoSync', target: null,
      details: `autoConfirm=${autoConfirm} · добавлено: ${summary.added} · предпросмотров: ${summary.previews} · пропущено: ${summary.skipped} · не найдено: ${summary.notFound} · ошибок: ${summary.errors}`,
    }).catch(() => undefined);
    return summary;
  }

  async rejectDraft(draftId: string, actor = 'admin'): Promise<FragmentDraft> {
    const drafts = this.ensureLoaded();
    const draft = drafts.find((d) => d.id === draftId);
    if (!draft) throw new FragmentImportError('NOT_FOUND', 'Предпросмотр не найден', 404);
    if (draft.status === 'pending') {
      draft.status = 'rejected';
      draft.updatedAt = Date.now();
      this.persist();
      try {
        fs.rmSync(path.join(this.stagingDir, draft.id), { recursive: true, force: true });
      } catch {
        /* noop */
      }
      await this.opts.store.addAudit({ actor, action: 'fragment.import.reject', target: draft.slug, details: draft.sourceType });
    }
    return draft;
  }
}
