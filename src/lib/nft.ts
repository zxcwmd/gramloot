import { useEffect, useState } from 'react';
import type { ItemTemplate, OwnedItem, Rarity } from './types';
import { ITEMS, ITEM_BY_ID } from './data';

/**
 * Клиент каталога коллекционных подарков Telegram.
 * Источник правды — серверный Gift Asset Loader (MTProto → assets/).
 * Если backend недоступен, интерфейс честно показывает ранее сохранённый
 * каталог GramLOOT (виртуальные копии без поддельных изображений).
 */

export interface NftGiftRecord {
  id: string;
  giftId: string | null;
  slug: string;
  name: string;
  modelName: string | null;
  collection: string;
  imageUrl: string | null;
  animationUrl: string | null;
  rarity: string;
  rarityPermille: number | null;
  background: {
    name?: string;
    centerColor?: string;
    edgeColor?: string;
    patternColor?: string;
    textColor?: string;
  } | null;
  pattern: string | null;
  sourceUrl: string;
  edition: number | null;
  stars: number | null;
  documentId: string | null;
  mimeType: string | null;
  format: string | null;
  assetStatus: 'none' | 'ready' | 'error';
  assetError: string | null;
  source?: 'telegram' | 'fragment' | 'manual' | string | null;
  rarityUnknown?: boolean;
  updatedAt: number;
}

export type NftSource = 'backend' | 'backend-empty' | 'unavailable';

export interface NftCatalogState {
  records: NftGiftRecord[];
  source: NftSource;
  /** понятная ошибка доступности API, если есть */
  error: string | null;
  loading: boolean;
}

export const API_BASE: string = ((import.meta.env.VITE_API_URL as string | undefined) || '').replace(/\/$/, '');

export function nftAssetUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

let cache: { records: NftGiftRecord[]; source: NftSource; error: string | null } | null = null;
let cachePromise: Promise<void> | null = null;

