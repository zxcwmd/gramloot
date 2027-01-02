import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Coins, Info, ListOrdered, Minus, Plus, RotateCw, Sparkles } from 'lucide-react';
import { useAsync } from '../../hooks/useAsync';
import { api, ApiError } from '../../services/api';
import { useApp } from '../../state/AppContext';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { RewardOverlay } from '../../components/RewardOverlay';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { ErrorState, SectionTitle } from '../../components/Common';
import { Skeleton } from '../../components/Skeleton';
import { Reel } from './Reel';
import { SlotsPaytable } from './SlotsPaytable';
import { newIdempotencyKey } from '../../lib/cn';
import { formatNumber } from '../../lib/format';
import { haptic } from '../../telegram/sdk';
import { useMainButton } from '../../telegram/useTelegram';
import type { SpinResult, SlotsSymbol } from '../../types';

const EMPTY_SYMBOLS: [SlotsSymbol, SlotsSymbol, SlotsSymbol] | null = null;

export function SlotsPage() {
  const { wallet, applyWallet, refresh, toast } = useApp();
  const config = useAsync(() => api.slotsConfig(), []);
  const [bet, setBet] = useState(100);
  const [spinning, setSpinning] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const [result, setResult] = useState<SpinResult | null>(null);
  const [reelSymbols, setReelSymbols] = useState<[SlotsSymbol, SlotsSymbol, SlotsSymbol] | null>(EMPTY_SYMBOLS);
  const [showReward, setShowReward] = useState(false);
  const [wonThisRound, setWonThisRound] = useState(false);
  const busy = useRef(false);

  const slots = config.data?.config;
  const minBet = slots?.minBet ?? 50;
  const maxBet = slots?.maxBet ?? 5000;
  const step = Math.max(10, Math.round(minBet / 2));

  useEffect(() => {
    if (!slots) return;
    setBet((current) => Math.min(maxBet, Math.max(minBet, current)));
  }, [slots, minBet, maxBet]);

  const pool = useMemo(() => slots?.symbols ?? [], [slots]);

  const spin = useCallback(async () => {
    if (busy.current || spinning || !slots) return;
    if (wallet.coins < bet) {
      toast({ title: 'Недостаточно монет', description: 'Уменьшите ставку или заберите бонус.', variant: 'warning' });
      return;
    }

    busy.current = true;
    setSpinning(true);
    setWonThisRound(false);
    setResult(null);
    haptic('medium');

    try {
      const data = await api.spinSlots(bet, newIdempotencyKey('slots'));
      setResult(data);
      setReelSymbols(data.symbolDetails);
      // Сервер уже учёл ставку и выплату — показываем актуальный баланс.
      applyWallet({ coins: data.balance });

      window.setTimeout(() => {
        setSpinning(false);
        if (data.payout > 0) {
          setWonThisRound(true);
          setShowReward(true);
          haptic('success');
        } else {
          haptic('light');
        }
        void refresh();
      }, 2350);
    } catch (error) {
      setSpinning(false);
      toast({
        title: 'Спин не выполнен',
        description: error instanceof ApiError ? error.message : 'Попробуйте ещё раз',
        variant: 'error',
      });
    } finally {
      busy.current = false;
    }
  }, [applyWallet, bet, refresh, slots, spinning, toast, wallet.coins]);

  useMainButton({
    text: spinning ? 'Крутится…' : `Крутить · ${formatNumber(bet)}`,
    visible: Boolean(slots?.enabled) && !showTable && !showReward,
    enabled: !spinning && wallet.coins >= bet,
    loading: spinning,
    onClick: () => void spin(),
  });

  useEffect(() => () => {
    busy.current = false;
  }, []);

  const changeBet = (next: number) => {
    if (spinning) return;
    haptic('selection');
    setBet(Math.min(maxBet, Math.max(minBet, Math.round(next / step) * step)));
  };

  if (config.loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-80 w-full rounded-3xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  if (config.error || !slots) {
    return <ErrorState message={config.error ?? 'Конфигурация слотов недоступна'} onRetry={() => void config.reload()} />;
  }

  if (!slots.enabled) {
    return (
      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 text-center">
        <RotateCw className="mx-auto mb-2 h-6 w-6 text-muted" />
        <div className="text-sm font-semibold text-white">Слоты временно отключены</div>
        <p className="mt-1 text-xs text-muted">Администратор приостановил режим. Правила и вероятности остаются опубликованными.</p>
        <Link to="/games" className="mt-3 inline-block text-xs font-semibold text-accent-400">
          Другие режимы →
        </Link>
      </div>
    );
  }

  const winningPositions = !spinning && result ? result.winPositions : [];

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.18em] text-muted">Мини-игра</div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Lucky Reels</h1>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-3 py-1.5 text-sm font-semibold text-white">
          <Coins className="h-4 w-4 text-accent-400" />
          <AnimatedNumber value={wallet.coins} compact />
        </div>
      </header>

      <section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[radial-gradient(120%_100%_at_50%_-20%,rgba(74,222,128,0.16),transparent_55%)] bg-ink-800 p-4">
        <div className="pointer-events-none absolute inset-x-6 top-3 flex justify-between text-[10px] uppercase tracking-[0.2em] text-white/25">
          <span>Server RNG</span>
          <span>RTP ≈ {slots.theoreticalRtpPercent}%</span>
        </div>

        <div className="relative mt-4 flex items-stretch gap-2">
          {[0, 1, 2].map((index) => {
            const finalSymbol = reelSymbols?.[index] ?? pool[index % pool.length];
            return (
              <Reel
                key={index}
                index={index}
                finalSymbol={finalSymbol}
                pool={pool}
                spinning={spinning}
                stopDelay={850 + index * 480}
                highlight={winningPositions.includes(index)}
              />
            );
          })}
        </div>

        <motion.div
          animate={spinning ? { opacity: [0.55, 1, 0.55] } : { opacity: 1 }}
          transition={{ duration: 1, repeat: spinning ? Infinity : 0 }}
          className="mt-3 flex items-center justify-center gap-2 text-center"
        >
          {spinning ? (
            <span className="text-xs font-medium text-white/60">Барабаны останавливаются…</span>
          ) : result ? (
            <span className={`text-xs font-semibold ${result.payout > 0 ? 'text-amber-300' : 'text-white/50'}`}>
              {result.payout > 0
                ? `Выигрыш ×${result.multiplier} · +${formatNumber(result.payout)} G`
                : 'В этот раз без выигрыша — попробуйте снова'}
            </span>
          ) : (
            <span className="text-xs text-white/45">Выберите ставку и запустите барабаны</span>
          )}
        </motion.div>

        <div className="mt-4 rounded-2xl border border-white/[0.06] bg-ink-950/40 p-3">
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>Ставка</span>
            <span>
              {formatNumber(minBet)} – {formatNumber(maxBet)} G
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => changeBet(bet - step)}
              disabled={spinning || bet <= minBet}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/80 disabled:opacity-40"
              aria-label="Уменьшить ставку"
            >
              <Minus className="h-4 w-4" />
            </button>
            <div className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-ink-900/70 text-base font-bold text-white">
              <Coins className="h-4 w-4 text-accent-400" />
              {formatNumber(bet)}
            </div>
            <button
              type="button"
              onClick={() => changeBet(bet + step)}
              disabled={spinning || bet >= maxBet}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/80 disabled:opacity-40"
              aria-label="Увеличить ставку"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {[minBet, Math.round(maxBet * 0.1), Math.round(maxBet * 0.25), maxBet].map((amount, index) => (
              <button
                key={`${amount}-${index}`}
                type="button"
                disabled={spinning}
                onClick={() => changeBet(amount)}
                className={`rounded-lg border px-1 py-1.5 text-[10.5px] font-semibold transition-colors ${
                  bet === Math.min(maxBet, Math.max(minBet, Math.round(amount / step) * step))
                    ? 'border-accent/40 bg-accent/15 text-white'
                    : 'border-white/[0.07] bg-white/[0.03] text-muted'
                } disabled:opacity-40`}
              >
                {formatNumber(amount)}
              </button>
            ))}
          </div>
        </div>

        <Button
          fullWidth
          size="lg"
          className="mt-3"
          loading={spinning}
          disabled={spinning || wallet.coins < bet}
          icon={<RotateCw className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`} />}
          onClick={() => void spin()}
        >
          {spinning ? 'Крутится…' : wonThisRound ? 'Крутить ещё' : 'Запустить барабаны'}
        </Button>

        {wallet.coins < bet && (
          <div className="mt-2 flex items-center justify-center gap-1.5 text-[10.5px] text-amber-300/90">
            <Info className="h-3 w-3" /> Недостаточно монет для этой ставки
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" icon={<ListOrdered className="h-4 w-4" />} onClick={() => setShowTable(true)}>
          Таблица выплат
        </Button>
        <Link to="/inventory" className="ghost-button flex items-center justify-center gap-2 text-sm">
          <Sparkles className="h-4 w-4 text-accent-400" />
          Мои предметы
        </Link>
      </div>

      <section>
        <SectionTitle title="Как это работает" subtitle="Прозрачные правила режима" />
        <div className="space-y-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5 text-[11px] leading-relaxed text-muted">
          <p>{slots.rules}</p>
          <p>
            Ставка списывается сразу, выплата начисляется в той же транзакции на сервере. Повторная отправка запроса с тем же ключом
            идемпотентности возвращает сохранённый результат и не списывает монеты.
          </p>
        </div>
      </section>

      <Modal open={showTable} onClose={() => setShowTable(false)} title="Таблица выплат" subtitle="Множители от ставки">
        <SlotsPaytable config={slots} />
      </Modal>

      <RewardOverlay
        open={showReward}
        coins={result?.payout ?? 0}
        title={`Выигрыш ×${result?.multiplier ?? 0}`}
        subtitle={`Ставка ${formatNumber(result?.bet ?? bet)} G`}
        actionLabel="Продолжить"
        onClose={() => setShowReward(false)}
        extra={
          <div className="text-[10px] text-white/40">
            Результат раунда: {result?.symbols.join(' · ')}
          </div>
        }
      />
    </div>
  );
}
