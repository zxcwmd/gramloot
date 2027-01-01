import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { NftGiftRecord } from '../types.js';
import type { GiftStore } from '../db/repository.js';
import { TelegramGiftClient } from '../telegram/client.js';
import {
  candidateFromUnique,
  candidatesFromUpgradeAttributes,
  candidateFromBaseGift,
  slugify,
  type CatalogCandidate,
} from '../telegram/mapping.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type DetectedFormat = 'webp' | 'png' | 'jpeg' | 'gif' | 'webm' | 'mp4' | 'tgs' | 'bin';

export function detectFormat(buf: Buffer, mimeType?: string | null): DetectedFormat {
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.length >= 6 && (buf.toString('ascii', 0, 6) === 'GIF87a' || buf.toString('ascii', 0, 6) === 'GIF89a')) return 'gif';
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'webm';
  if (buf.length >= 8 && buf.toString('ascii', 4, 8) === 'ftyp') return 'mp4';
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) return 'tgs';
  if (mimeType?.includes('webp')) return 'webp';
  if (mimeType?.includes('png')) return 'png';
  if (mimeType?.includes('jpeg')) return 'jpeg';
  if (mimeType?.includes('gif')) return 'gif';
  if (mimeType?.includes('webm')) return 'webm';
  if (mimeType?.includes('mp4')) return 'mp4';
  if (mimeType?.includes('tgsticker') || mimeType?.includes('x-tgsticker')) return 'tgs';
  return 'bin';
}

const isVideo = (f: DetectedFormat) => f === 'webm' || f === 'mp4';
const isRaster = (f: DetectedFormat) => f === 'webp' || f === 'png' || f === 'jpeg' || f === 'gif';

/**
 * Gift Asset Loader: скачивает оригинальные документы моделей из Telegram,
 * определяет формат, сохраняет статические WebP/PNG-превью (sharp) и
 * анимации, кэширует на диск и не скачивает уже существующие файлы.
 * Случайные/чужие изображения не используются никогда.
 */
export class GiftAssetLoader {
  constructor(
    private store: GiftStore,
    private telegram: TelegramGiftClient,
    private assetsDir: string,
  ) {}

  private itemDir(candidate: Pick<CatalogCandidate, 'collection' | 'slug'>): string {
    return path.join(this.assetsDir, 'gifts', slugify(candidate.collection), slugify(candidate.slug));
  }

  private publicUrl(candidate: Pick<CatalogCandidate, 'collection' | 'slug'>, file: string): string {
    return `/assets/gifts/${slugify(candidate.collection)}/${slugify(candidate.slug)}/${file}`;
  }

  /** Ищет уже скачанные файлы модели в папке предмета (кэш между синками). */
  private findCached(dir: string): { image: string | null; animation: string | null; format: DetectedFormat | null } {
    if (!fs.existsSync(dir)) return { image: null, animation: null, format: null };
    const files = fs.readdirSync(dir);
    const preview = files.find((f) => /^model\.webp$|^model\.png$/i.test(f)) ?? null;
    const video = files.find((f) => /^animation\.(webm|mp4)$/i.test(f)) ?? null;
    const anyModel = files.find((f) => /^model\./i.test(f)) ?? null;
    const format = preview
      ? (preview.endsWith('.webp') ? 'webp' : 'png')
      : video
        ? (video.endsWith('.webm') ? 'webm' : 'mp4')
        : anyModel
          ? (anyModel.split('.').pop() as DetectedFormat)
          : null;
    return { image: preview, animation: video, format };
  }