async function loadCatalog(): Promise<void> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`${API_BASE}/api/catalog?limit=500`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { items?: NftGiftRecord[] };
    const items = Array.isArray(data.items) ? data.items : [];
    cache = items.length > 0
      ? { records: items, source: 'backend', error: null }
      : { records: [], source: 'backend-empty', error: 'Сервер каталога пуст — выполните синхронизацию в админке (нужны ключи Telegram API на сервере)' };
  } catch (err) {
    cache = {
      records: [],
      source: 'unavailable',
      error: err instanceof Error && err.name === 'AbortError'
        ? 'NFT-backend не отвечает (тайм-аут) — используется ранее сохранённый каталог GramLOOT'
        : 'NFT-backend недоступен — используется ранее сохранённый каталог GramLOOT',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export const NFT_CATALOG_REFRESH_EVENT = 'gramloot:nft-catalog-refresh';

/** Сбрасывает кэш каталога (вызывать после импорта/удаления в админке) — игры подхватят модели без перезагрузки. */
export function invalidateNftCatalog(): void {
  cache = null;
  cachePromise = null;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(NFT_CATALOG_REFRESH_EVENT));
}

export function useNftCatalog(): NftCatalogState {
  const [state, setState] = useState<NftCatalogState>(() => ({
    records: cache?.records ?? [],
    source: cache?.source ?? 'unavailable',
    error: cache?.error ?? null,
    loading: !cache,
  }));

  useEffect(() => {
    let cancelled = false;
    const apply = () => {
      if (cancelled || !cache) return;
      setState({ records: cache.records, source: cache.source, error: cache.error, loading: false });
    };
    const load = () => {
      // если первая загрузка была при недоступном бэкенде (стартовал позже фронта) —
      // не залипаем на пустом кэше: пробуем ещё раз при следующем монтировании
      const stale = !cache || cache.source === 'unavailable' || cache.records.length === 0;
      if (!cachePromise || stale) cachePromise = loadCatalog();
      void cachePromise.then(apply);
    };
    load();
    const onRefresh = () => {
      cache = null;
      cachePromise = null;
      setState((prev) => ({ ...prev, loading: true }));
      load();
    };
    window.addEventListener(NFT_CATALOG_REFRESH_EVENT, onRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener(NFT_CATALOG_REFRESH_EVENT, onRefresh);
    };
  }, []);

  return state;
}

/** Конфигурация игровых коллекций кейсов с сервера (админка), если задана. */
export function useCaseCollections(): Record<string, string[]> {
  const [map, setMap] = useState<Record<string, string[]>>({});
  useEffect(() => {
    let cancelled = false;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 4000);
    fetch(`${API_BASE}/api/cases/config`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        window.clearTimeout(timer);
        if (!cancelled && data?.cases && typeof data.cases === 'object') setMap(data.cases);
      })
      .catch(() => window.clearTimeout(timer));
    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, []);
  return map;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Ключ коллекции: PlushPepe == plush-pepe; DurovsCap == DurovCap. */
export function normalizeCollectionKey(s: string): string {
  return norm(s).replace('durovscap', 'durovcap');
}

/**
 * Находит синхронизированную запись каталога для виртуального предмета.
 * Приоритет — записи С МЕДИА (модель с Fragment/Telegram): точный slug с картинкой,
 * затем любая запись коллекции с картинкой, затем с анимацией и только потом
 * «пустая» запись (сид каталога без ассета). Иначе сид-запись PlushPepe без
 * картинки перекрывала скачанную модель plushpepe-2032.
 */
export function resolveNftRecord(item: ItemTemplate, records: NftGiftRecord[]): NftGiftRecord | null {
  if (!item.nft || records.length === 0) return null;
  const col = normalizeCollectionKey(item.nft.collection);
  const slugKey = norm(item.nft.slug);
  const same = records.filter(
    (r) => normalizeCollectionKey(r.collection) === col || normalizeCollectionKey(r.slug.replace(/-\d+$/, '')) === col,
  );
  if (same.length === 0) return null;
  const exact = same.find((r) => norm(r.slug) === slugKey);
  if (exact && (exact.imageUrl || exact.animationUrl)) return exact;
  return (
    same.find((r) => r.imageUrl) ??
    same.find((r) => r.animationUrl) ??
    exact ??
    same[0]
  );
}

/** По одной готовой записи (с картинкой/анимацией) на коллекцию — для витрин и слотов. */
export function representativeRecords(records: NftGiftRecord[]): NftGiftRecord[] {
  const byCol = new Map<string, NftGiftRecord>();
  for (const rec of records) {
    if (!rec.imageUrl && !rec.animationUrl) continue;
    const key = normalizeCollectionKey(rec.collection || rec.slug);
    if (!key) continue;
    const cur = byCol.get(key);
    if (!cur) { byCol.set(key, rec); continue; }
    if (!cur.imageUrl && rec.imageUrl) byCol.set(key, rec);
  }
  return [...byCol.values()];
}

const COLLECTION_ICON: Record<string, ItemTemplate['icon']> = {
  plushpepe: 'gift',
  durovcap: 'cap',
  preciouspeach: 'sparkles',
  heartlocket: 'heart',
  astralshard: 'gem',
  moonpendant: 'moon',
  nekohelmet: 'shield',
  lootbag: 'package',
  eternalrose: 'flower',
  iongem: 'diamond',
  vintagecigar: 'star',
  swisswatch: 'watch',
};

const RARITY_VALUE: Record<string, number> = {
  common: 300,
  rare: 1200,
  epic: 2600,
  legendary: 7000,
  mythic: 19000,
};

const RARITIES: Rarity[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];

/** Превращает запись серверного каталога в игровой предмет (для кейсов/апгрейдера). */
export function nftRecordToItem(rec: NftGiftRecord): ItemTemplate {
  let hash = 0;
  for (const ch of rec.slug) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  const rarity = (RARITIES.includes(rec.rarity as Rarity) ? rec.rarity : 'rare') as Rarity;
  const base = RARITY_VALUE[rarity] ?? 1200;
  const value = Math.min(60000, base + (rec.stars ? Math.min(4000, rec.stars * 2) : 0));
  return {
    id: `nft-rec-${rec.slug.replace(/[^A-Za-z0-9_-]/g, '-')}`,
    name: rec.name, // под картинкой — только название коллекции; модель остаётся в nft-метаданных
    rarity,
    value,
    icon: COLLECTION_ICON[normalizeCollectionKey(rec.collection)] ?? 'gift',
    hue: hash,
    emoji: '🎁',
    nft: {
      collection: rec.collection,
      slug: rec.slug,
      sourceUrl: rec.sourceUrl,
      modelName: rec.modelName,
      edition: rec.edition,
    },
  };
}

/** Коллекции, уже представленные статичными виртуальными предметами GramLOOT. */
export function staticNftCollections(): Set<string> {
  return new Set(ITEMS.filter((i) => i.nft).map((i) => normalizeCollectionKey(i.nft!.collection)));
}

/** Предмет по id: статичный ITEMS или динамический предмет из каталога backend. */
export function lookupItem(id: string, records: NftGiftRecord[]): ItemTemplate | null {
  const staticItem = ITEM_BY_ID[id];
  if (staticItem) return staticItem;
  const fromRecords = records.find((r) => r.slug === id || `nft-rec-${r.slug.replace(/[^A-Za-z0-9_-]/g, '-')}` === id);
  return fromRecords ? nftRecordToItem(fromRecords) : null;
}

/** Предмет из инвентаря: статичный/каталогный шаблон или снапшот при получении. */
export function resolveOwnedItem(owned: OwnedItem, records: NftGiftRecord[]): ItemTemplate | null {
  return lookupItem(owned.itemId, records) ?? owned.template ?? null;
}

/**
 * NFT-предметы для кейса по его коллекциям: сначала записи каталога С МОДЕЛЯМИ
 * (настоящие NFT, до двух на коллекцию), затем статичные NFT-предметы коллекций
 * без модели и прочие записи этих коллекций. Базовых предметов тут нет.
 */
export function caseNftItems(records: NftGiftRecord[], collections: string[]): ItemTemplate[] {
  const wanted = new Set(collections.map(normalizeCollectionKey).filter(Boolean));
  if (wanted.size === 0) return [];
  const out: ItemTemplate[] = [];
  const seenSlug = new Set<string>();
  const mediaByCol = new Map<string, number>();
  const pushRec = (rec: NftGiftRecord) => {
    if (seenSlug.has(rec.slug)) return;
    seenSlug.add(rec.slug);
    out.push(nftRecordToItem(rec));
  };
  for (const rec of records) {
    const key = normalizeCollectionKey(rec.collection || rec.slug);
    if (!wanted.has(key)) continue;
    if (!rec.imageUrl && !rec.animationUrl) continue;
    const n = mediaByCol.get(key) ?? 0;
    if (n >= 2) continue;
    mediaByCol.set(key, n + 1);
    pushRec(rec);
  }
  for (const item of ITEMS) {
    if (!item.nft) continue;
    const key = normalizeCollectionKey(item.nft.collection);
    if (!wanted.has(key)) continue;
    if ((mediaByCol.get(key) ?? 0) > 0) continue;
    out.push(item);
  }
  const known = staticNftCollections();
  for (const rec of records) {
    const key = normalizeCollectionKey(rec.collection || rec.slug);
    if (!wanted.has(key)) continue;
    if (rec.imageUrl || rec.animationUrl) continue;
    if (known.has(key)) continue;
    pushRec(rec);
  }
  return out;
}

/** Игровые предметы для записей каталога, которых нет в статичном пуле GramLOOT. */
export function dynamicNftItems(records: NftGiftRecord[]): ItemTemplate[] {
  const known = staticNftCollections();
  const seen = new Set<string>();
  const out: ItemTemplate[] = [];
  for (const rec of records) {
    const col = normalizeCollectionKey(rec.collection || rec.slug);
    if (known.has(col) || seen.has(rec.slug)) continue;
    seen.add(rec.slug);
    out.push(nftRecordToItem(rec));
  }
  return out;
}
