import { all, get, run, tx } from '../../db/database.js';
import type { SlotsConfig, SlotsSymbol } from '../../types.js';
import { DEFAULT_CONFIGS, withChances } from './defaults.js';

export { DEFAULT_CONFIGS, withChances, rocketMultiplierAt } from './defaults.js';
type ConfigKey = 'slots' | 'upgrades' | 'rocket' | 'cases';

export function readConfig<T>(key: ConfigKey): T {
  const defaults = DEFAULT_CONFIGS[key] as T;
  const row = get<{ value: string }>('SELECT value FROM game_configs WHERE key = ?', key);
  if (!row) return defaults;
  try {
    return { ...(defaults as object), ...(JSON.parse(row.value) as object) } as T;
  } catch {
    return defaults;
  }
}

export function writeConfig(key: ConfigKey, value: unknown): void {
  tx(() => {
    run(
      `INSERT INTO game_configs (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
      key,
      JSON.stringify(value),
    );
  });
}

export function allConfigs(): Record<ConfigKey, unknown> {
  const rows = all<{ key: ConfigKey; value: string }>('SELECT key, value FROM game_configs');
  const result: Record<ConfigKey, unknown> = { ...DEFAULT_CONFIGS };
  for (const row of rows) {
    try {
      result[row.key] = {
        ...(DEFAULT_CONFIGS[row.key] as object),
        ...(JSON.parse(row.value) as object),
      };
    } catch {
      /* keep default */
    }
  }
  return result;
}

export function slotsWithChances(): SlotsConfig {
  const slots = readConfig<SlotsConfig>('slots');
  return { ...slots, symbols: withChances(slots.symbols as SlotsSymbol[]) };
}
