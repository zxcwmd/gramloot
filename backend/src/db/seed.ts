import fs from 'node:fs';
import { config } from '../config.js';
import { SEED_CASES, SEED_COSMETICS, SEED_ITEMS } from './seed-data.js';
import { DEFAULT_ROCKET, DEFAULT_SLOTS, DEFAULT_UPGRADES } from '../modules/games/defaults.js';

const DEMO_TELEGRAM_ID = 900_000_002;
const OWNER_TELEGRAM_ID = config.ownerIds[0] ?? config.devAdminTelegramId;

function hashToHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function itemId(slug: string): string {
  return `itm_${hashToHex(slug)}${hashToHex(`salt:${slug}`)}`;
}

export async function seedDatabase({ force = false }: { force?: boolean } = {}): Promise<void> {
  if (force) {
    for (const suffix of ['', '-wal', '-shm']) {
      const file = `${config.dbPath}${suffix}`;
      if (fs.existsSync(file)) fs.rmSync(file);
    }
  }

  // Dynamic imports so a --force reset happens before the connection is opened.
  const { applySchema } = await import('./schema.js');
  const { all, get, run, tx } = await import('./database.js');
  const { writeConfig } = await import('../modules/games/config.js');

  applySchema();

  tx(() => {
    for (const item of SEED_ITEMS) {
      run(
        `INSERT INTO items (id, slug, name, collection, rarity, value_coins, source, image_url, description, status)
         VALUES (?, ?, ?, ?, ?, ?, 'GramLOOT original', ?, ?, 'active')
         ON CONFLICT(slug) DO NOTHING`,
        itemId(item.slug),
        item.slug,
        item.name,
        item.collection,
        item.rarity,
        item.value,
        `/art/items/${item.slug}.svg`,
        item.description,
      );
    }

    const itemsBySlug = new Map(
      all<{ id: string; slug: string; value_coins: number }>('SELECT id, slug, value_coins FROM items').map(
        (row) => [row.slug, row],
      ),
    );

    for (const seedCase of SEED_CASES) {
      const caseId = `case_${seedCase.slug}`;
      run(
        `INSERT INTO cases (id, slug, name, description, price_coins, image_url, accent, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(slug) DO UPDATE SET accent = excluded.accent, image_url = excluded.image_url`,
        caseId,
        seedCase.slug,
        seedCase.name,
        seedCase.description,
        seedCase.price,
        `/art/cases/${seedCase.slug}.svg`,
        seedCase.accent,
        seedCase.sortOrder,
      );

      const tuned = tuneCaseEntries(
        seedCase.entries
          .map((entry) => {
            const item = itemsBySlug.get(entry.slug);
            return item ? { id: item.id, weight: entry.weight, value: Number(item.value_coins) } : null;
          })
          .filter((entry): entry is { id: string; weight: number; value: number } => entry !== null),
        seedCase.price * 0.86,
      );

      for (const entry of tuned) {
        run(
          `INSERT INTO case_items (case_id, item_id, weight) VALUES (?, ?, ?)
           ON CONFLICT(case_id, item_id) DO NOTHING`,
          caseId,
          entry.id,
          entry.weight,
        );
      }
    }

    for (const cosmetic of SEED_COSMETICS) {
      run(
        `INSERT INTO cosmetics (id, name, kind, price_gram, preview, description, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1) ON CONFLICT(id) DO NOTHING`,
        cosmetic.id,
        cosmetic.name,
        cosmetic.kind,
        cosmetic.price,
        cosmetic.preview,
        cosmetic.description,
      );
    }

    const owner = get<{ id: string }>('SELECT id FROM users WHERE telegram_id = ?', OWNER_TELEGRAM_ID);
    if (!owner) {
      run(
        `INSERT INTO users (id, telegram_id, username, first_name, last_name, coins, gram, role, photo_url)
         VALUES (?, ?, 'gramloot_owner', 'GramLOOT Owner', 'Admin', 500000, 10000, 'owner', NULL)`,
        'usr_owner',
        OWNER_TELEGRAM_ID,
      );
    }

    const demo = get<{ id: string }>('SELECT id FROM users WHERE telegram_id = ?', DEMO_TELEGRAM_ID);
    if (!demo) {
      run(
        `INSERT INTO users (id, telegram_id, username, first_name, last_name, coins, gram, role)
         VALUES ('usr_demo', ?, 'loot_hunter', 'Алексей', 'Коллекционер', 250000, 2500, 'user')`,
        DEMO_TELEGRAM_ID,
      );

      const demoItems = ['toy-bear', 'neon-heart', 'jelly-bunny', 'nail-bracelet', 'magic-potion', 'pixel-crown', 'plush-pepe'];
      for (const [index, slug] of demoItems.entries()) {
        const item = itemsBySlug.get(slug);
        if (!item) continue;
        run(
          `INSERT INTO user_items (id, user_id, item_id, source, acquired_at)
           VALUES (?, 'usr_demo', ?, 'seed', datetime('now', ?))`,
          `ui_demo_${index}`,
          item.id,
          `-${index + 1} days`,
        );
      }

      run(
        `INSERT INTO ledger (id, user_id, currency, delta, balance_after, type, note)
         VALUES ('led_seed_demo', 'usr_demo', 'coins', 250000, 250000, 'seed_grant', 'Стартовый баланс демо-аккаунта')`,
      );
      run(
        `INSERT INTO ledger (id, user_id, currency, delta, balance_after, type, note)
         VALUES ('led_seed_demo_gram', 'usr_demo', 'gram', 2500, 2500, 'seed_grant', 'Стартовый Gram демо-аккаунта')`,
      );
    }

    const defaults: Array<[string, unknown]> = [
      ['slots', DEFAULT_SLOTS],
      ['upgrades', DEFAULT_UPGRADES],
      ['rocket', DEFAULT_ROCKET],
      ['cases', { enabled: true }],
    ];
    for (const [key, value] of defaults) {
      if (!get('SELECT 1 AS exists_flag FROM game_configs WHERE key = ?', key)) {
        writeConfig(key as 'slots' | 'upgrades' | 'rocket' | 'cases', value);
      }
    }

    run(
      `INSERT INTO settings (key, value) VALUES ('schema_version', '1')
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    );
  });

  console.log(`[seed] готово. База: ${config.dbPath}`);
  console.log(`[seed] Владелец (demo admin) telegram_id = ${OWNER_TELEGRAM_ID}`);
  console.log(`[seed] Демо-игрок telegram_id = ${DEMO_TELEGRAM_ID}`);
}

/**
 * Подгоняет веса предметов так, чтобы математическое ожидание кейса
 * было ≈ 86% от его стоимости (прозрачная и стабильная экономика).
 */
export function tuneCaseEntries<T extends { weight: number; value: number }>(
  entries: T[],
  targetEv: number,
): T[] {
  if (entries.length === 0) return entries;
  let factor = 1;
  let best = entries.map((entry) => ({ ...entry }));
  let bestDiff = Number.POSITIVE_INFINITY;

  for (let iteration = 0; iteration < 80; iteration += 1) {
    const candidate = entries.map((entry) => ({
      ...entry,
      weight: entry.value > targetEv ? Math.max(1, Math.round(entry.weight * factor)) : entry.weight,
    }));
    const total = candidate.reduce((sum, entry) => sum + entry.weight, 0);
    const ev = candidate.reduce((sum, entry) => sum + (entry.weight / total) * entry.value, 0);
    const diff = Math.abs(ev - targetEv);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = candidate;
    }
    if (diff / targetEv < 0.01) break;
    factor *= ev > targetEv ? 0.82 : 1.18;
    factor = Math.min(5e4, Math.max(1e-4, factor));
  }

  return best;
}

const isDirectRun = process.argv[1]?.includes('seed');
if (isDirectRun) {
  seedDatabase({ force: process.argv.includes('--force') })
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('[seed] ошибка:', error);
      process.exit(1);
    });
}
