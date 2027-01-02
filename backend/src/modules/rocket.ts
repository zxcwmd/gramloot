import { all, get, run, tx } from '../db/database.js';
import { ApiError } from '../lib/errors.js';
import { randFloat, randomToken } from '../lib/crypto.js';
import type { RocketConfig } from '../types.js';
import { changeBalance, getBalance } from './economy.js';
import { readConfig, rocketMultiplierAt } from './games/config.js';

type RocketStatus = 'waiting' | 'running' | 'crashed';

interface RocketRound {
  id: string;
  crashPoint: number;
  status: RocketStatus;
  waitingEndsAt: number;
  startedAt: number | null;
  crashedAt: number | null;
}

export interface RocketHistoryEntry {
  roundId: string;
  crashPoint: number;
  at: number;
}

export interface RocketSnapshot {
  roundId: string;
  status: RocketStatus;
  serverTime: number;
  waitingEndsAt: number | null;
  startedAt: number | null;
  multiplier: number;
  history: RocketHistoryEntry[];
  config: RocketConfig;
  bet: RocketBetState | null;
  nextRoundInMs: number | null;
}

export interface RocketBetState {
  amount: number;
  autoCashout: number | null;
  cashedOut: boolean;
  multiplier: number | null;
  payout: number | null;
}

interface BetRow {
  id: string;
  round_id: string;
  user_id: string;
  amount: number;
  auto_cashout: number | null;
  cashed_out: number;
  multiplier: number | null;
  payout: number | null;
}

type RocketEvent =
  | { type: 'snapshot'; payload: RocketSnapshot | Omit<RocketSnapshot, 'bet'> }
  | { type: 'waiting'; payload: { roundId: string; waitingEndsAt: number } }
  | { type: 'running'; payload: { roundId: string; startedAt: number; serverTime: number } }
  | { type: 'crashed'; payload: { roundId: string; crashPoint: number; crashedAt: number } }
  | { type: 'heartbeat'; payload: { serverTime: number } };

class RocketService {
  private round: RocketRound | null = null;
  private timer: NodeJS.Timeout | null = null;
  private listeners = new Set<(event: RocketEvent) => void>();
  private config: RocketConfig = readConfig<RocketConfig>('rocket');
  private nextRoundAt: number | null = null;
  private lastCrashPoint: number | null = null;

  constructor() {
    this.bootstrap();
  }

  private bootstrap(): void {
    // Незавершённые раунды после рестарта сервера закрываем, деньги не теряются:
    // ставки, не успевшие забрать награду, не списываются повторно.
    run(`UPDATE rocket_rounds SET status = 'crashed', ended_at = ? WHERE status IN ('waiting','running')`, Date.now());
    this.createWaitingRound();
    if (!this.timer) {
      this.timer = setInterval(() => this.tick(), 100);
      this.timer.unref?.();
    }
  }

  private createWaitingRound(): void {
    const config = readConfig<RocketConfig>('rocket');
    this.config = config;
    const now = Date.now();
    const crashPoint = this.drawCrashPoint(config);
    const id = `rkt_${randomToken(8)}`;
    const waitingEndsAt = now + config.waitingSeconds * 1000;

    run(
      `INSERT INTO rocket_rounds (id, crash_point, started_at, status) VALUES (?, ?, ?, 'waiting')`,
      id,
      crashPoint,
      now,
    );

    this.round = {
      id,
      crashPoint,
      status: 'waiting',
      waitingEndsAt,
      startedAt: null,
      crashedAt: null,
    };
    this.nextRoundAt = null;

    this.broadcast({
      type: 'waiting',
      payload: { roundId: id, waitingEndsAt },
    });
  }

  private drawCrashPoint(config: RocketConfig): number {
    const houseEdge = Math.min(0.2, Math.max(0, config.houseEdgePercent / 100));
    const random = randFloat();
    const raw = (1 - houseEdge) / Math.max(1e-9, 1 - random * 0.985);
    const clamped = Math.min(config.maxMultiplier, Math.max(1, raw));
    return Math.floor(clamped * 100) / 100;
  }

  private durationMsFor(crashPoint: number): number {
    const growth = Math.max(0.005, this.config.growthPerSecond);
    const raw = (Math.log(Math.max(1.0001, crashPoint)) / growth) * 1000;
    return Math.min(120_000, Math.max(900, raw));
  }

  private tick(): void {
    const round = this.round;
    if (!round) return;
    const now = Date.now();

    if (round.status === 'waiting' && now >= round.waitingEndsAt) {
      this.startRound(now);
      return;
    }

    if (round.status === 'running' && round.startedAt !== null) {
      const elapsed = now - round.startedAt;
      const multiplier = rocketMultiplierAt(this.config, elapsed);
      this.settleAutoCashouts(round, multiplier);
      if (elapsed >= this.durationMsFor(round.crashPoint)) {
        this.crashRound(now);
      }
      return;
    }

    if (round.status === 'crashed' && this.nextRoundAt !== null && now >= this.nextRoundAt) {
      this.createWaitingRound();
    }
  }

