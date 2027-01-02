import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BadgeCheck, Coins, Info, Loader2, Palette, ShieldCheck, ShoppingBag, Sparkles, Star } from 'lucide-react';
import { api, ApiError } from '../services/api';
import { useApp } from '../state/AppContext';
import { useAsync } from '../hooks/useAsync';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { ErrorState, SectionTitle, Segmented, Spinner } from '../components/Common';
import { Skeleton } from '../components/Skeleton';
import { RewardOverlay } from '../components/RewardOverlay';
import { formatDate, formatNumber } from '../lib/format';
import { openTelegramInvoice } from '../telegram/sdk';
import { haptic } from '../telegram/sdk';
import type { Cosmetic, Payment, ShopPackage } from '../types';

const STATUS_LABELS: Record<Payment['status'], { label: string; className: string }> = {
  pending: { label: 'Ожидает', className: 'text-amber-300 bg-amber-400/10 border-amber-400/20' },
  paid: { label: 'Оплачено', className: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/20' },
  cancelled: { label: 'Отменено', className: 'text-white/60 bg-white/5 border-white/10' },
  failed: { label: 'Ошибка', className: 'text-rose-300 bg-rose-400/10 border-rose-400/20' },
  refunded: { label: 'Возврат', className: 'text-purple-300 bg-purple-400/10 border-purple-400/20' },
};

export function ShopPage() {
  const { me, refresh, toast } = useApp();
  const shop = useAsync(() => api.shop(), [me?.wallet.gram]);
  const [pendingPackage, setPendingPackage] = useState<ShopPackage | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [busy, setBusy] = useState(false);
  const [waitingForPayment, setWaitingForPayment] = useState(false);
  const [reward, setReward] = useState<{ gram: number; title: string } | null>(null);
  const [tab, setTab] = useState<'packages' | 'cosmetics' | 'history'>('packages');
  const [equipping, setEquipping] = useState<string | null>(null);

  useEffect(() => {
    if (!waitingForPayment) return;
    let attempts = 0;
    const timer = window.setInterval(async () => {
      attempts += 1;
      try {
        const data = await api.shop();
        shop.setData(data);
        const target = payment ? data.payments.find((entry) => entry.id === payment.id) : null;
        if (target?.status === 'paid') {
          window.clearInterval(timer);
          setWaitingForPayment(false);
          await refresh();
          setReward({ gram: target.gram, title: target.title });
          haptic('success');
        }
      } catch {
        /* продолжаем опрос */
      }
      if (attempts >= 12) {
        window.clearInterval(timer);
        setWaitingForPayment(false);
        toast({
          title: 'Платёж ещё обрабатывается',
          description: 'Telegram может подтверждать оплату дольше. Проверьте историю платежей через минуту.',
          variant: 'info',
        });
      }
    }, 1800);
    return () => window.clearInterval(timer);
  }, [waitingForPayment, payment, refresh, shop, toast]);

  const startPurchase = async (pkg: ShopPackage) => {
    setBusy(true);
    setPendingPackage(pkg);
    try {
      const created = await api.createPayment(pkg.id);
      setPayment(created.payment);

      if (created.mode === 'demo') {
        haptic('light');
        return;
      }
      if (!created.invoiceUrl) throw new Error('Сервер не вернул ссылку на оплату');
      const status = await openTelegramInvoice(created.invoiceUrl);
      if (status === 'paid') {
        setWaitingForPayment(true);
      } else if (status === 'cancelled') {
        await api.cancelPayment(created.payment.id);
        toast({ title: 'Оплата отменена', description: 'Средства не списаны.', variant: 'info' });
        setPendingPackage(null);
      } else if (status === 'failed') {
        toast({ title: 'Платёж не прошёл', description: 'Попробуйте другой способ оплаты.', variant: 'error' });
        setPendingPackage(null);
      }
    } catch (error) {
      toast({
        title: 'Не удалось создать счёт',
        description: error instanceof ApiError ? error.message : error instanceof Error ? error.message : 'Ошибка платежа',
        variant: 'error',
      });
      setPendingPackage(null);
    } finally {
      setBusy(false);
    }
  };

  const completeDemoPayment = async () => {
    if (!payment) return;
    setBusy(true);
    try {
      const result = await api.demoPay(payment.id);
      await refresh();
      setPendingPackage(null);
      setPayment(null);
      setReward({ gram: result.gram, title: 'Gram зачислен' });
      haptic('success');
      void shop.reload();
    } catch (error) {
      toast({
        title: 'Тестовый платёж не выполнен',
        description: error instanceof Error ? error.message : 'Ошибка',
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const cancelPending = async () => {
    if (payment) {
      try {
        await api.cancelPayment(payment.id);
      } catch {
        /* noop */
      }
    }
    setPendingPackage(null);
    setPayment(null);
  };

  const handleCosmetic = async (cosmetic: Cosmetic) => {
    if (cosmetic.owned) {
      setEquipping(cosmetic.id);
      try {
        await api.equip(cosmetic.kind === 'badge' ? 'badge' : 'frame', cosmetic.id);
        await refresh();
        haptic('success');
        toast({ title: 'Косметика применена', description: cosmetic.name, variant: 'success' });
      } catch (error) {
        toast({ title: 'Не удалось применить', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
      } finally {
        setEquipping(null);
      }
      return;
    }

    if ((me?.wallet.gram ?? 0) < cosmetic.priceGram) {
      toast({ title: 'Недостаточно Premium Gram', description: 'Пополните Gram в разделе пакетов.', variant: 'warning' });
      setTab('packages');
      return;
    }

    try {
      await api.buyCosmetic(cosmetic.id);
      await refresh();
      void shop.reload();
      haptic('success');
      toast({ title: 'Покупка оформлена', description: `${cosmetic.name} добавлен в профиль`, variant: 'success' });
    } catch (error) {
      toast({ title: 'Покупка не выполнена', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    }
  };

  if (shop.loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-40 rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  if (shop.error || !shop.data) {
    return <ErrorState message={shop.error ?? 'Магазин недоступен'} onRetry={() => void shop.reload()} />;
  }

  const data = shop.data;

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.18em] text-muted">Только цифровые товары</div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Магазин Gram</h1>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-rarity-legendary/30 bg-rarity-legendary/10 px-3 py-1.5 text-sm font-semibold text-white">
          <Sparkles className="h-4 w-4 text-rarity-legendary" />
          <AnimatedNumber value={me?.wallet.gram ?? 0} compact />
        </div>
      </header>

      <div className="rounded-2xl border border-accent/15 bg-accent/[0.05] p-3">
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-accent-400" />
          <div className="text-[10.5px] leading-relaxed text-muted">
            <div className="font-semibold text-white/85">Правила оплаты</div>
            {data.rule}
            <div className="mt-1 text-white/40">
              Режим: {data.paymentsModeLabel}. Платёж подтверждается на сервере: товар начисляется только после
              <code className="mx-1 rounded bg-white/10 px-1">successful_payment</code> и сохраняется в журнале.
            </div>
          </div>
        </div>
      </div>

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'packages', label: 'Пакеты Gram' },
          { value: 'cosmetics', label: 'Косметика' },
          { value: 'history', label: 'История' },
        ]}
      />

      {tab === 'packages' && (
        <section>
          <SectionTitle title="Пакеты Gram" subtitle="Оплата в Telegram Stars, без подписок" />
          <div className="grid gap-3 sm:grid-cols-2">
            {data.packages.map((pkg, index) => (
              <motion.div
                key={pkg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-ink-800 p-4"
              >
                <div
                  className="pointer-events-none absolute inset-0 opacity-60"
                  style={{ background: `radial-gradient(120% 100% at 100% 0%, ${pkg.accent}33, transparent 60%)` }}
                />
                {pkg.bonusPercent > 0 && (
                  <span className="absolute right-3 top-3 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
                    +{pkg.bonusPercent}% бонус
                  </span>
                )}
                <div className="relative flex items-center gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl" style={{ background: `${pkg.accent}22` }}>
                    <Star className="h-5 w-5" style={{ color: pkg.accent }} />
                  </div>
                  <div>
                    <div className="text-[11px] text-muted">{pkg.title}</div>
                    <div className="text-lg font-bold text-white">{formatNumber(pkg.gram)} Gram</div>
                  </div>
                </div>
                <p className="relative mt-1.5 text-[10.5px] text-muted">{pkg.tagline}</p>
                <div className="relative mt-3 flex items-center justify-between">
                  <div className="flex items-center gap-1 text-[13px] font-semibold text-white">
                    <span className="text-rarity-legendary">★</span> {pkg.stars}
                    <span className="text-[10px] font-normal text-muted">Stars</span>
                  </div>
                  <Button size="sm" onClick={() => void startPurchase(pkg)} disabled={busy}>
                    Купить
                  </Button>
                </div>
              </motion.div>
            ))}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-white/35">
            Telegram Stars — единственный разрешённый способ оплаты цифровых товаров внутри Telegram. Купленный Gram нельзя
            использовать в кейсах, слотах, апгрейдах и ракетке.
          </p>
        </section>
      )}

      {tab === 'cosmetics' && (
        <section>
          <SectionTitle title="Косметика" subtitle="Известные товары: рамки и значки" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {data.cosmetics.map((cosmetic) => (
              <motion.div
                key={cosmetic.id}
                whileTap={{ scale: 0.99 }}
                className="relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-800 p-3"
              >
                <div className="flex h-20 items-center justify-center">
                  <div
                    className={`flex h-16 w-16 items-center justify-center rounded-full p-[3px] ${cosmetic.kind === 'frame' ? '' : 'rounded-2xl'}`}
                    style={{ background: cosmetic.preview }}
                  >
                    <div className={`flex h-full w-full items-center justify-center bg-ink-800 ${cosmetic.kind === 'frame' ? 'rounded-full' : 'rounded-xl'}`}>
                      {cosmetic.kind === 'badge' ? <BadgeCheck className="h-6 w-6 text-white/80" /> : <Palette className="h-6 w-6 text-white/80" />}
                    </div>
                  </div>
                </div>
                <div className="mt-1 truncate text-center text-[12px] font-semibold text-white">{cosmetic.name}</div>
                <div className="mt-0.5 line-clamp-2 min-h-[26px] text-center text-[9.5px] leading-snug text-muted">{cosmetic.description}</div>
                <div className="mt-2 flex items-center justify-center gap-1 text-[11px] font-semibold text-white/85">
                  <Sparkles className="h-3 w-3 text-rarity-legendary" />
                  {formatNumber(cosmetic.priceGram)}
                </div>
                <Button
                  size="sm"
                  className="mt-2"
                  variant={cosmetic.owned ? 'secondary' : 'gold'}
                  loading={equipping === cosmetic.id}
                  onClick={() => void handleCosmetic(cosmetic)}
                >
                  {cosmetic.owned ? 'Применить' : 'Купить'}
                </Button>
              </motion.div>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-white/35">
            Косметика не влияет на шансы игр. Покупка списывает Premium Gram и записывается в журнал операций.
          </p>
        </section>
      )}

      {tab === 'history' && (
        <section>
          <SectionTitle title="История покупок" subtitle="Идемпотентность по telegram_payment_charge_id" />
          {data.payments.length === 0 ? (
            <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-6 text-center">
              <ShoppingBag className="mx-auto mb-2 h-5 w-5 text-muted" />
              <div className="text-[12px] font-semibold text-white">Покупок пока нет</div>
              <p className="mt-1 text-[10.5px] text-muted">Выберите пакет Gram на вкладке «Пакеты Gram».</p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {data.payments.map((entry) => {
                const status = STATUS_LABELS[entry.status];
                return (
                  <div key={entry.id} className="flex items-center gap-2.5 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.05]">
                      <Star className="h-4 w-4 text-rarity-legendary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11.5px] font-medium text-white">{entry.title}</div>
                      <div className="text-[9.5px] text-muted">
                        {formatDate(entry.createdAt)} · {entry.stars} ★ · {formatNumber(entry.gram)} Gram
                      </div>
                    </div>
                    <span className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${status.className}`}>{status.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5">
        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white/85">
          <Info className="h-3.5 w-3.5 text-accent-400" /> Что важно знать
        </div>
        <ul className="mt-1.5 space-y-1 text-[10.5px] leading-relaxed text-muted">
          <li>• Gram — внутренняя валюта GramLOOT, а не TON или иной реальный актив.</li>
          <li>• Нет вывода средств, обмена на деньги и передачи валюты между пользователями.</li>
          <li>• Покупки фиксируются на сервере; повторная обработка одного charge_id невозможна.</li>
          <li>• Возвраты выполняются через refundStarPayment и отражаются в журнале платежей.</li>
        </ul>
      </section>

      <Modal
        open={Boolean(pendingPackage && payment)}
        onClose={() => void cancelPending()}
        dismissible={!busy && !waitingForPayment}
        title={data.mode === 'demo' ? 'Тестовый платёж' : 'Оплата в Telegram Stars'}
        subtitle={pendingPackage ? `${pendingPackage.title} · ${pendingPackage.gram} Gram` : undefined}
        size="sm"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" disabled={busy && !waitingForPayment} onClick={() => void cancelPending()}>
              Отмена
            </Button>
            {data.mode === 'demo' ? (
              <Button className="flex-1" loading={busy} onClick={() => void completeDemoPayment()}>
                Подтвердить тест
              </Button>
            ) : (
              <Button className="flex-1" disabled loading={waitingForPayment} icon={<Loader2 className="h-4 w-4 animate-spin" />}>
                Ожидаем
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-3 text-[11px] leading-relaxed text-muted">
          {data.mode === 'demo' ? (
            <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3 text-amber-200/90">
              Сервер работает без BOT_TOKEN, поэтому включён демо-режим. Подтверждение имитирует successful_payment и проходит
              ту же серверную проверку идемпотентности, что и реальная оплата.
            </div>
          ) : (
            <div className="rounded-xl border border-accent/20 bg-accent/[0.06] p-3 text-white/80">
              Счёт открыт в Telegram. Начисление произойдёт после того, как сервер получит{' '}
              <code className="rounded bg-white/10 px-1">successful_payment</code> и проверит сумму и валюту.
            </div>
          )}
          <div className="rounded-xl border border-white/5 bg-white/[0.03] p-3">
            <Row label="Товар" value={pendingPackage?.gram ? `${formatNumber(pendingPackage.gram)} Gram` : '—'} />
            <Row label="Цена" value={pendingPackage ? `${pendingPackage.stars} ★` : '—'} />
            <Row label="Валюта" value="XTR (Telegram Stars)" />
            <Row label="Назначение" value="косметика GramLOOT" />
          </div>
        </div>
      </Modal>

      <RewardOverlay
        open={Boolean(reward)}
        coins={undefined}
        title="Gram зачислен!"
        subtitle={reward?.title}
        actionLabel="Отлично"
        onClose={() => setReward(null)}
        extra={
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-rarity-legendary/25 bg-rarity-legendary/10 py-3">
            <Sparkles className="h-5 w-5 text-rarity-legendary" />
            <span className="text-2xl font-bold text-white">+{formatNumber(reward?.gram ?? 0)}</span>
            <span className="text-xs text-muted">Premium Gram</span>
          </div>
        }
      />

      {waitingForPayment && (
        <div className="fixed inset-x-0 bottom-24 z-30 mx-auto flex w-fit items-center gap-2 rounded-full border border-white/10 bg-ink-800 px-4 py-2 text-[11px] text-white/80 shadow-card">
          <Spinner />
          Проверяем подтверждение платежа…
          <Coins className="h-3.5 w-3.5 text-accent-400" />
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <span className="text-[10.5px] text-muted">{label}</span>
      <span className="text-[11px] font-medium text-white/85">{value}</span>
    </div>
  );
}
