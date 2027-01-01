import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { User, Crown, Coins, Package, TrendingUp, Dices, Gift, ChevronsUp, Rocket, Star, Lock, Check } from 'lucide-react';
import { useGame, type Page } from '../store/GameContext';
import { fmt, timeAgo } from '../lib/format';
import { RARITY_META } from '../lib/data';
import { ACHIEVEMENTS } from '../lib/achievements';
import { getTelegramProfile } from '../lib/telegram';
import { Avatar } from '../components/Layout';
import { ItemVisual, RarityBadge } from '../components/ItemArt';
import { useNftCatalog, resolveOwnedItem } from '../lib/nft';
import { PageHeader, StatRow, HistoryList, EmptyState } from '../components/UI';
import type { GameKind, Rarity } from '../lib/types';

const GAME_LABELS: Record<GameKind, { name: string; icon: typeof Dices; page: Page }> = {
  slots: { name: 'Слоты', icon: Dices, page: 'slots' },
  cases: { name: 'Кейсы', icon: Gift, page: 'cases' },
  upgrade: { name: 'Апгрейды', icon: ChevronsUp, page: 'upgrades' },
  rocket: { name: 'Ракетка', icon: Rocket, page: 'rocket' },
};

export default function Profile() {
  const { save, sellItem, go, balance } = useGame();
  const profile = getTelegramProfile();
  const [tab, setTab] = useState<'inventory' | 'achievements' | 'history'>('inventory');
  const [invFilter, setInvFilter] = useState<string>('all');
  const nftCatalog = useNftCatalog();

  const totalPlays = save.stats.slots.plays + save.stats.cases.plays + save.stats.upgrade.plays + save.stats.rocket.plays;
  const totalWins = save.stats.slots.wins + save.stats.cases.wins + save.stats.upgrade.wins + save.stats.rocket.wins;
  const winRate = totalPlays > 0 ? Math.round((totalWins / totalPlays) * 100) : 0;
  const biggest = Math.max(save.stats.slots.biggestWin, save.stats.cases.biggestWin, save.stats.upgrade.biggestWin, save.stats.rocket.biggestWin);
  const inventoryValue = save.inventory.reduce((a, i) => a + (resolveOwnedItem(i, nftCatalog.records)?.value ?? 0), 0);

  const rarities = useMemo(() => {
    const counts = new Map<string, number>();
    save.inventory.forEach((i) => counts.set(i.itemId, (counts.get(i.itemId) ?? 0) + 1));
    return counts;
  }, [save.inventory]);

  const filteredInventory = invFilter === 'all'
    ? save.inventory
    : save.inventory.filter((i) => resolveOwnedItem(i, nftCatalog.records)?.rarity === invFilter);

  const unlockedCount = ACHIEVEMENTS.filter((a) => a.progress(save) >= 1).length;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Профиль" subtitle="Твой аватар, баланс, инвентарь и статистика" icon={<User size={22} />} />

      {/* Шапка профиля */}
      <section className="relative overflow-hidden rounded-[28px] border border-accent/25 bg-gradient-to-br from-[#14304f] via-[#10253e] to-[#0c1a2c] p-5 sm:p-6 shadow-card">
        <div className="stars-bg absolute inset-0 opacity-50 pointer-events-none" />
        <Crown size={160} className="absolute -right-8 -bottom-10 text-accent/10 rotate-12 pointer-events-none" fill="currentColor" />
        <div className="relative flex flex-wrap items-center gap-4">
          <div className="relative">
            <Avatar size={76} profile={profile} />
            {profile.isPremium && (
              <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 border-2 border-[#0c1a2c] flex items-center justify-center text-white">
                <Crown size={12} fill="currentColor" />
              </span>
            )}
          </div>
          <div className="flex-1 min-w-[180px]">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-2xl font-black">
                {profile.firstName}{profile.lastName ? ` ${profile.lastName}` : ''}
              </h2>
              {profile.isPremium && (
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-amber-400/20 text-amber-300 border border-amber-400/40 rounded-full px-2 py-0.5">
                  <Crown size={11} fill="currentColor" /> Premium
                </span>
              )}
              <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 border ${profile.inTelegram ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30' : 'bg-panel2 text-muted border-line'}`}>
                {profile.inTelegram ? 'Telegram Mini App' : 'Демо-режим браузера'}
              </span>
            </div>
            <div className="text-sm text-muted mt-0.5">@{profile.username ?? 'zxcuser'} · ID {profile.id}</div>
            <div className="text-xs text-soft mt-1">
              В GramLOOT с {new Date(save.createdAt).toLocaleDateString('ru-RU')} · только виртуальные монеты
            </div>
          </div>
          <div className="flex gap-2.5 flex-wrap">
            <div className="bg-black/30 border border-line rounded-2xl px-4 py-3 text-center min-w-[120px]">
              <div className="text-[10px] font-bold text-muted uppercase tracking-wide flex items-center gap-1 justify-center">
                <Coins size={12} className="text-amber-300" /> Баланс
              </div>
              <div className="text-xl font-black mt-0.5">{fmt(balance)}</div>
            </div>
            <div className="bg-black/30 border border-line rounded-2xl px-4 py-3 text-center min-w-[120px]">
              <div className="text-[10px] font-bold text-muted uppercase tracking-wide flex items-center gap-1 justify-center">
                <Package size={12} className="text-accent2" /> Инвентарь
              </div>
              <div className="text-xl font-black mt-0.5">{save.inventory.length} <span className="text-xs text-muted font-bold">предм.</span></div>
            </div>
            <div className="bg-black/30 border border-line rounded-2xl px-4 py-3 text-center min-w-[120px]">
              <div className="text-[10px] font-bold text-muted uppercase tracking-wide">Ценность</div>
              <div className="text-xl font-black mt-0.5 text-amber-300">{fmt(inventoryValue)}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Статистика */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Всего раундов', value: fmt(totalPlays), sub: `${totalWins} побед` },
          { label: 'Процент побед', value: `${winRate}%`, sub: 'по всем играм' },
          { label: 'Крупнейший выигрыш', value: fmt(biggest), sub: 'монет за раунд' },
          { label: 'Достижений', value: `${unlockedCount}/${ACHIEVEMENTS.length}`, sub: 'открыто' },
        ].map((c) => (
          <div key={c.label} className="bg-panel border border-line rounded-[22px] p-4 shadow-soft">
            <div className="text-[11px] font-bold text-muted uppercase tracking-wide">{c.label}</div>
            <div className="text-2xl font-black mt-1">{c.value}</div>
            <div className="text-xs text-soft mt-0.5">{c.sub}</div>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-2 bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft h-fit">
          <h3 className="font-extrabold flex items-center gap-2 mb-2">
            <TrendingUp size={18} className="text-accent2" /> Статистика по играм
          </h3>
          {(Object.entries(GAME_LABELS) as [GameKind, (typeof GAME_LABELS)[GameKind]][]).map(([kind, meta]) => {
            const st = save.stats[kind];
            const Icon = meta.icon;
            const rate = st.plays > 0 ? Math.round((st.wins / st.plays) * 100) : 0;
            return (
              <button key={kind} onClick={() => go(meta.page)} className="w-full text-left group">
                <div className="flex items-center gap-2.5 py-2">
                  <span className="w-8 h-8 rounded-xl bg-panel2 border border-line flex items-center justify-center text-accent2 group-hover:border-accent/50 transition">
                    <Icon size={15} />
                  </span>
                  <span className="font-bold text-sm flex-1">{meta.name}</span>
                  <span className="text-xs text-muted">{st.plays} игр · {rate}% побед</span>
                </div>
                <div className="pr-1 pb-1">
                  <StatRow label="Поставлено / выиграно" value={`${fmt(st.totalBet)} / ${fmt(st.totalWon)}`} />
                  <StatRow label="Крупнейший выигрыш" value={fmt(st.biggestWin)} accent />
                </div>
              </button>
            );
          })}
          <div className="mt-2 pt-3 border-t border-line text-xs text-muted leading-relaxed">
            Серия ежедневных бонусов: <b className="text-white">{save.daily.streak} дн.</b> ·
            Промокодов активировано: <b className="text-white">{save.claimedPromos.length}</b> ·
            Заданий выполнено: <b className="text-white">{save.claimedTasks.length}</b>
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-col gap-4">
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'inventory', label: `Инвентарь (${save.inventory.length})` },
                { id: 'achievements', label: `Достижения (${unlockedCount}/${ACHIEVEMENTS.length})` },
                { id: 'history', label: 'История игр' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`shrink-0 px-4 h-10 rounded-full font-bold text-sm transition active:scale-95 ${
                  tab === t.id ? 'btn-primary text-white' : 'bg-panel border border-line text-muted hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'history' && (
            <div className="bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
              <HistoryList limit={20} />
            </div>
          )}

          {tab === 'achievements' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ACHIEVEMENTS.map((a) => {
                const p = a.progress(save);
                const done = p >= 1;
                return (
                  <div key={a.id} className={`rounded-[22px] border p-4 shadow-soft ${done ? 'bg-panel border-amber-400/35' : 'bg-panel border-line opacity-90'}`}>
                    <div className="flex items-start gap-3">
                      <span className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xl shrink-0 border ${done ? 'bg-amber-400/20 border-amber-400/50' : 'bg-panel2 border-line grayscale opacity-60'}`}>
                        {done ? a.emoji : <Lock size={17} className="text-muted" />}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="font-extrabold text-sm flex items-center gap-1.5">
                          {a.title}
                          {done && <Check size={14} className="text-emerald-300" strokeWidth={3} />}
                        </div>
                        <div className="text-xs text-muted mt-0.5 leading-snug">{a.desc}</div>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-panel3 overflow-hidden mt-3 border border-line">
                      <motion.div
                        className={`h-full ${done ? 'bg-gradient-to-r from-amber-300 to-orange-400' : 'bg-gradient-to-r from-[#229ed9] to-[#2aabee]'}`}
                        animate={{ width: `${Math.round(p * 100)}%` }}
                        transition={{ type: 'spring', stiffness: 90, damping: 20 }}
                      />
                    </div>
                    <div className="text-[11px] font-bold text-muted mt-1.5">{a.doneText(save)} · {Math.round(p * 100)}%</div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'inventory' && (
            save.inventory.length === 0 ? (
              <EmptyState
                icon={<Package size={28} />}
                title="Инвентарь пуст"
                text="Открывай кейсы, делай апгрейды — предметы появятся здесь. Их можно продавать за монеты."
                action={
                  <button onClick={() => go('cases')} className="btn-primary text-white font-bold px-5 h-11 rounded-2xl inline-flex items-center gap-1.5 mt-1 active:scale-95">
                    <Gift size={17} /> К кейсам
                  </button>
                }
              />
            ) : (
              <div>
                <div className="flex gap-1.5 flex-wrap mb-3">
                  <button
                    onClick={() => setInvFilter('all')}
                    className={`px-3 h-8 rounded-full text-xs font-bold transition active:scale-95 ${invFilter === 'all' ? 'pill-active text-white' : 'bg-panel border border-line text-muted'}`}
                  >
                    Все ({save.inventory.length})
                  </button>
                  {(Object.entries(RARITY_META) as [Rarity, (typeof RARITY_META)[Rarity]][]).map(([rarity, meta]) => {
                    const count = save.inventory.filter((i) => resolveOwnedItem(i, nftCatalog.records)?.rarity === rarity).length;
                    if (count === 0) return null;
                    return (
                      <button
                        key={rarity}
                        onClick={() => setInvFilter(rarity)}
                        className={`px-3 h-8 rounded-full text-xs font-bold transition active:scale-95 inline-flex items-center gap-1.5 ${invFilter === rarity ? 'pill-active text-white' : 'bg-panel border border-line text-muted'}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: meta.color }} />
                        {meta.label} ({count})
                      </button>
                    );
                  })}
                </div>

                {rarities.size > 0 && invFilter === 'all' && (
                  <div className="text-xs text-muted mb-3">
                    Уникальных предметов: <b className="text-white">{rarities.size}</b> · дубликаты можно продать или пустить в апгрейд
                    <Star size={0} />
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {filteredInventory.map((owned) => {
                    const item = resolveOwnedItem(owned, nftCatalog.records);
                    if (!item) return null;
                    return (
                      <motion.div key={owned.uid} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="bg-panel2 border border-line rounded-2xl p-3 flex flex-col items-center text-center gap-2">
                        <ItemVisual item={item} records={nftCatalog.records} size={64} />
                        <div className="font-bold text-sm leading-tight line-clamp-2 min-h-[36px]">{item.name}</div>
                        <div className="text-[11px] text-soft">{owned.source} · {timeAgo(owned.obtainedAt)}</div>
                        <RarityBadge rarity={item.rarity} small />
                        <div className="flex gap-1.5 w-full mt-1">
                          <button onClick={() => go('upgrades')} className="flex-1 h-9 rounded-xl bg-panel3 border border-line text-xs font-bold hover:border-fuchsia-400/60 hover:text-fuchsia-200 active:scale-95 transition" title="Использовать в апгрейде">
                            Апгрейд
                          </button>
                          <button onClick={() => sellItem(owned.uid)} className="flex-1 h-9 rounded-xl bg-panel3 border border-line text-xs font-bold hover:border-amber-400/60 hover:text-amber-200 active:scale-95 transition">
                            Продать {fmt(item.value)}
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
                {filteredInventory.length === 0 && (
                  <p className="text-sm text-muted text-center py-6">В этой редкости предметов нет.</p>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
