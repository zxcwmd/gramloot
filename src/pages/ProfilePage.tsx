import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowDownRight,
  ArrowUpRight,
  Backpack,
  ChevronRight,
  Coins,
  Gamepad2,
  History,
  LogOut,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  UserRound,
  Wallet,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { api } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { useCountdown } from '../hooks/useCountdown';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { Toggle, EmptyState, SectionTitle, Segmented, Spinner } from '../components/Common';
import { RARITY_ORDER, rarityStyle } from '../lib/rarity';
import { formatDate, formatNumber, timeAgo } from '../lib/format';
import type { LedgerEntry } from '../types';

type LedgerTab = 'all' | 'coins' | 'gram';
type HistoryTab = 'operations' | 'games';

const LEDGER_LABELS: Record<string, string> = {
  seed_grant: 'Стартовый баланс',
  welcome_bonus: 'Приветственный бонус',
  daily_bonus: 'Ежедневный бонус',
  case_open: 'Открытие кейса',
  case_drop: 'Получен предмет',
  slots_bet: 'Ставка в слотах',
  slots_payout: 'Выигрыш в слотах',
  rocket_bet: 'Ставка в ракетке',
  rocket_payout: 'Выигрыш в ракетке',
  upgrade_success: 'Апгрейд',
  payment: 'Покупка Gram',
  payment_refund: 'Возврат платежа',
  cosmetic_purchase: 'Косметика',
  admin_adjustment: 'Корректировка админом',
};