  /**
   * Скачивание и обработка модели одного кандидата.
   * force=true — перекачать, даже если файлы уже есть (повторная загрузка из админки).
   */
  async ensureAssets(candidate: CatalogCandidate, force = false): Promise<NftGiftRecord> {
    const dir = this.itemDir(candidate);
    fs.mkdirSync(dir, { recursive: true });

    const base: NftGiftRecord = {
      id: candidate.id,
      giftId: candidate.giftId,
      slug: candidate.slug,
      name: candidate.name,
      modelName: candidate.modelName,
      collection: candidate.collection,
      imageUrl: candidate.existingImageUrl ?? null,
      animationUrl: candidate.existingAnimationUrl ?? null,
      rarity: candidate.rarity,
      rarityPermille: candidate.rarityPermille,
      background: candidate.background,
      pattern: candidate.pattern,
      sourceUrl: candidate.sourceUrl,
      edition: candidate.edition,
      stars: candidate.stars,
      documentId: candidate.documentId,
      mimeType: candidate.mimeType,
      format: candidate.format,
      assetStatus: 'none',
      assetError: null,
      updatedAt: Date.now(),
    };

    const cached = this.findCached(dir);
    if (!force && cached.image) {
      return this.store.upsertGift({
        ...base,
        imageUrl: this.publicUrl(candidate, cached.image),
        animationUrl: cached.animation ? this.publicUrl(candidate, cached.animation) : base.animationUrl,
        format: cached.format,
        assetStatus: 'ready',
      });
    }
    if (!force && cached.animation && !candidate.document) {
      return this.store.upsertGift({
        ...base,
        animationUrl: this.publicUrl(candidate, cached.animation),
        format: cached.format,
        assetStatus: 'ready',
      });
    }

    if (!candidate.document) {
      return this.store.upsertGift({
        ...base,
        assetError: 'У предмета нет документа модели в Telegram — превью недоступно до синхронизации атрибутов',
      });
    }

    try {
      const buffer = await this.telegram.downloadDocument(candidate.document);
      const format = detectFormat(buffer, candidate.mimeType);
      let imageUrl: string | null = base.imageUrl;
      let animationUrl: string | null = base.animationUrl;
      let assetError: string | null = null;

      if (isVideo(format)) {
        const file = `animation.${format}`;
        fs.writeFileSync(path.join(dir, file), buffer);
        animationUrl = this.publicUrl(candidate, file);
      } else if (format === 'tgs') {
        // Telegram Animated Sticker (.tgs — gzip Lottie JSON): сохраняем оригинал
        // и распакованный JSON. Статичное превью из Lottie не рендерим: нужен
        // headless-рендер, его честно помечаем в assetError, а не подменяем картинкой.
        fs.writeFileSync(path.join(dir, 'model.tgs'), buffer);
        try {
          const json = zlib.gunzipSync(buffer);
          fs.writeFileSync(path.join(dir, 'model.json'), json);
        } catch {
          /* не критично */
        }
        assetError =
          'Модель в формате TGS (Lottie): оригинал сохранён как model.tgs/model.json, WebP-превью не создано — требуется Lottie-рендер на сервере';
      } else if (isRaster(format)) {
        const originalFile = `model.${format === 'jpeg' ? 'jpg' : format}`;
        fs.writeFileSync(path.join(dir, originalFile), buffer);
        // статическое превью WebP (первый кадр для анимированного webp) через sharp
        try {
          const sharpMod: any = await import('sharp');
          const sharp = sharpMod.default ?? sharpMod;
          await sharp(buffer, { animated: false })
            .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 86 })
            .toFile(path.join(dir, 'model.webp'));
          imageUrl = this.publicUrl(candidate, 'model.webp');
        } catch {
          imageUrl = this.publicUrl(candidate, originalFile);
        }
      } else {
        const file = 'model.bin';
        fs.writeFileSync(path.join(dir, file), buffer);
        assetError = `Неизвестный формат документа модели (${candidate.mimeType || 'без mime'}) — сохранён как model.bin`;
      }