  private startRound(now: number): void {
    const round = this.round;
    if (!round) return;
    round.status = 'running';
    round.startedAt = now;
    run(`UPDATE rocket_rounds SET status = 'running', started_at = ? WHERE id = ?`, now, round.id);
    this.broadcast({ type: 'running', payload: { roundId: round.id, startedAt: now, serverTime: now } });
  }

  private crashRound(now: number): void {
    const round = this.round;
    if (!round || round.status !== 'running') return;

    round.status = 'crashed';
    round.crashedAt = now;
    this.lastCrashPoint = round.crashPoint;
    this.nextRoundAt = now + this.config.cooldownSeconds * 1000;

    run(`UPDATE rocket_rounds SET status = 'crashed', ended_at = ? WHERE id = ?`, now, round.id);

    const lost = all<BetRow>(
      'SELECT * FROM rocket_bets WHERE round_id = ? AND cashed_out = 0',
      round.id,
    );
    for (const bet of lost) {
      run(
        `INSERT INTO rounds (id, user_id, game, idempotency_key, bet, payout, result)
         VALUES (?, ?, 'rocket', ?, ?, 0, ?)`,
        `rkt_round_${bet.id}`,
        bet.user_id,
        `rocket-lost-${bet.id}`,
        bet.amount,
        JSON.stringify({ roundId: round.id, bet: bet.amount, multiplier: round.crashPoint, payout: 0, cashedOut: false }),
      );
    }

    this.broadcast({
      type: 'crashed',
      payload: { roundId: round.id, crashPoint: round.crashPoint, crashedAt: now },
    });
    this.broadcast({ type: 'heartbeat', payload: { serverTime: now } });
  }

  private settleAutoCashouts(round: RocketRound, multiplier: number): void {
    const bets = all<BetRow>(
      'SELECT * FROM rocket_bets WHERE round_id = ? AND cashed_out = 0 AND auto_cashout IS NOT NULL',
      round.id,
    );
    for (const bet of bets) {
      const target = Number(bet.auto_cashout ?? 0);
      if (target > 0 && multiplier >= target && multiplier < round.crashPoint) {
        try {
          this.settleBet(bet, target, round.id);
        } catch (error) {
          console.error('[rocket] auto cashout failed', error);
        }
      }
    }
  }

  private settleBet(bet: BetRow, multiplier: number, roundId: string): { payout: number } {
    return tx(() => {
      const fresh = get<BetRow>('SELECT * FROM rocket_bets WHERE id = ?', bet.id);
      if (!fresh || fresh.cashed_out) return { payout: 0 };

      const payout = Math.max(0, Math.floor(Number(fresh.amount) * multiplier));
      const updated = run(
        'UPDATE rocket_bets SET cashed_out = 1, multiplier = ?, payout = ? WHERE id = ? AND cashed_out = 0',
        multiplier,
        payout,
        bet.id,
      );
      if (updated.changes === 0) return { payout: 0 };

      if (payout > 0) {
        changeBalance({
          userId: fresh.user_id,
          currency: 'coins',
          delta: payout,
          type: 'rocket_payout',
          refId: `${roundId}:${bet.id}`,
          note: `Ракетка: забрано на ×${multiplier.toFixed(2)}`,
        });
      }

      run(
        `INSERT INTO rounds (id, user_id, game, idempotency_key, bet, payout, result)
         VALUES (?, ?, 'rocket', ?, ?, ?, ?)`,
        `rkt_cash_${bet.id}`,
        fresh.user_id,
        `rocket-cash-${bet.id}`,
        fresh.amount,
        payout,
        JSON.stringify({
          roundId,
          bet: Number(fresh.amount),
          multiplier: Number(multiplier.toFixed(2)),
          payout,
          cashedOut: true,
        }),
      );

      return { payout };
    });
  }

  getConfig(): RocketConfig {
    return readConfig<RocketConfig>('rocket');
  }

  getHistory(limit = 24): RocketHistoryEntry[] {
    return all<{ id: string; crash_point: number; ended_at: number }>(
      `SELECT id, crash_point, ended_at FROM rocket_rounds
       WHERE status = 'crashed' AND ended_at IS NOT NULL ORDER BY ended_at DESC LIMIT ?`,
      Math.min(Math.max(1, limit), 60),
    ).map((row) => ({ roundId: row.id, crashPoint: Number(row.crash_point), at: Number(row.ended_at) }));
  }

  private getBetFor(userId: string | undefined, roundId: string): RocketBetState | null {
    if (!userId) return null;
    const bet = get<BetRow>('SELECT * FROM rocket_bets WHERE round_id = ? AND user_id = ?', roundId, userId);
    if (!bet) return null;
    return {
      amount: Number(bet.amount),
      autoCashout: bet.auto_cashout === null ? null : Number(bet.auto_cashout),
      cashedOut: Boolean(bet.cashed_out),
      multiplier: bet.multiplier === null ? null : Number(bet.multiplier),
      payout: bet.payout === null ? null : Number(bet.payout),
    };
  }

