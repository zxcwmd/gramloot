import fs from 'node:fs';
import path from 'node:path';

/**
 * Тестовая база живёт отдельно от рабочей: DB_PATH задаётся в vitest.config.ts,
 * а файлы удаляются до первого импорта backend-модулей.
 */
const dbPath = process.env.DB_PATH ?? 'backend/storage/test/vitest.db';
for (const suffix of ['', '-wal', '-shm']) {
  fs.rmSync(`${dbPath}${suffix}`, { force: true });
}
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
