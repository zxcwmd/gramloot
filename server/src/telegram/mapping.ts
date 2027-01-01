import type { NftBackground, NftGiftRecord, NftRarity } from '../types.js';

/** Кандидат каталога до скачивания ассета: несёт живой TL-документ модели. */
export interface CatalogCandidate extends Omit<NftGiftRecord, 'assetStatus' | 'assetError' | 'imageUrl' | 'animationUrl'> {
  document: any | null;
  existingImageUrl?: string | null;
  existingAnimationUrl?: string | null;
}

export function toIdString(v: any): string | null {
  if (v == null) return null;
  try {
    return String(v);
  } catch {
    return null;
  }
}

export function intToColor(n: any): string | undefined {
  if (typeof n !== 'number' || !Number.isFinite(n)) return undefined;
  return `#${(n >>> 0).toString(16).padStart(6, '0')}`;
}

export function slugify(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';
}

/** Коллекция из slug уникального подарка: PlushPepe-123 -> PlushPepe */
export function collectionFromSlug(slug: string): string {
  return slug.replace(/-\d+$/, '');
}

function rarityOf(attr: any): { rarity: NftRarity; permille: number | null } {
  const r = attr?.rarity;
  const permille: number | null = typeof r?.permille === 'number' ? r.permille : null;
  const className = String(r?.className || r?.constructor?.className || '');
  if (/Mythic/i.test(className)) return { rarity: 'mythic', permille };
  if (/Legendary/i.test(className)) return { rarity: 'legendary', permille };
  if (/Epic/i.test(className)) return { rarity: 'epic', permille };
  if (/Rare/i.test(className)) return { rarity: 'rare', permille };
  if (/Uncommon/i.test(className)) return { rarity: 'common', permille };
  if (permille != null) {
    if (permille <= 60) return { rarity: 'mythic', permille };
    if (permille <= 180) return { rarity: 'legendary', permille };
    if (permille <= 420) return { rarity: 'epic', permille };
    if (permille <= 750) return { rarity: 'rare', permille };
  }
  return { rarity: 'common', permille };
}

function classNameOf(x: any): string {
  return String(x?.className || x?.constructor?.className || '');
}

export function splitAttributes(attrs: any[]) {
  const models: any[] = [];
  const backdrops: any[] = [];
  const patterns: any[] = [];
  for (const a of attrs || []) {
    const cn = classNameOf(a);
    if (/AttributeModel/.test(cn)) models.push(a);
    else if (/AttributeBackdrop/.test(cn)) backdrops.push(a);
    else if (/AttributePattern/.test(cn)) patterns.push(a);
  }
  return { models, backdrops, patterns };
}

export function backdropToRecord(b: any | undefined): NftBackground | null {
  if (!b) return null;
  return {
    name: b.name ?? undefined,
    backdropId: typeof b.backdropId === 'number' ? b.backdropId : undefined,
    centerColor: intToColor(b.centerColor),
    edgeColor: intToColor(b.edgeColor),
    patternColor: intToColor(b.patternColor),
    textColor: intToColor(b.textColor),
  };
}

function docMeta(doc: any) {
  return {
    documentId: toIdString(doc?.id),
    mimeType: typeof doc?.mimeType === 'string' ? doc.mimeType : null,
  };
}

/**
 * Базовый подарок из payments.getStarGifts (у него есть sticker-документ).
 * Если у подарка нет атрибутов апгрейда, коллекционной моделью служит стикер.
 */
export function candidateFromBaseGift(gift: any, documentOverride?: any): CatalogCandidate {
  const giftId = toIdString(gift?.id);
  const title: string = gift?.title || 'Telegram Gift';
  const collection = collectionFromSlug(title.replace(/\s+/g, ''));
  const document = documentOverride ?? gift?.sticker ?? null;
  const bg = gift?.background;
  return {
    id: `tg-gift-${giftId ?? slugify(title)}`,
    giftId,
    slug: slugify(collection),
    name: title,
    modelName: title,
    collection,
    rarity: 'common',
    rarityPermille: null,
    background: bg
      ? {
          centerColor: intToColor(bg.centerColor),
          edgeColor: intToColor(bg.edgeColor),
          textColor: intToColor(bg.textColor),
        }
      : null,
    pattern: null,
    sourceUrl: `https://t.me/nft/${collection}`,
    edition: null,
    stars: gift?.stars != null ? Number(toIdString(gift.stars) ?? gift.stars) : null,
    documentId: docMeta(document).documentId,
    mimeType: docMeta(document).mimeType,
    format: null,
    updatedAt: Date.now(),
    document,
  };
}

/**
 * Атрибуты апгрейда одного базового подарка -> по одному кандидату на модель.
 * Фон и узор в каталоге уникальных подарков комбинируются случайно, поэтому
 * репрезентативному кандидату прикрепляем первый фон/узор из списка.
 */
export function candidatesFromUpgradeAttributes(gift: any, attrs: any[]): CatalogCandidate[] {
  const { models, backdrops, patterns } = splitAttributes(attrs);
  const base = candidateFromBaseGift(gift);
  if (models.length === 0) return [base];
  const backdrop = backdrops[0];
  const pattern = patterns[0];
  return models.map((model) => {
    const { rarity, permille } = rarityOf(model);
    return {
      ...base,
      id: `tg-${base.giftId ?? 'gift'}-${slugify(model.name || 'model')}`,
      slug: `${slugify(base.collection)}-${slugify(model.name || 'model')}`,
      name: base.name,
      modelName: model.name || base.name,
      rarity,
      rarityPermille: permille,
      background: backdropToRecord(backdrop) ?? base.background,
      pattern: pattern?.name ?? null,
      documentId: docMeta(model.document).documentId,
      mimeType: docMeta(model.document).mimeType,
      document: model.document ?? null,
    };
  });
}

/** Конкретный уникальный подарок из payments.getUniqueStarGift. */
export function candidateFromUnique(unique: any): CatalogCandidate {
  const giftId = toIdString(unique?.giftId);
  const slug: string = unique?.slug || slugify(unique?.title || 'gift');
  const title: string = unique?.title || collectionFromSlug(slug);
  const collection = collectionFromSlug(slug);
  const { models, backdrops, patterns } = splitAttributes(unique?.attributes || []);
  const model = models[0];
  const doc = model?.document ?? null;
  const { rarity, permille } = model ? rarityOf(model) : { rarity: 'common' as NftRarity, permille: null };
  return {
    id: `tg-unique-${slug}`,
    giftId,
    slug,
    name: title,
    modelName: model?.name ?? title,
    collection,
    rarity,
    rarityPermille: permille,
    background: backdropToRecord(backdrops[0]),
    pattern: patterns[0]?.name ?? null,
    sourceUrl: `https://t.me/nft/${slug}`,
    edition: typeof unique?.num === 'number' ? unique.num : null,
    stars: null,
    documentId: docMeta(doc).documentId,
    mimeType: docMeta(doc).mimeType,
    format: null,
    updatedAt: Date.now(),
    document: doc,
  };
}