      const record: NftGiftRecord = {
        ...base,
        imageUrl,
        animationUrl,
        format,
        assetStatus: assetError ? 'error' : 'ready',
        assetError,
      };
      fs.writeFileSync(
        path.join(dir, 'metadata.json'),
        JSON.stringify({ ...record, files: fs.readdirSync(dir) }, null, 2),
      );
      return this.store.upsertGift(record);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.store.addError({ scope: 'asset-download', message, slug: candidate.slug, giftId: candidate.giftId });
      return this.store.upsertGift({
        ...base,
        assetStatus: 'error',
        assetError: message,
      });
    }
  }

  /** Полная синхронизация: payments.getStarGifts -> атрибуты -> скачивание моделей. */
  async syncCatalog(opts: { downloadAssets?: boolean } = {}): Promise<{
    gifts: number;
    models: number;
    readyAssets: number;
    startedAt: number;
    finishedAt: number;
  }> {
    const startedAt = Date.now();
    const downloadAssets = opts.downloadAssets !== false;
    const result = await this.telegram.getStarGifts(0);
    if (!result) {
      // StarGiftsNotModified: каталог не изменился — просто убеждаемся, что ассеты на месте
      return { gifts: 0, models: 0, readyAssets: 0, startedAt, finishedAt: Date.now() };
    }
    await this.store.setMeta('starGiftsHash', String(result.hash));

    let models = 0;
    let readyAssets = 0;
    for (const gift of result.gifts) {
      const giftId = gift?.id != null ? String(gift.id) : null;
      let candidates: CatalogCandidate[];
      try {
        const attrs = await this.telegram.getStarGiftUpgradeAttributes(gift.id);
        candidates = candidatesFromUpgradeAttributes(gift, attrs);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await this.store.addError({ scope: 'getStarGiftUpgradeAttributes', message, giftId });
        candidates = [candidateFromBaseGift(gift)];
      }
      for (const candidate of candidates) {
        models++;
        if (downloadAssets && candidate.document) {
          const rec = await this.ensureAssets(candidate);
          if (rec.assetStatus === 'ready') readyAssets++;
          await sleep(120); // бережём лимиты Telegram
        } else {
          await this.store.upsertGift({
            id: candidate.id, giftId: candidate.giftId, slug: candidate.slug, name: candidate.name,
            modelName: candidate.modelName, collection: candidate.collection,
            imageUrl: candidate.existingImageUrl ?? null, animationUrl: candidate.existingAnimationUrl ?? null,
            rarity: candidate.rarity, rarityPermille: candidate.rarityPermille,
            background: candidate.background, pattern: candidate.pattern, sourceUrl: candidate.sourceUrl,
            edition: candidate.edition, stars: candidate.stars, documentId: candidate.documentId,
            mimeType: candidate.mimeType, format: candidate.format, assetStatus: 'none', assetError: null,
            updatedAt: Date.now(),
          });
        }
      }
      await sleep(150);
    }
    const finishedAt = Date.now();
    await this.store.setMeta('lastSyncAt', String(finishedAt));
    return { gifts: result.gifts.length, models, readyAssets, startedAt, finishedAt };
  }

  /** Ручное добавление по ссылке t.me/nft/<slug> (payments.getUniqueStarGift). */
  async syncUniqueBySlug(slug: string): Promise<NftGiftRecord> {
    const unique = await this.telegram.getUniqueStarGift(slug);
    const candidate = candidateFromUnique(unique);
    return this.ensureAssets(candidate, true);
  }

  /** Повторная загрузка ассетов записи: документ заново запрашивается у Telegram. */
  async retryAssets(record: NftGiftRecord): Promise<NftGiftRecord> {
    if (record.edition != null || /-\d+$/.test(record.slug)) {
      return this.syncUniqueBySlug(record.slug);
    }
    // коллекционная модель: заново берём атрибуты базового подарка
    const result = await this.telegram.getStarGifts(0);
    const gift = result?.gifts.find((g: any) => String(g?.id) === String(record.giftId));
    if (!gift) {
      throw new Error(`Базовый подарок с giftId=${record.giftId} не найден в каталоге Telegram`);
    }
    const attrs = await this.telegram.getStarGiftUpgradeAttributes(gift.id);
    const candidates = candidatesFromUpgradeAttributes(gift, attrs);
    const candidate =
      candidates.find((c) => c.modelName === record.modelName) || candidates[0];
    if (!candidate) throw new Error('Не удалось найти модель подарка в Telegram');
    return this.ensureAssets(candidate, true);
  }
}
