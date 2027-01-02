import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDownToLine, Coins, Flame, Info, Rocket, Timer, TrendingUp, WifiOff } from 'lucide-react';
import { useRocket } from './useRocket';
import { RocketChart } from './RocketChart';
import { RocketHistory } from './RocketHistory';
import { useApp } from '../../state/AppContext';
import { Button } from '../../components/Button';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { ErrorState, SectionTitle } from '../../components/Common';
import { Skeleton } from '../../components/Skeleton';
import { RewardOverlay } from '../../components/RewardOverlay';
import { formatMultiplier, formatNumber } from '../../lib/format';
import { cn } from '../../lib/cn';
import { haptic } from '../../telegram/sdk';

const QUICK_AMOUNTS = [100, 500, 1000, 5000];

export function RocketPage() {
  const { wallet } = useApp();
  const { snapshot, multiplier, loading, error, connected, placing, cashingOut, placeBet, cashOut, reload, history, serverNow } = useRocket();
  const [amount, setAmount] = useState(500);
  const [autoCashout, setAutoCashout] = useState<string>('');
  const [now, setNow] = useState(Date.now());
  const [cashResult, setCashResult] = useState<{ multiplier: number; payout: number } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, []);

  const config = snapshot?.config;
  const status = snapshot?.status ?? 'waiting';
  const startedAt = snapshot?.startedAt ?? null;
  const myBet = snapshot?.bet ?? null;
  const isRunning = status === 'running';

  useEffect(() => {
    if (!config) return;
    setAmount((current) => Math.min(config.maxBet, Math.max(config.minBet, current)));
  }, [config]);

  const waitingSecondsLeft = useMemo(() => {
    if (status !== 'waiting' || !snapshot?.waitingEndsAt) return 0;
    return Math.max(0, (snapshot.waitingEndsAt - (now + (serverNow - Date.now()))) / 1000);
  }, [status, snapshot?.waitingEndsAt, now, serverNow]);

  const nextRoundSeconds = useMemo(() => {
    if (status !== 'crashed' || !snapshot?.nextRoundInMs) return 0;
    return Math.max(0, (snapshot.nextRoundInMs - (now - (snapshot.serverTime ?? now))) / 1000);
  }, [status, snapshot?.nextRoundInMs, snapshot?.serverTime, now]);

  const liveMultiplier = status === 'crashed' ? (snapshot?.multiplier ?? 1) : multiplier;
  const potentialPayout = myBet && !myBet.cashedOut ? Math.floor(myBet.amount * liveMultiplier) : 0;
  const canBet = status === 'waiting' && !myBet && Boolean(config?.enabled);
  const canCashOut = isRunning && Boolean(myBet) && !myBet?.cashedOut;

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-72 w-full rounded-3xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !snapshot || !config) {
    return <ErrorState message={error ?? 'Ракетка недоступна'} onRetry={() => void reload()} />;
  }

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.18em] text-muted">Мини-игра</div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Rocket Cash</h1>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-3 py-1.5 text-sm font-semibold text-white">
            <Coins className="h-4 w-4 text-accent-400" />
            <AnimatedNumber value={wallet.coins} compact />
          </div>
          <div className={cn('flex items-center gap-1 text-[9.5px]', connected ? 'text-emerald-400/80' : 'text-amber-400/80')}>
            {connected ? <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> : <WifiOff className="h-3 w-3" />}
            {connected ? 'live' : 'обновление'}
          </div>
        </div>
      </header>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-[10px] uppercase tracking-[0.16em] text-muted">
          <span>Прошлые раунды</span>
          <span>{history.length} записей</span>
        </div>
        <RocketHistory history={history} />
      </div>

      <section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-ink-800 p-3 sm:p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-xl',
                status === 'waiting' ? 'bg-white/[0.06] text-white/70' : status === 'running' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300',
              )}
            >
              {status === 'crashed' ? <Flame className="h-4 w-4" /> : <Rocket className="h-4 w-4" />}
            </span>
            <div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-muted">
                {status === 'waiting' ? 'Подготовка' : status === 'running' ? 'Полёт' : 'Упала'}
              </div>
              <div className="text-[11.5px] font-semibold text-white">
                {status === 'waiting'
                  ? `Старт через ${waitingSecondsLeft.toFixed(1)} с`
                  : status === 'running'
                    ? 'Множитель растёт'
                    : `Крушение на ${formatMultiplier(snapshot.multiplier)}`}
              </div>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[9.5px] uppercase tracking-[0.16em] text-muted">Множитель</div>
            <motion.div
              key={`${status}-${Math.round(liveMultiplier * 100)}`}
              initial={false}
              className={cn(
                'font-mono text-[26px] font-bold leading-tight tabular-nums sm:text-[30px]',
                status === 'crashed' ? 'text-rose-400' : status === 'running' ? 'text-emerald-300' : 'text-white/70',
              )}
            >
              {formatMultiplier(liveMultiplier)}
            </motion.div>
          </div>
        </div>

        <div className="relative mt-3">
          <RocketChart
            multiplier={liveMultiplier}
            status={status}
            growthPerSecond={config.growthPerSecond}
            crashPoint={status === 'crashed' ? snapshot.multiplier : null}
          />

          {status === 'waiting' && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3">
              <div className="h-1 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-accent"
                  initial={{ width: '0%' }}
                  animate={{ width: `${Math.min(100, Math.max(0, (waitingSecondsLeft / config.waitingSeconds) * 100))}%` }}
                  transition={{ duration: 0.25, ease: 'linear' }}
                />
              </div>
            </div>
          )}

          {status === 'crashed' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-rose-950/25"
            >
              <div className="rounded-2xl border border-rose-400/30 bg-ink-950/80 px-4 py-3 text-center backdrop-blur">
                <div className="text-[10px] uppercase tracking-[0.2em] text-rose-300">ракета упала</div>
                <div className="mt-1 font-mono text-2xl font-bold text-white">{formatMultiplier(snapshot.multiplier)}</div>
                {nextRoundSeconds > 0 && (
                  <div className="mt-1 flex items-center justify-center gap-1 text-[10px] text-white/60">
                    <Timer className="h-3 w-3" /> новый раунд через {nextRoundSeconds.toFixed(0)} с
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </div>

        {myBet && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2">
            <div className="text-[11px] text-muted">
              Ваша ставка: <span className="font-semibold text-white">{formatNumber(myBet.amount)} G</span>
              {myBet.autoCashout ? <span className="ml-1 text-white/40">· авто ×{myBet.autoCashout}</span> : null}
            </div>
            <div className={cn('text-[11px] font-semibold', myBet.cashedOut ? 'text-emerald-300' : 'text-white/60')}>
              {myBet.cashedOut
                ? `Забрано ×${myBet.multiplier?.toFixed(2)} → +${formatNumber(myBet.payout ?? 0)} G`
                : isRunning
                  ? `Потенциал +${formatNumber(potentialPayout)} G`
                  : 'Ожидание старта'}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-white/[0.07] bg-ink-800 p-3.5">
        {canCashOut ? (
          <Button
            fullWidth
            size="lg"
            variant="success"
            loading={cashingOut}
            icon={<ArrowDownToLine className="h-5 w-5" />}
            onClick={async () => {
              haptic('medium');
              const result = await cashOut();
              if (result) {
                haptic('success');
                setCashResult({ multiplier: result.multiplier, payout: result.payout });
              }
            }}
          >
            Забрать ×{formatMultiplier(liveMultiplier)} · +{formatNumber(potentialPayout)} G
          </Button>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <div className="text-[11px] uppercase tracking-[0.16em] text-muted">Ставка</div>
              <div className="text-[10px] text-white/35">
                {formatNumber(config.minBet)} – {formatNumber(config.maxBet)} G
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <div className="flex h-11 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-ink-900/70 px-3">
                <Coins className="h-4 w-4 flex-none text-accent-400" />
                <input
                  type="number"
                  inputMode="numeric"
                  min={config.minBet}
                  max={config.maxBet}
                  value={amount}
                  disabled={!canBet || placing}
                  onChange={(event) => setAmount(Number(event.target.value) || 0)}
                  onBlur={() => setAmount((current) => Math.min(config.maxBet, Math.max(config.minBet, current)))}
                  className="w-full bg-transparent text-base font-bold text-white outline-none disabled:opacity-60"
                  aria-label="Сумма ставки"
                />
              </div>
              <div className="flex w-28 flex-col">
                <input
                  type="number"
                  step="0.1"
                  min={1.05}
                  placeholder="авто ×"
                  value={autoCashout}
                  disabled={!canBet || placing}
                  onChange={(event) => setAutoCashout(event.target.value)}
                  className="h-11 rounded-xl border border-white/10 bg-ink-900/70 px-2.5 text-[12px] text-white outline-none placeholder:text-white/30 disabled:opacity-60"
                  aria-label="Автовывод"
                />
              </div>
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {QUICK_AMOUNTS.map((quick) => (
                <button
                  key={quick}
                  type="button"
                  disabled={!canBet || quick < config.minBet || quick > config.maxBet}
                  onClick={() => {
                    haptic('selection');
                    setAmount(quick);
                  }}
                  className={cn(
                    'rounded-lg border px-1 py-1.5 text-[10.5px] font-semibold disabled:opacity-30',
                    amount === quick ? 'border-accent/40 bg-accent/15 text-white' : 'border-white/[0.07] bg-white/[0.03] text-muted',
                  )}
                >
                  {formatNumber(quick)}
                </button>
              ))}
            </div>

            <Button
              fullWidth
              size="lg"
              className="mt-2.5"
              disabled={!canBet || placing || wallet.coins < amount}
              loading={placing}
              icon={<TrendingUp className="h-4 w-4" />}
              onClick={() => {
                const auto = autoCashout.trim() ? Number(autoCashout) : null;
                if (auto !== null && (!Number.isFinite(auto) || auto < 1.05)) return;
                void placeBet(amount, auto);
              }}
            >
              {myBet
                ? 'Ставка уже сделана'
                : status === 'waiting'
                  ? 'Сделать ставку'
                  : status === 'running'
                    ? 'Раунд уже идёт'
                    : `Ждём новый раунд${nextRoundSeconds ? ` · ${nextRoundSeconds.toFixed(0)} с` : ''}`}
            </Button>
            {wallet.coins < amount && status === 'waiting' && !myBet && (
              <div className="mt-1.5 flex items-center justify-center gap-1 text-[10px] text-amber-300/90">
                <Info className="h-3 w-3" /> Недостаточно монет для этой ставки
              </div>
            )}
          </>
        )}

        <div className="mt-2.5 flex items-start gap-2 text-[10px] leading-relaxed text-white/35">
          <Info className="mt-0.5 h-3 w-3 flex-none" />
          {config.rules} Точка падения рассчитывается сервером при старте раунда и не передаётся до крушения.
        </div>
      </section>

      <section>
        <SectionTitle title="Прозрачность режима" subtitle="Действующие параметры" />
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: 'Рост множителя', value: `e^(${config.growthPerSecond}·t)` },
            { label: 'Преимущество', value: `${config.houseEdgePercent}%` },
            { label: 'Ожидание старта', value: `${config.waitingSeconds} с` },
            { label: 'Макс. множитель', value: `${config.maxMultiplier}×` },
          ].map((entry) => (
            <div key={entry.label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
              <div className="text-[9.5px] uppercase tracking-wide text-muted">{entry.label}</div>
              <div className="mt-0.5 font-mono text-[12px] font-semibold text-white">{entry.value}</div>
            </div>
          ))}
        </div>
      </section>

      <RewardOverlay
        open={Boolean(cashResult)}
        coins={cashResult?.payout ?? 0}
        title={`Забрано на ×${cashResult?.multiplier.toFixed(2) ?? ''}`}
        subtitle={startedAt ? 'Награда зачислена на баланс' : undefined}
        actionLabel="Отлично"
        onClose={() => setCashResult(null)}
      />
    </div>
  );
}