  snapshot(userId?: string): RocketSnapshot {
    const round = this.round;
    const now = Date.now();
    if (!round) {
      throw new ApiError(503, 'rocket_unavailable', 'Ракетка временно недоступна');
    }

    const multiplier =
      round.status === 'waiting'
        ? 1
        : round.status === 'running' && round.startedAt
          ? Number(rocketMultiplierAt(this.config, now - round.startedAt).toFixed(2))
          : round.crashPoint;

    return {
      roundId: round.id,
      status: round.status,
      serverTime: now,
      waitingEndsAt: round.status === 'waiting' ? round.waitingEndsAt : null,
      startedAt: round.startedAt,
      multiplier,
      history: this.getHistory(24),
      config: this.config,
      bet: this.getBetFor(userId, round.id),
      nextRoundInMs: this.nextRoundAt ? Math.max(0, this.nextRoundAt - now) : null,
    };
  }

  placeBet(userId: string, amount: number, autoCashout: number | null, idempotencyKey: string) {
    const key = idempotencyKey.trim();
    if (!key || key.length > 120) throw ApiError.badRequest('Некорректный idempotencyKey');

    const config = this.getConfig();
    if (!config.enabled) throw ApiError.forbidden('Ракетка временно отключена администратором');
    if (this.round?.status !== 'waiting') {
      throw ApiError.conflict('Раунд уже начался — дождитесь следующего');
    }
    const bet = Math.trunc(amount);
    if (!Number.isFinite(bet) || bet < config.minBet || bet > config.maxBet) {
      throw ApiError.badRequest(`Ставка должна быть от ${config.minBet} до ${config.maxBet} Gram-монет`);
    }
    if (autoCashout !== null && (autoCashout < 1.05 || autoCashout > config.maxMultiplier)) {
      throw ApiError.badRequest(`Автовывод должен быть в диапазоне 1.05–${config.maxMultiplier}`);
    }

    const round = this.round!;
    const existing = get<BetRow>('SELECT * FROM rocket_bets WHERE round_id = ? AND user_id = ?', round.id, userId);
    if (existing) throw ApiError.conflict('Вы уже сделали ставку в этом раунде');

    const replay = get<{ result: string }>(
      "SELECT result FROM rounds WHERE user_id = ? AND idempotency_key = ? AND game = 'rocket_bet'",
      userId,
      key,
    );
    if (replay) {
      return { ...JSON.parse(replay.result), balance: getBalance(userId).coins, replayed: true };
    }

    return tx(() => {
      changeBalance({
        userId,
        currency: 'coins',
        delta: -bet,
        type: 'rocket_bet',
        refId: key,
        note: 'Ставка в Ракетке',
      });

      run(
        `INSERT INTO rocket_bets (id, round_id, user_id, amount, auto_cashout) VALUES (?, ?, ?, ?, ?)`,
        `bet_${randomToken(8)}`,
        round.id,
        userId,
        bet,
        autoCashout,
      );

      const result = { roundId: round.id, amount: bet, autoCashout, status: 'waiting' };
      run(
        `INSERT INTO rounds (id, user_id, game, idempotency_key, bet, payout, result)
         VALUES (?, ?, 'rocket_bet', ?, ?, 0, ?)`,
        `rkt_bet_${randomToken(8)}`,
        userId,
        key,
        bet,
        JSON.stringify(result),
      );

      return { ...result, balance: getBalance(userId).coins, replayed: false };
    });
  }

  cashOut(userId: string) {
    const round = this.round;
    if (!round) throw new ApiError(503, 'rocket_unavailable', 'Ракетка недоступна');
    if (round.status !== 'running' || !round.startedAt) {
      throw ApiError.conflict('Раунд не запущен');
    }

    const bet = get<BetRow>('SELECT * FROM rocket_bets WHERE round_id = ? AND user_id = ?', round.id, userId);
    if (!bet) throw ApiError.badRequest('У вас нет ставки в этом раунде');
    if (bet.cashed_out) throw ApiError.conflict('Награда в этом раунде уже получена');

    const now = Date.now();
    const multiplier = Number(rocketMultiplierAt(this.config, now - round.startedAt).toFixed(2));
    if (multiplier >= round.crashPoint) {
      throw ApiError.conflict('Ракета уже упала — ставка не успела забрать награду');
    }

    const { payout } = this.settleBet(bet, multiplier, round.id);
    return {
      roundId: round.id,
      multiplier,
      payout,
      balance: getBalance(userId).coins,
    };
  }

  subscribe(listener: (event: RocketEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private broadcast(event: RocketEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        this.listeners.delete(listener);
      }
    }
  }

  shutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.listeners.clear();
  }

  get debugState(): { status: RocketStatus; crashPoint: number | null; lastCrashPoint: number | null } {
    return {
      status: this.round?.status ?? 'crashed',
      crashPoint: this.round?.status === 'crashed' ? this.round.crashPoint : null,
      lastCrashPoint: this.lastCrashPoint,
    };
  }

  /** Present only for the public snapshot after a crash (never during a running round). */
  get revealedCrashPoint(): number | null {
    return this.round?.status === 'crashed' ? this.round.crashPoint : null;
  }
}

export const rocketService = new RocketService();
