import { all, get, run, tx } from '../db/database.js';
import { ApiError } from '../lib/errors.js';
import { randomToken, weightedIndex } from '../lib/crypto.js';
import type { CaseDto, CaseItemDto, ItemDto } from '../types.js';
import type { CaseRow, ItemRow } from './mappers.js';
import { toCaseDto, toItemDto } from './mappers.js';
import { changeBalance, getBalance } from './economy.js';
import { addItemToInventory } from './inventory.js';
import { readConfig } from './games/config.js';

const STRIP_LENGTH = 44;
const WINNER_INDEX = 36;

interface CaseContentRow extends ItemRow {
  weight: number;
}

export function getCaseContents(caseId: string): CaseItemDto[] {
  const rows = all<CaseContentRow>(
    `SELECT i.*, ci.weight FROM case_items ci JOIN items i ON i.id = ci.item_id
     WHERE ci.case_id = ? AND i.status = 'active' ORDER BY ci.weight DESC`,
    caseId,
  );
  const total = rows.reduce((sum, row) => sum + Number(row.weight), 0) || 1;
  return rows.map((row) => ({
    item: toItemDto(row),
    weight: Number(row.weight),
    chance: Number(((Number(row.weight) / total) * 100).toFixed(4)),
  }));
}

function buildCase(row: CaseRow, withContents: boolean): CaseDto {
  return toCaseDto(row, getCaseContents(row.id), withContents);
}

export function listCases(): CaseDto[] {
  const rows = all<CaseRow>(
    `SELECT * FROM cases WHERE is_active = 1 ORDER BY sort_order ASC, price_coins ASC`,
  );
  return rows.map((row) => buildCase(row, false));
}

export function listAllCases(): CaseDto[] {
  const rows = all<CaseRow>('SELECT * FROM cases ORDER BY sort_order ASC, id ASC');
  return rows.map((row) => buildCase(row, true));
}

export function getCase(idOrSlug: string): CaseDto {
  const row = get<CaseRow>('SELECT * FROM cases WHERE id = ? OR slug = ?', idOrSlug, idOrSlug);
  if (!row) throw ApiError.notFound('Кейс не найден');
  return buildCase(row, true);
}

export interface OpenCaseResult {
  roundId: string;
  caseId: string;
  caseName: string;
  item: ItemDto;
  inventoryId: string;
  strip: ItemDto[];
  winnerIndex: number;
  price: number;
  balance: number;
  replayed: boolean;
}

interface StoredCaseRound {
  caseId: string;
  caseName: string;
  item: ItemDto;
  inventoryId: string;
  strip: ItemDto[];
  winnerIndex: number;
  price: number;
}

export function openCase(userId: string, caseIdOrSlug: string, idempotencyKey: string): OpenCaseResult {
  const key = idempotencyKey.trim();
  if (!key || key.length > 120) throw ApiError.badRequest('Некорректный idempotencyKey');

  const previous = get<{ result: string }>(
    'SELECT result FROM rounds WHERE user_id = ? AND idempotency_key = ? AND game = ?',
    userId,
    key,
    'case',
  );
  if (previous) {
    const stored = JSON.parse(previous.result) as StoredCaseRound;
    return { ...stored, roundId: key, balance: getBalance(userId).coins, replayed: true };
  }

  const caseConfig = readConfig<{ enabled: boolean }>('cases');
  if (!caseConfig.enabled) throw ApiError.forbidden('Открытие кейсов временно отключено администратором');

  return tx(() => {
    const row = get<CaseRow>(
      'SELECT * FROM cases WHERE (id = ? OR slug = ?) AND is_active = 1',
      caseIdOrSlug,
      caseIdOrSlug,
    );
    if (!row) throw ApiError.notFound('Кейс не найден или отключён');

    const contents = getCaseContents(row.id);
    if (contents.length === 0) throw ApiError.conflict('В кейсе нет предметов — обратитесь к администратору');

    const roundId = key;
    const price = Number(row.price_coins);

    changeBalance({
      userId,
      currency: 'coins',
      delta: -price,
      type: 'case_open',
      refId: roundId,
      note: `Открытие кейса «${row.name}»`,
    });

    const winner = contents[weightedIndex(contents.map((entry) => entry.weight))];
    const inventoryId = addItemToInventory(userId, winner.item.id, `case:${row.slug}`);

    const strip: ItemDto[] = [];
    for (let index = 0; index < STRIP_LENGTH; index += 1) {
      if (index === WINNER_INDEX) {
        strip.push(winner.item);
      } else {
        strip.push(contents[weightedIndex(contents.map((entry) => entry.weight))].item);
      }
    }

    const stored: StoredCaseRound = {
      caseId: row.id,
      caseName: row.name,
      item: winner.item,
      inventoryId,
      strip,
      winnerIndex: WINNER_INDEX,
      price,
    };

    run(
      `INSERT INTO rounds (id, user_id, game, idempotency_key, bet, payout, result)
       VALUES (?, ?, 'case', ?, ?, ?, ?)`,
      roundId,
      userId,
      key,
      price,
      winner.item.valueCoins,
      JSON.stringify(stored),
    );

    run(
      `INSERT INTO ledger (id, user_id, currency, delta, balance_after, type, ref_id, note)
       VALUES (?, ?, 'coins', 0, (SELECT coins FROM users WHERE id = ?), 'case_drop', ?, ?)`,
      `led_${randomToken(8)}`,
      userId,
      userId,
      inventoryId,
      `Получен предмет «${winner.item.name}» (${row.name})`,
    );

    return {
      roundId,
      ...stored,
      balance: getBalance(userId).coins,
      replayed: false,
    };
  });
}

export function recentCaseDrops(limit = 12): Array<{ item: ItemDto; userName: string; caseName: string; at: string }> {
  const rows = all<{ name: string; first_name: string; username: string | null; created_at: string; result: string }>(
    `SELECT u.first_name, u.username, r.created_at, r.result, i.name
     FROM rounds r
     JOIN users u ON u.id = r.user_id
     JOIN items i ON i.id = json_extract(r.result, '$.item.id')
     WHERE r.game = 'case'
     ORDER BY r.created_at DESC, r.rowid DESC LIMIT ?`,
    Math.min(Math.max(1, limit), 50),
  );

  return rows.map((row) => ({
    item: JSON.parse(row.result).item as ItemDto,
    userName: row.username ? `@${row.username}` : row.first_name,
    caseName: (JSON.parse(row.result) as StoredCaseRound).caseName,
    at: row.created_at,
  }));
}
