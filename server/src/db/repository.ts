import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AuditDraft, AuditEntry, CatalogQuery, NftGiftRecord, SyncErrorRecord, ErrorDraft } from '../types.js';

export interface GiftStore {
  driver: 'sqlite' | 'postgres' | 'json';
  init(): Promise<void>;
  close(): Promise<void>;
  count(): Promise<number>;
  upsertGift(rec: NftGiftRecord): Promise<NftGiftRecord>;
  getBySlug(slug: string): Promise<NftGiftRecord | null>;
  getById(id: string): Promise<NftGiftRecord | null>;
  list(q: CatalogQuery): Promise<{ items: NftGiftRecord[]; total: number }>;
  collections(): Promise<string[]>;
  addError(e: ErrorDraft): Promise<SyncErrorRecord>;
  listErrors(limit?: number): Promise<SyncErrorRecord[]>;
  deleteGift(slugOrId: string): Promise<NftGiftRecord | null>;
  addAudit(e: AuditDraft): Promise<AuditEntry>;
  listAudit(limit?: number): Promise<AuditEntry[]>;
  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string): Promise<void>;
  getCaseCollections(): Promise<Record<string, string[]>>;
  setCaseCollections(map: Record<string, string[]>): Promise<void>;
  /** Импорт ранее сохранённого каталога (assets/catalog.json), если база пуста */
  seedIfEmpty(records: NftGiftRecord[]): Promise<number>;
}

const uid = () => crypto.randomUUID();

function sortRecords(items: NftGiftRecord[], q: CatalogQuery): NftGiftRecord[] {
  const dir = q.order === 'asc' ? 1 : -1;
  const rarityRank: Record<string, number> = { common: 0, rare: 1, epic: 2, legendary: 3, mythic: 4 };
  const arr = [...items];
  switch (q.sort) {
    case 'name':
      arr.sort((a, b) => a.name.localeCompare(b.name) * dir);
      break;
    case 'stars':
      arr.sort((a, b) => ((a.stars ?? 0) - (b.stars ?? 0)) * dir);
      break;
    case 'updated':
      arr.sort((a, b) => (a.updatedAt - b.updatedAt) * dir);
      break;
    case 'rarity':
    default:
      arr.sort((a, b) => {
        const byRarity = (rarityRank[a.rarity] ?? 0) - (rarityRank[b.rarity] ?? 0);
        if (byRarity !== 0) return byRarity * dir;
        // внутри редкости: точная permille — чем меньше, тем реже
        const pa = a.rarityPermille ?? 1000;
        const pb = b.rarityPermille ?? 1000;
        return (pa - pb) * dir;
      });
  }
  return arr;
}

