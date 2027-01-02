import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Backpack, Coins, Gift, Info, ShoppingBag, Sparkles, Timer } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { useAsync } from '../hooks/useAsync';
import { useCountdown } from '../hooks/useCountdown';
import { api } from '../services/api';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { Button } from '../components/Button';
import { HeroCaseBanner, ModeGrid } from '../components/GameBanners';
import { SectionTitle, BalancePill } from '../components/Common';
import { ItemImage } from '../components/ItemImage';
import { RarityBadge } from '../components/RarityBadge';
import { Skeleton } from '../components/Skeleton';
import { formatCompact, formatNumber, timeAgo } from '../lib/format';
import { haptic } from '../telegram/sdk';
import type { Item } from '../types';

export function HomePage() {
  const { me, wallet, claimDailyBonus, isDemoAccount } = useApp();
  const navigate = useNavigate();
  const [claiming, setClaiming] = useState(false);
  const daily = me?.dailyBonus;
  const countdown = useCountdown(daily && !daily.available ? daily.availableAt : null);

  const items = useAsync(() => api.items(), []);
  const drops = useAsync(() => api.recentDrops(), []);
  const bestItems = useMemo(() => (items.data?.items ?? []).slice().sort((a, b) => b.valueCoins - a.valueCoins).slice(0, 8), [items.data]);

  const handleClaim = async () => {
    setClaiming(true);
    try {
      await claimDailyBonus();
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Баланс */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-ink-800 p-4 sm:p-5"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_120%_at_90%_-10%,rgba(34,158,217,0.35),transparent_60%)]" />
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-white/[0.06]" />
        <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full border border-white/[0.08]" />

        <div className="relative flex items-start justify-between gap-3">
          <div>
            <div className="label">Баланс GramLOOT</div>
            <div className="mt-1 flex items-end gap-2">
              <span className="text-[34px] font-extrabold leading-none tracking-tight text-white">
                <AnimatedNumber value={wallet.coins} />
              </span>
              <span className="mb-1 flex items-center gap-1 text-xs font-medium text-muted">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[9px] font-bold text-white">G</span>
                Gram-монет
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <BalancePill currency="gram" value={wallet.gram} onClick={() => navigate('/shop')} compact />
              <span className="chip text-[10px]">
                <Backpack className="h-3 w-3" /> {me?.inventory.total ?? 0} предметов
              </span>
            </div>
          </div>
          <div className="relative hidden h-20 w-20 flex-none items-center justify-center sm:flex">
            <div className="absolute inset-0 animate-pulseGlow rounded-full bg-accent/20 blur-xl" />
            <img src="/art/cases/royal.svg" alt="" className="relative h-20 w-20 object-contain" loading="lazy" />
          </div>
        </div>

        <div className="relative mt-4 grid grid-cols-2 gap-2">
          <Button
            variant="primary"
            icon={<Gift className="h-4 w-4" />}
            loading={claiming}
            disabled={!daily?.available}
            onClick={() => void handleClaim()}
          >
            {daily?.available ? `Бонус +${formatCompact(daily.amount)}` : `Через ${countdown.formatted}`}
          </Button>
          <Button variant="secondary" icon={<ShoppingBag className="h-4 w-4" />} onClick={() => navigate('/shop')}>
            Магазин Gram
          </Button>
        </div>

        <div className="relative mt-3 flex items-center gap-1.5 text-[10px] text-white/45">
          <Info className="h-3 w-3 flex-none" />
          Gram-монеты — виртуальная валюта. Реальные ставки и вывод средств отсутствуют.
        </div>
      </motion.section>

      {/* Быстрые действия */}
      <section className="grid grid-cols-4 gap-2">
        {[
          { label: 'Кейсы', icon: '📦', to: '/cases' },
          { label: 'Слоты', icon: '🎰', to: '/games/slots' },
          { label: 'Ракетка', icon: '🚀', to: '/games/rocket' },
          { label: 'Апгрейд', icon: '⬆️', to: '/upgrades' },
        ].map((action) => (
          <Link
            key={action.to}
            to={action.to}
            onClick={() => haptic('light')}
            className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-1 py-3 transition-colors active:bg-white/[0.07]"
          >
            <span className="text-xl">{action.icon}</span>
            <span className="text-[10.5px] font-medium text-white/85">{action.label}</span>
          </Link>
        ))}
      </section>

      {/* Главный баннер игровых режимов */}
      <HeroCaseBanner />

      <section>
        <SectionTitle
          title="Игровые режимы"
          subtitle="Каждый режим — отдельная механика и собственная математика"
          action={
            <Link to="/games" className="flex items-center gap-1 text-[11px] font-medium text-accent-400">
              Все <ArrowRight className="h-3 w-3" />
            </Link>
          }
        />
        <ModeGrid />
      </section>

      {/* Последние дропы */}
      <section>
        <SectionTitle title="Последние дропы" subtitle="Что выпало другим игрокам" />
        {drops.loading ? (
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-20 w-32 flex-none rounded-2xl" />
            ))}
          </div>
        ) : (drops.data?.drops.length ?? 0) === 0 ? (
          <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-4 text-center text-[11px] text-muted">
            Пока нет дропов. Откройте первый кейс — и он появится здесь.
          </div>
        ) : (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {drops.data?.drops.map((drop, index) => (
              <div
                key={`${drop.item.id}-${drop.at}-${index}`}
                className="flex w-[168px] flex-none items-center gap-2 rounded-2xl border border-white/[0.06] bg-ink-800/70 p-2"
              >
                <ItemImage src={drop.item.imageUrl} alt={drop.item.name} rarity={drop.item.rarity} size={40} glow={false} />
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-semibold text-white">{drop.item.name}</div>
                  <div className="truncate text-[9.5px] text-muted">{drop.userName}</div>
                  <div className="mt-0.5 text-[9px] text-white/35">{timeAgo(drop.at)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Топ предметов */}
      <section>
        <SectionTitle
          title="Топ коллекции"
          subtitle="Самые ценные предметы каталога"
          action={
            <Link to="/inventory" className="flex items-center gap-1 text-[11px] font-medium text-accent-400">
              Инвентарь <ArrowRight className="h-3 w-3" />
            </Link>
          }
        />
        {items.loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-36 rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
            {bestItems.map((item: Item) => (
              <Link
                key={item.id}
                to="/inventory"
                className="flex w-[132px] flex-none flex-col items-center rounded-2xl border border-white/[0.06] bg-ink-800/70 p-2.5 sm:w-auto"
              >
                <ItemImage src={item.imageUrl} alt={item.name} rarity={item.rarity} size={68} />
                <div className="mt-1.5 w-full truncate text-center text-[11px] font-semibold text-white">{item.name}</div>
                <div className="mt-1 flex w-full items-center justify-between gap-1">
                  <RarityBadge rarity={item.rarity} showIcon={false} />
                  <span className="flex items-center gap-0.5 text-[10px] font-semibold text-white/80">
                    <Coins className="h-2.5 w-2.5 text-accent-400" />
                    {formatCompact(item.valueCoins)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Демо-подсказка / безопасность */}
      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-lg bg-accent/10">
            <Sparkles className="h-3.5 w-3.5 text-accent-400" />
          </span>
          <div className="text-[11px] leading-relaxed text-muted">
            <div className="font-semibold text-white/85">
              {isDemoAccount ? 'Демо-аккаунт GramLOOT' : 'Подключено через Telegram'}
            </div>
            {isDemoAccount
              ? 'Вы играете в демо-режиме: сервер сохраняет баланс и инвентарь, но авторизация упрощена. Откройте Mini App через бота для проверки initData.'
              : 'Ваш Telegram ID подтверждён на сервере через HMAC-подпись initData. Все результаты игр определяет сервер.'}
            {me && (
              <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-white/40">
                <Timer className="h-3 w-3" />
                Сессия до {new Date(new Date(me.user.createdAt).getTime() + 30 * 86_400_000).toLocaleDateString('ru-RU')} ·{' '}
                {formatNumber(me.inventory.total)} предметов
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
