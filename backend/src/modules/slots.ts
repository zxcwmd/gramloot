import { get, run, tx } from '../db/database.js';
import { ApiError } from '../lib/errors.js';
import { weightedIndex } from '../lib/crypto.js';
import type { SlotsConfig, SlotsSymbol } from '../types.js';
import { changeBalance, getBalance } from './economy.js';
import { readConfig, slotsWithChances } from './games/config.js';

export interface SpinResult {
  roundId: string;
  symbols: [string, string, string];
  symbolDetails: [SlotsSymbol, SlotsSymbol, SlotsSymbol];
  bet: number;
  multiplier: number;
  payout: number;
  winPositions: number[];
  balance: number;
  replayed: boolean;
}

export function getSlotsPublicConfig(): SlotsConfig & { theoreticalRtpPercent: number } {
  const config = slotsWithChances();
  return { ...config, theoreticalRtpPercent: rtp(config.symbols) };
}

function rtp(symbols: SlotsSymbol[]): number {
  const total = symbols.reduce((sum, symbol) => sum + Math.max(1, symbol.weight), 0);
  let value = 0;
  for (const symbol of symbols) {
    const p = Math.max(1, symbol.weight) / total;
    value += p ** 3 * symbol.payoutThree + 3 * p ** 2 * (1 - p) * symbol.payoutTwo;
  }
  return Number((value * 100).toFixed(2));
}

function drawSymbols(symbols: SlotsSymbol[]): [SlotsSymbol, SlotsSymbol, SlotsSymbol] {
  const weights = symbols.map((symbol) => Math.max(1, Math.round(symbol.weight)));
  return [
    symbols[weightedIndex(weights)],
    symbols[weightedIndex(weights)],
    symbols[weightedIndex(weights)],
  ];
}

function evaluate(symbols: SlotsSymbol[]): { multiplier: number; winPositions: number[] } {
  const [a, b, c] = symbols;
  if (a.id === b.id && b.id === c.id) {
    return { multiplier: a.payoutThree, winPositions: [0, 1, 2] };
  }
  if (a.id === b.id) return { multiplier: a.payoutTwo, winPositions: [0, 1] };
  if (b.id === c.id) return { multiplier: b.payoutTwo, winPositions: [1, 2] };
  if (a.id === c.id) return { multiplier: a.payoutTwo, winPositions: [0, 2] };
  return { multiplier: 0, winPositions: [] };
}

export function spinSlots(userId: string, bet: number, idempotencyKey: string): SpinResult {
  const key = idempotencyKey.trim();
  if (!key || key.length > 120) throw ApiError.badRequest('Некорректный idempotencyKey');

  const previous = get<{ result: string }>(
    "SELECT result FROM rounds WHERE user_id = ? AND idempotency_key = ? AND game = 'slots'",
    userId,
    key,
  );
  if (previous) {
    return { ...(JSON.parse(previous.result) as Omit<SpinResult, 'balance' | 'replayed'>), balance: getBalance(userId).coins, replayed: true };
  }

  const config = readConfig<SlotsConfig>('slots');
  if (!config.enabled) throw ApiError.forbidden('Слоты временно отключены администратором');

  const amount = Math.trunc(bet);
  if (!Number.isFinite(amount) || amount < config.minBet || amount > config.maxBet) {
    throw ApiError.badRequest(`Ставка должна быть от ${config.minBet} до ${config.maxBet} Gram-монет`);
  }

  return tx(() => {
    changeBalance({
      userId,
      currency: 'coins',
      delta: -amount,
      type: 'slots_bet',
      refId: key,
      note: 'Ставка в слотах',
    });

    const drawn = drawSymbols(config.symbols);
    const { multiplier, winPositions } = evaluate(drawn);
    const payout = Math.floor(amount * multiplier);

    if (payout > 0) {
      changeBalance({
        userId,
        currency: 'coins',
        delta: payout,
        type: 'slots_payout',
        refId: key,
        note: `Выигрыш в слотах ×${multiplier}`,
      });
    }

    const result = {
      roundId: key,
      symbols: drawn.map((symbol) => symbol.id) as [string, string, string],
      symbolDetails: drawn,
      bet: amount,
      multiplier,
      payout,
      winPositions,
    };

    run(
      `INSERT INTO rounds (id, user_id, game, idempotency_key, bet, payout, result)
       VALUES (?, ?, 'slots', ?, ?, ?, ?)`,
      key,
      userId,
      key,
      amount,
      payout,
      JSON.stringify(result),
    );

    return { ...result, balance: getBalance(userId).coins, replayed: false };
  });
}
