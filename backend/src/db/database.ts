import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { config, ensureRuntimeDirs } from '../config.js';

ensureRuntimeDirs();

const database = new DatabaseSync(config.dbPath);
database.exec('PRAGMA journal_mode = WAL;');
database.exec('PRAGMA foreign_keys = ON;');
database.exec('PRAGMA busy_timeout = 5000;');

const statementCache = new Map<string, StatementSync>();

function statement(sql: string): StatementSync {
  let cached = statementCache.get(sql);
  if (!cached) {
    cached = database.prepare(sql);
    statementCache.set(sql, cached);
  }
  return cached;
}

export type SqlValue = string | number | null | Uint8Array;

function normalise(params: unknown[]): SqlValue[] {
  return params.map((value) => {
    if (value === undefined || value === null) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new Error(`SQLite cannot bind non-finite number: ${value}`);
      return Math.trunc(value);
    }
    if (typeof value === 'string' || typeof value === 'bigint') return value.toString();
    if (value instanceof Uint8Array) return value;
    throw new Error(`SQLite cannot bind value of type ${typeof value}`);
  });
}

export function all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T[] {
  return statement(sql).all(...normalise(params)) as T[];
}

export function get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T | undefined {
  return statement(sql).get(...normalise(params)) as T | undefined;
}

export function run(sql: string, ...params: unknown[]): { changes: number; lastInsertRowid: number } {
  const result = statement(sql).run(...normalise(params));
  return {
    changes: Number(result.changes ?? 0),
    lastInsertRowid: Number(result.lastInsertRowid ?? 0),
  };
}

export function exec(sql: string): void {
  database.exec(sql);
}

let txDepth = 0;

/**
 * Synchronous transaction wrapper. Nested calls reuse the outer transaction so a
 * game handler can compose smaller transactional blocks without breaking atomicity.
 */
export function tx<T>(fn: () => T): T {
  if (txDepth > 0) {
    txDepth += 1;
    try {
      return fn();
    } finally {
      txDepth -= 1;
    }
  }

  database.exec('BEGIN IMMEDIATE');
  txDepth = 1;
  try {
    const result = fn();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      database.exec('ROLLBACK');
    } catch {
      /* already rolled back */
    }
    throw error;
  } finally {
    txDepth = 0;
  }
}

export function closeDatabase(): void {
  statementCache.clear();
  database.close();
}

export function resetDatabaseFile(): void {
  closeDatabase();
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${config.dbPath}${suffix}`;
    if (fs.existsSync(file)) fs.rmSync(file);
  }
  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
}