function filterRecords(items: NftGiftRecord[], q: CatalogQuery): NftGiftRecord[] {
  const search = (q.search || '').trim().toLowerCase();
  return items.filter((r) => {
    if (q.collection && r.collection.toLowerCase() !== q.collection.toLowerCase()) return false;
    if (q.rarity && r.rarity !== q.rarity) return false;
    if (search) {
      const hay = `${r.name} ${r.modelName ?? ''} ${r.collection} ${r.slug} ${r.pattern ?? ''}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* JSON-фолбэк (если недоступны ни SQLite, ни PostgreSQL)              */
/* ------------------------------------------------------------------ */

interface JsonDb {
  gifts: NftGiftRecord[];
  errors: SyncErrorRecord[];
  audit: AuditEntry[];
  meta: Record<string, string>;
  caseCollections: Record<string, string[]>;
}

class JsonStore implements GiftStore {
  driver = 'json' as const;
  private db: JsonDb = { gifts: [], errors: [], audit: [], meta: {}, caseCollections: {} };
  constructor(private file: string) {}
  async init() {
    try {
      if (fs.existsSync(this.file)) {
        const raw = JSON.parse(fs.readFileSync(this.file, 'utf8')) as Partial<JsonDb>;
        this.db = {
          gifts: Array.isArray(raw.gifts) ? raw.gifts : [],
          errors: Array.isArray(raw.errors) ? raw.errors : [],
          audit: Array.isArray(raw.audit) ? raw.audit : [],
          meta: raw.meta ?? {},
          caseCollections: raw.caseCollections ?? {},
        };
      }
    } catch {
      this.db = { gifts: [], errors: [], audit: [], meta: {}, caseCollections: {} };
    }
  }
  private persist() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.db, null, 2));
    } catch {
      /* ignore */
    }
  }
  async close() {}
  async count() { return this.db.gifts.length; }
  async upsertGift(rec: NftGiftRecord) {
    const i = this.db.gifts.findIndex((g) => g.slug === rec.slug || g.id === rec.id);
    const next = { ...rec, updatedAt: Date.now() };
    if (i >= 0) this.db.gifts[i] = next; else this.db.gifts.push(next);
    this.persist();
    return next;
  }
  async getBySlug(slug: string) { return this.db.gifts.find((g) => g.slug === slug) ?? null; }
  async getById(id: string) { return this.db.gifts.find((g) => g.id === id) ?? null; }
  async list(q: CatalogQuery) {
    const filtered = sortRecords(filterRecords(this.db.gifts, q), q);
    const offset = q.offset ?? 0;
    const limit = q.limit ?? 200;
    return { items: filtered.slice(offset, offset + limit), total: filtered.length };
  }
  async collections() { return [...new Set(this.db.gifts.map((g) => g.collection))].sort(); }
  async addError(e: ErrorDraft) {
    const rec: SyncErrorRecord = { id: uid(), at: e.at ?? Date.now(), scope: e.scope, message: e.message, slug: e.slug ?? null, giftId: e.giftId ?? null };
    this.db.errors.unshift(rec);
    this.db.errors = this.db.errors.slice(0, 500);
    this.persist();
    return rec;
  }
  async listErrors(limit = 100) { return this.db.errors.slice(0, limit); }
  async deleteGift(slugOrId: string) {
    const i = this.db.gifts.findIndex((g) => g.slug === slugOrId || g.id === slugOrId);
    if (i < 0) return null;
    const [removed] = this.db.gifts.splice(i, 1);
    this.persist();
    return removed;
  }
  async addAudit(e: AuditDraft) {
    const rec: AuditEntry = { id: uid(), at: e.at ?? Date.now(), actor: e.actor, action: e.action, target: e.target ?? null, details: e.details ?? null };
    this.db.audit.unshift(rec);
    this.db.audit = this.db.audit.slice(0, 1000);
    this.persist();
    return rec;
  }
  async listAudit(limit = 100) { return this.db.audit.slice(0, limit); }

  async getMeta(key: string) { return this.db.meta[key] ?? null; }
  async setMeta(key: string, value: string) { this.db.meta[key] = value; this.persist(); }
  async getCaseCollections() { return this.db.caseCollections; }
  async setCaseCollections(map: Record<string, string[]>) { this.db.caseCollections = map; this.persist(); }
  async seedIfEmpty(records: NftGiftRecord[]) {
    if (this.db.gifts.length > 0) return 0;
    this.db.gifts = records;
    this.persist();
    return records.length;
  }
}

/* ------------------------------------------------------------------ */
/* SQLite на встроенном node:sqlite (Node >= 22)                       */
/* ------------------------------------------------------------------ */

class SqliteStore implements GiftStore {
  driver = 'sqlite' as const;
  private db: any;
  constructor(private file: string) {}
  async init() {
    const mod: any = await import('node:sqlite');
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    this.db = new mod.DatabaseSync(this.file);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS gifts (
        slug TEXT PRIMARY KEY,
        id TEXT NOT NULL,
        collection TEXT NOT NULL,
        rarity TEXT NOT NULL,
        stars INTEGER,
        updated_at INTEGER NOT NULL,
        data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_gifts_collection ON gifts(collection);
      CREATE TABLE IF NOT EXISTS sync_errors (
        id TEXT PRIMARY KEY, at INTEGER NOT NULL, scope TEXT NOT NULL,
        message TEXT NOT NULL, slug TEXT, gift_id TEXT
      );
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS case_collections (case_id TEXT PRIMARY KEY, collections TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS audit_log (id TEXT PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT, details TEXT);
    `);
  }
  async close() { try { this.db?.close(); } catch { /* noop */ } }
  async count() { return (this.db.prepare('SELECT COUNT(*) AS c FROM gifts').get() as any).c as number; }
  async upsertGift(rec: NftGiftRecord) {
    const next = { ...rec, updatedAt: Date.now() };
    this.db.prepare(`
      INSERT INTO gifts (slug, id, collection, rarity, stars, updated_at, data)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET id=excluded.id, collection=excluded.collection,
        rarity=excluded.rarity, stars=excluded.stars, updated_at=excluded.updated_at, data=excluded.data
    `).run(next.slug, next.id, next.collection, next.rarity, next.stars, next.updatedAt, JSON.stringify(next));
    return next;
  }
  async getBySlug(slug: string) {
    const row = this.db.prepare('SELECT data FROM gifts WHERE slug = ?').get(slug) as any;
    return row ? (JSON.parse(row.data) as NftGiftRecord) : null;
  }
  async getById(id: string) {
    const row = this.db.prepare('SELECT data FROM gifts WHERE id = ?').get(id) as any;
    return row ? (JSON.parse(row.data) as NftGiftRecord) : null;
  }
  async list(q: CatalogQuery) {
    const where: string[] = [];
    const args: any[] = [];
    if (q.collection) { where.push('LOWER(collection) = LOWER(?)'); args.push(q.collection); }
    if (q.rarity) { where.push('rarity = ?'); args.push(q.rarity); }
    if (q.search) {
      where.push('(LOWER(data) LIKE ?)');
      args.push(`%${q.search.trim().toLowerCase()}%`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (this.db.prepare(`SELECT COUNT(*) AS c FROM gifts ${whereSql}`).get(...args) as any).c as number;
    const all = (this.db.prepare(`SELECT data FROM gifts ${whereSql}`).all(...args) as any[])
      .map((r) => JSON.parse(r.data) as NftGiftRecord);
    const sorted = sortRecords(all, q);
    const offset = q.offset ?? 0;
    const limit = q.limit ?? 200;
    return { items: sorted.slice(offset, offset + limit), total };
  }
  async collections() {
    return (this.db.prepare('SELECT DISTINCT collection FROM gifts ORDER BY collection').all() as any[])
      .map((r) => r.collection as string);
  }
  async addError(e: ErrorDraft) {
    const rec: SyncErrorRecord = { id: uid(), at: e.at ?? Date.now(), scope: e.scope, message: e.message, slug: e.slug ?? null, giftId: e.giftId ?? null };
    this.db.prepare('INSERT INTO sync_errors (id, at, scope, message, slug, gift_id) VALUES (?,?,?,?,?,?)')
      .run(rec.id, rec.at, rec.scope, rec.message, rec.slug, rec.giftId);
    return rec;
  }
  async listErrors(limit = 100) {
    return (this.db.prepare('SELECT * FROM sync_errors ORDER BY at DESC LIMIT ?').all(limit) as any[]).map((r) => ({
      id: r.id, at: r.at, scope: r.scope, message: r.message, slug: r.slug ?? null, giftId: r.gift_id ?? null,
    }));
  }
  async deleteGift(slugOrId: string) {
    const row = this.db.prepare('SELECT slug, data FROM gifts WHERE slug = ? OR id = ?').get(slugOrId, slugOrId) as any;
    if (!row) return null;
    this.db.prepare('DELETE FROM gifts WHERE slug = ?').run(row.slug);
    return JSON.parse(row.data) as NftGiftRecord;
  }
  async addAudit(e: AuditDraft) {
    const rec: AuditEntry = { id: uid(), at: e.at ?? Date.now(), actor: e.actor, action: e.action, target: e.target ?? null, details: e.details ?? null };
    this.db.prepare('INSERT INTO audit_log (id, at, actor, action, target, details) VALUES (?,?,?,?,?,?)')
      .run(rec.id, rec.at, rec.actor, rec.action, rec.target, rec.details);
    return rec;
  }
  async listAudit(limit = 100) {
    return (this.db.prepare('SELECT * FROM audit_log ORDER BY at DESC LIMIT ?').all(limit) as any[]).map((r) => ({
      id: r.id, at: r.at, actor: r.actor, action: r.action, target: r.target ?? null, details: r.details ?? null,
    }));
  }

  async getMeta(key: string) {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as any;
    return row?.value ?? null;
  }
  async setMeta(key: string, value: string) {
    this.db.prepare('INSERT INTO meta (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  }
  async getCaseCollections() {
    const rows = this.db.prepare('SELECT case_id, collections FROM case_collections').all() as any[];
    const out: Record<string, string[]> = {};
    for (const r of rows) { try { out[r.case_id] = JSON.parse(r.collections); } catch { out[r.case_id] = []; } }
    return out;
  }
  async setCaseCollections(map: Record<string, string[]>) {
    this.db.exec('DELETE FROM case_collections');
    const stmt = this.db.prepare('INSERT INTO case_collections (case_id, collections) VALUES (?,?)');
    for (const [k, v] of Object.entries(map)) stmt.run(k, JSON.stringify(v));
  }
  async seedIfEmpty(records: NftGiftRecord[]) {
    if ((await this.count()) > 0) return 0;
    for (const r of records) await this.upsertGift(r);
    return records.length;
  }
}

/* ------------------------------------------------------------------ */
/* PostgreSQL (production): та же схема, JSONB для записи              */
/* ------------------------------------------------------------------ */

class PgStore implements GiftStore {
  driver = 'postgres' as const;
  private pool: any;
  constructor(private databaseUrl: string) {}
  async init() {
    const pg: any = await import('pg');
    this.pool = new pg.Pool({ connectionString: this.databaseUrl, max: 10 });
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS gifts (
        slug TEXT PRIMARY KEY, id TEXT NOT NULL, collection TEXT NOT NULL,
        rarity TEXT NOT NULL, stars INTEGER, updated_at BIGINT NOT NULL, data JSONB NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_gifts_collection ON gifts(collection);
      CREATE TABLE IF NOT EXISTS sync_errors (
        id TEXT PRIMARY KEY, at BIGINT NOT NULL, scope TEXT NOT NULL,
        message TEXT NOT NULL, slug TEXT, gift_id TEXT
      );
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS case_collections (case_id TEXT PRIMARY KEY, collections TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS audit_log (id TEXT PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT, details TEXT);
    `);
  }
  async close() { try { await this.pool?.end(); } catch { /* noop */ } }
  async count() { const r = await this.pool.query('SELECT COUNT(*)::int AS c FROM gifts'); return r.rows[0].c as number; }
  async upsertGift(rec: NftGiftRecord) {
    const next = { ...rec, updatedAt: Date.now() };
    await this.pool.query(`
      INSERT INTO gifts (slug, id, collection, rarity, stars, updated_at, data)
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)
      ON CONFLICT (slug) DO UPDATE SET id=EXCLUDED.id, collection=EXCLUDED.collection,
        rarity=EXCLUDED.rarity, stars=EXCLUDED.stars, updated_at=EXCLUDED.updated_at, data=EXCLUDED.data
    `, [next.slug, next.id, next.collection, next.rarity, next.stars, next.updatedAt, JSON.stringify(next)]);
    return next;
  }
  async getBySlug(slug: string) {
    const r = await this.pool.query('SELECT data FROM gifts WHERE slug = $1', [slug]);
    return r.rows[0] ? (r.rows[0].data as NftGiftRecord) : null;
  }
  async getById(id: string) {
    const r = await this.pool.query('SELECT data FROM gifts WHERE id = $1', [id]);
    return r.rows[0] ? (r.rows[0].data as NftGiftRecord) : null;
  }
  async list(q: CatalogQuery) {
    const where: string[] = [];
    const args: any[] = [];
    if (q.collection) { args.push(q.collection); where.push(`LOWER(collection) = LOWER($${args.length})`); }
    if (q.rarity) { args.push(q.rarity); where.push(`rarity = $${args.length}`); }
    if (q.search) { args.push(`%${q.search.trim().toLowerCase()}%`); where.push(`LOWER(data::text) LIKE $${args.length}`); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const totalR = await this.pool.query(`SELECT COUNT(*)::int AS c FROM gifts ${whereSql}`, args);
    const r = await this.pool.query(`SELECT data FROM gifts ${whereSql}`, args);
    const all = r.rows.map((x: any) => x.data as NftGiftRecord);
    const sorted = sortRecords(all, q);
    const offset = q.offset ?? 0;
    const limit = q.limit ?? 200;
    return { items: sorted.slice(offset, offset + limit), total: totalR.rows[0].c as number };
  }
  async collections() {
    const r = await this.pool.query('SELECT DISTINCT collection FROM gifts ORDER BY collection');
    return r.rows.map((x: any) => x.collection as string);
  }
  async addError(e: ErrorDraft) {
    const rec: SyncErrorRecord = { id: uid(), at: e.at ?? Date.now(), scope: e.scope, message: e.message, slug: e.slug ?? null, giftId: e.giftId ?? null };
    await this.pool.query('INSERT INTO sync_errors (id, at, scope, message, slug, gift_id) VALUES ($1,$2,$3,$4,$5,$6)',
      [rec.id, rec.at, rec.scope, rec.message, rec.slug, rec.giftId]);
    return rec;
  }
  async listErrors(limit = 100) {
    const r = await this.pool.query('SELECT * FROM sync_errors ORDER BY at DESC LIMIT $1', [limit]);
    return r.rows.map((x: any) => ({ id: x.id, at: Number(x.at), scope: x.scope, message: x.message, slug: x.slug ?? null, giftId: x.gift_id ?? null }));
  }
  async deleteGift(slugOrId: string) {
    const found = await this.pool.query('SELECT slug, data FROM gifts WHERE slug = $1 OR id = $1', [slugOrId]);
    if (!found.rows[0]) return null;
    await this.pool.query('DELETE FROM gifts WHERE slug = $1', [found.rows[0].slug]);
    return found.rows[0].data as NftGiftRecord;
  }
  async addAudit(e: AuditDraft) {
    const rec: AuditEntry = { id: uid(), at: e.at ?? Date.now(), actor: e.actor, action: e.action, target: e.target ?? null, details: e.details ?? null };
    await this.pool.query('INSERT INTO audit_log (id, at, actor, action, target, details) VALUES ($1,$2,$3,$4,$5,$6)',
      [rec.id, rec.at, rec.actor, rec.action, rec.target, rec.details]);
    return rec;
  }
  async listAudit(limit = 100) {
    const r = await this.pool.query('SELECT * FROM audit_log ORDER BY at DESC LIMIT $1', [limit]);
    return r.rows.map((x: any) => ({ id: x.id, at: Number(x.at), actor: x.actor, action: x.action, target: x.target ?? null, details: x.details ?? null }));
  }

  async getMeta(key: string) {
    const r = await this.pool.query('SELECT value FROM meta WHERE key = $1', [key]);
    return r.rows[0]?.value ?? null;
  }
  async setMeta(key: string, value: string) {
    await this.pool.query('INSERT INTO meta (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [key, value]);
  }
  async getCaseCollections() {
    const r = await this.pool.query('SELECT case_id, collections FROM case_collections');
    const out: Record<string, string[]> = {};
    for (const row of r.rows) { try { out[row.case_id] = JSON.parse(row.collections); } catch { out[row.case_id] = []; } }
    return out;
  }
  async setCaseCollections(map: Record<string, string[]>) {
    await this.pool.query('DELETE FROM case_collections');
    for (const [k, v] of Object.entries(map)) {
      await this.pool.query('INSERT INTO case_collections (case_id, collections) VALUES ($1,$2)', [k, JSON.stringify(v)]);
    }
  }
  async seedIfEmpty(records: NftGiftRecord[]) {
    if ((await this.count()) > 0) return 0;
    for (const r of records) await this.upsertGift(r);
    return records.length;
  }
}

export async function createGiftStore(opts: {
  databaseUrl: string;
  sqlitePath: string;
  assetsDir: string;
}): Promise<GiftStore> {
  if (opts.databaseUrl) {
    const pg = new PgStore(opts.databaseUrl);
    await pg.init();
    return pg;
  }
  try {
    const sqlite = new SqliteStore(opts.sqlitePath);
    await sqlite.init();
    return sqlite;
  } catch (err) {
    console.warn('[db] node:sqlite недоступен, переключаемся на JSON-хранилище:', err instanceof Error ? err.message : err);
    const json = new JsonStore(path.join(opts.assetsDir, 'catalog.json'));
    await json.init();
    return json;
  }
}