export function ProfilePage() {
  const { me, wallet, reducedMotion, setReducedMotion, loginAs, logout, busy, claimDailyBonus, isDemoAccount } = useApp();
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('all');
  const [historyTab, setHistoryTab] = useState<HistoryTab>('operations');
  const [claiming, setClaiming] = useState(false);

  const ledger = useAsync(
    () => api.ledger(ledgerTab === 'all' ? undefined : ledgerTab, 80),
    [ledgerTab, me?.wallet.coins, me?.wallet.gram],
  );
  const rounds = useAsync(() => api.rounds(), [me?.wallet.coins]);

  const daily = me?.dailyBonus;
  const countdown = useCountdown(daily && !daily.available ? daily.availableAt : null);

  const handleClaim = useCallback(async () => {
    setClaiming(true);
    try {
      await claimDailyBonus();
      void ledger.reload();
    } finally {
      setClaiming(false);
    }
  }, [claimDailyBonus, ledger]);

  if (!me) return <Spinner label="Загружаем профиль" />;

  const user = me.user;
  const byRarity = me.inventory.byRarity;
  const maxRarityCount = Math.max(1, ...RARITY_ORDER.map((rarity) => byRarity[rarity] ?? 0));

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white">Профиль</h1>
        <p className="mt-0.5 text-xs text-muted">Аккаунт, баланс и история операций</p>
      </header>

      <section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-ink-800 p-4">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_100%_at_0%_0%,rgba(34,158,217,0.22),transparent_55%)]" />
        <div className="relative flex items-center gap-3">
          <Avatar photoUrl={user.photoUrl} name={user.firstName} size={62} frameId={user.equippedFrame} isPremium={user.isPremium} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-lg font-bold text-white">
                {user.firstName} {user.lastName ?? ''}
              </h2>
              {user.equippedBadge && <Star className="h-4 w-4 fill-rarity-legendary text-rarity-legendary" />}
            </div>
            <div className="truncate text-[11px] text-muted">{user.username ? `@${user.username}` : 'без username'}</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="chip text-[9.5px]">Telegram ID {user.telegramId}</span>
              {user.isAdmin && (
                <span className="chip border-rose-400/30 bg-rose-500/10 text-[9.5px] text-rose-300">
                  <ShieldCheck className="h-2.5 w-2.5" /> {user.role}
                </span>
              )}
              {isDemoAccount && <span className="chip border-accent/25 bg-accent/10 text-[9.5px] text-accent-400">demo</span>}
            </div>
          </div>
        </div>

        <div className="relative mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-accent/20 bg-accent/[0.08] p-3">
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-accent-400">
              <Coins className="h-3 w-3" /> Gram-монеты
            </div>
            <div className="mt-1 text-xl font-bold text-white">
              <AnimatedNumber value={wallet.coins} />
            </div>
            <div className="text-[9.5px] text-white/35">для игровых режимов</div>
          </div>
          <div className="rounded-2xl border border-rarity-legendary/20 bg-rarity-legendary/[0.08] p-3">
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-rarity-legendary">
              <Sparkles className="h-3 w-3" /> Premium Gram
            </div>
            <div className="mt-1 text-xl font-bold text-white">
              <AnimatedNumber value={wallet.gram} />
            </div>
            <div className="text-[9.5px] text-white/35">только для косметики</div>
          </div>
        </div>

        <div className="relative mt-3 grid grid-cols-3 gap-2">
          <Link to="/inventory" className="subtle-card flex flex-col items-center py-2.5 text-center">
            <Backpack className="h-4 w-4 text-accent-400" />
            <span className="mt-1 text-sm font-bold text-white">{me.inventory.total}</span>
            <span className="text-[9px] text-muted">предметов</span>
          </Link>
          <Link to="/shop" className="subtle-card flex flex-col items-center py-2.5 text-center">
            <ShoppingBag className="h-4 w-4 text-rarity-legendary" />
            <span className="mt-1 text-sm font-bold text-white">{me.inventory.bestItem ? formatNumber(me.inventory.bestItem.valueCoins) : 0}</span>
            <span className="text-[9px] text-muted">лучший дроп</span>
          </Link>
          <Link to="/games" className="subtle-card flex flex-col items-center py-2.5 text-center">
            <Gamepad2 className="h-4 w-4 text-emerald-400" />
            <span className="mt-1 text-sm font-bold text-white">4</span>
            <span className="text-[9px] text-muted">режима</span>
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5">
        <div className="flex items-center justify-between">
          <div className="text-[12px] font-semibold text-white">Распределение коллекции</div>
          <Link to="/inventory" className="flex items-center text-[10.5px] text-accent-400">
            инвентарь <ChevronRight className="h-3 w-3" />
          </Link>
        </div>
        <div className="mt-2 space-y-1.5">
          {RARITY_ORDER.map((rarity) => {
            const style = rarityStyle(rarity);
            const count = byRarity[rarity] ?? 0;
            return (
              <div key={rarity} className="flex items-center gap-2">
                <span className={`w-16 text-[10px] font-medium ${style.text}`}>{style.label}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${(count / maxRarityCount) * 100}%` }}
                    transition={{ duration: 0.6, delay: 0.05 }}
                    className="h-full rounded-full bg-current"
                    style={{ color: rarity === 'legendary' ? '#F5B544' : rarity === 'epic' ? '#A855F7' : rarity === 'rare' ? '#38BDF8' : rarity === 'uncommon' ? '#4ADE80' : '#9AA7B4' }}
                  />
                </div>
                <span className="w-6 text-right text-[10px] text-white/60">{count}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <SectionTitle title="Ежедневный бонус" subtitle="Бесплатные Gram-монеты для игр" />
        <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-ink-800 p-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/15">
            <Wallet className="h-5 w-5 text-accent-400" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white">+{formatNumber(daily?.amount ?? 2500)} G</div>
            <div className="text-[10.5px] text-muted">
              {daily?.available ? 'Бонус доступен' : `Следующий через ${countdown.formatted}`}
            </div>
          </div>
          <Button size="sm" loading={claiming} disabled={!daily?.available} onClick={() => void handleClaim()}>
            {daily?.available ? 'Получить' : 'Подождите'}
          </Button>
        </div>
      </section>

      <section>
        <SectionTitle title="История" subtitle="Все операции сохраняются на сервере" />
        <Segmented
          value={historyTab}
          onChange={setHistoryTab}
          options={[
            { value: 'operations', label: 'Операции' },
            { value: 'games', label: 'Игры' },
          ]}
          className="mb-2"
        />

        {historyTab === 'operations' ? (
          <>
            <Segmented
              value={ledgerTab}
              onChange={setLedgerTab}
              size="sm"
              options={[
                { value: 'all', label: 'Все' },
                { value: 'coins', label: 'Gram-монеты' },
                { value: 'gram', label: 'Premium Gram' },
              ]}
              className="mb-2"
            />
            {ledger.loading ? (
              <Spinner label="Загружаем операции" />
            ) : (ledger.data?.entries.length ?? 0) === 0 ? (
              <EmptyState title="Операций пока нет" description="Здесь появятся начисления и списания виртуальной валюты." icon={<History className="h-5 w-5" />} />
            ) : (
              <div className="space-y-1.5">
                {ledger.data?.entries.map((entry: LedgerEntry) => (
                  <LedgerRow key={entry.id} entry={entry} />
                ))}
              </div>
            )}
          </>
        ) : rounds.loading ? (
          <Spinner label="Загружаем раунды" />
        ) : (rounds.data?.rounds.length ?? 0) === 0 ? (
          <EmptyState title="Раундов пока нет" description="Сыграйте в любой режим — результаты появятся здесь." icon={<Gamepad2 className="h-5 w-5" />} />
        ) : (
          <div className="space-y-1.5">
            {rounds.data?.rounds.map((round) => {
              const profit = round.payout - round.bet;
              return (
                <div key={round.id} className="flex items-center gap-2.5 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.05] text-[10px] font-bold uppercase text-white/70">
                    {round.game.slice(0, 2)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11.5px] font-medium text-white">{gameLabel(round.game)}</div>
                    <div className="text-[9.5px] text-muted">{formatDate(round.createdAt)}</div>
                  </div>
                  <span className={`text-[11px] font-semibold ${profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {profit >= 0 ? '+' : ''}
                    {formatNumber(profit)} G
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <SectionTitle title="Настройки" subtitle="Интерфейс и аккаунт" />
        <div className="space-y-2">
          <Toggle
            checked={reducedMotion}
            onChange={setReducedMotion}
            label="Уменьшенные анимации"
            description="Отключает частицы, конфетти и лишние переходы. Уважает системную настройку."
          />
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/[0.03] px-3.5 py-3">
            <div>
              <div className="text-[13px] font-medium text-white">Способы оплаты</div>
              <div className="text-[11px] text-muted">{me.paymentsMode === 'demo' ? 'Демо-платежи (без реальных списаний)' : 'Telegram Stars (XTR)'}</div>
            </div>
            <Link to="/shop" className="chip text-[10px] text-accent-400">
              <ShoppingBag className="h-3 w-3" /> Магазин
            </Link>
          </div>
          {user.isAdmin && (
            <Link
              to="/admin"
              className="flex items-center justify-between rounded-2xl border border-rose-400/20 bg-rose-500/[0.06] px-3.5 py-3"
            >
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-rose-300" />
                <div>
                  <div className="text-[13px] font-medium text-white">Админ-панель</div>
                  <div className="text-[10.5px] text-muted">Права проверяются на сервере</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-white/40" />
            </Link>
          )}
        </div>
      </section>

      {isDemoAccount && (
        <section className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/85">
            <UserRound className="h-3.5 w-3.5 text-accent-400" /> Dev-аккаунты
          </div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
            Переключение доступно только при <code className="rounded bg-white/10 px-1">ALLOW_DEV_AUTH=true</code>. В продакшене
            авторизация выполняется по подписанному initData Telegram.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void loginAs('player')}>
              Демо-игрок
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void loginAs('admin')}>
              Администратор
            </Button>
          </div>
        </section>
      )}

      <section className="space-y-2">
        <Button fullWidth variant="secondary" icon={<LogOut className="h-4 w-4" />} onClick={() => void logout()}>
          Выйти из аккаунта
        </Button>
        <div className="text-center text-[9.5px] leading-relaxed text-white/25">
          GramLOOT v1.0 · виртуальная экономика · без реальных ставок, вывода средств и обмена монет на деньги.
          <br />
          Дата регистрации: {formatDate(user.createdAt, false)}
        </div>
      </section>
    </div>
  );
}

function LedgerRow({ entry }: { entry: LedgerEntry }) {
  const positive = entry.delta >= 0;
  const label = LEDGER_LABELS[entry.type] ?? entry.type;
  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex items-center gap-2.5 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2"
    >
      <span
        className={`flex h-7 w-7 flex-none items-center justify-center rounded-lg ${
          positive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
        }`}
      >
        {positive ? <ArrowDownRight className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[11.5px] font-medium text-white">{label}</div>
        <div className="truncate text-[9.5px] text-muted">{entry.note ?? timeAgo(entry.createdAt)}</div>
      </div>
      <div className="text-right">
        <div className={`text-[11.5px] font-semibold ${positive ? 'text-emerald-400' : 'text-rose-400'}`}>
          {positive ? '+' : ''}
          {formatNumber(entry.delta)}
        </div>
        <div className="text-[9px] text-white/30">{entry.currency === 'coins' ? 'G' : 'premium'}</div>
      </div>
    </motion.div>
  );
}

function gameLabel(game: string): string {
  const labels: Record<string, string> = {
    case: 'Кейс',
    slots: 'Слоты',
    upgrade: 'Апгрейд',
    rocket: 'Ракетка',
    rocket_bet: 'Ракетка',
  };
  return labels[game] ?? game;
}
