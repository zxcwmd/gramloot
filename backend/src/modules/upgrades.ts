import { all, get, run, tx } from '../db/database.js';
import { ApiError } from '../lib/errors.js';
import { randFloat } from '../lib/crypto.js';
import type { ItemDto, UpgradeConfig } from '../types.js';
import type { ItemRow } from './mappers.js';
import { toItemDto } from './mappers.js';
import { readConfig } from './games/config.js';
import { addItemToInventory, consumeUserItem, getOwnedItem } from './inventory.js';

export interface UpgradeTarget {
  item: ItemDto;
  chancePercent: number;
  potentialValue: number;
}

export interface UpgradePreview {
  source: { inventoryId: string; item: ItemDto };
  targets: UpgradeTarget[];
  config: UpgradeConfig;
}

export interface UpgradeResult {
  roundId: string;
  success: boolean;
  chancePercent: number;
  roll: number;
  sourceItem: ItemDto;
  targetItem: ItemDto;
  inventoryId: string | null;
  replayed: boolean;
}

export function chancePercent(sourceValue: number, targetValue: number, config: UpgradeConfig): number {
  if (targetValue <= 0 || sourceValue <= 0) return 0;
  const raw = (sourceValue / targetValue) * (1 - config.edgePercent / 100) * 100;
  return Number(Math.min(config.maxChancePercent, Math.max(config.minChancePercent, raw)).toFixed(2));
}

export function buildPreview(userId: string, inventoryId: string): UpgradePreview {
  const owned = getOwnedItem(userId, inventoryId);
  if (!owned) throw ApiError.notFound('Предмет не найден в инвентаре');

  const config = readConfig<UpgradeConfig>('upgrades');
  const rows = all<ItemRow>(`SELECT * FROM items WHERE status = 'active' ORDER BY value_coins ASC`);

  const targets = rows
    .filter((row) => row.id !== owned.item.id)
    .map((row) => {
      const item = toItemDto(row);
      return {
        item,
        chancePercent: chancePercent(owned.item.valueCoins, item.valueCoins, config),
        potentialValue: item.valueCoins,
      };
    })
    .sort((a, b) => b.chancePercent - a.chancePercent);

  return {
    source: { inventoryId: owned.userItemId, item: owned.item },
    targets,
    config,
  };
}

export function getUpgradeConfig(): UpgradeConfig {
  return readConfig<UpgradeConfig>('upgrades');
}

export function attemptUpgrade(
  userId: string,
  inventoryId: string,
  targetItemId: string,
  idempotencyKey: string,
): UpgradeResult {
  const key = idempotencyKey.trim();
  if (!key || key.length > 120) throw ApiError.badRequest('Некорректный idempotencyKey');

  const previous = get<{ result: string }>(
    "SELECT result FROM rounds WHERE user_id = ? AND idempotency_key = ? AND game = 'upgrade'",
    userId,
    key,
  );
  if (previous) {
    return { ...(JSON.parse(previous.result) as Omit<UpgradeResult, 'replayed'>), replayed: true };
  }

  const config = readConfig<UpgradeConfig>('upgrades');
  if (!config.enabled) throw ApiError.forbidden('Апгрейды временно отключены администратором');

  return tx(() => {
    const owned = getOwnedItem(userId, inventoryId);
    if (!owned) throw ApiError.notFound('Исходный предмет не найден в инвентаре');

    const targetRow = get<ItemRow>("SELECT * FROM items WHERE id = ? AND status = 'active'", targetItemId);
    if (!targetRow) throw ApiError.notFound('Целевой предмет не найден');
    if (targetRow.id === owned.item.id) throw ApiError.badRequest('Нельзя улучшить предмет сам в себя');

    const chance = chancePercent(owned.item.valueCoins, targetRow.value_coins, config);
    const roll = Number((randFloat() * 100).toFixed(4));
    const success = roll < chance;

    consumeUserItem(userId, inventoryId, success ? 'upgrade_success' : 'upgrade_failed');

    let inventoryIdResult: string | null = null;
    if (success) {
      inventoryIdResult = addItemToInventory(userId, targetRow.id, 'upgrade');
    }

    const result = {
      roundId: key,
      success,
      chancePercent: chance,
      roll,
      sourceItem: owned.item,
      targetItem: toItemDto(targetRow),
      inventoryId: inventoryIdResult,
    };

    run(
      `INSERT INTO rounds (id, user_id, game, idempotency_key, bet, payout, result)
       VALUES (?, ?, 'upgrade', ?, ?, ?, ?)`,
      key,
      userId,
      key,
      owned.item.valueCoins,
      success ? targetRow.value_coins : 0,
      JSON.stringify(result),
    );

    return { ...result, replayed: false };
  });
}
