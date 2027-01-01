import { useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home, Dices, Gift, ChevronsUp, Rocket, Star, Users, User, Settings as SettingsIcon,
  Bell, Plus, Send, Crown, ChevronDown, Lock,
} from 'lucide-react';
import { useGame, type Page } from '../store/GameContext';
import { fmt } from '../lib/format';
import { getTelegramProfile } from '../lib/telegram';

export const NAV: { page: Page; label: string; icon: typeof Home }[] = [
  { page: 'home', label: 'Главная', icon: Home },
  { page: 'slots', label: 'Слоты', icon: Dices },
  { page: 'cases', label: 'Кейсы', icon: Gift },
  { page: 'upgrades', label: 'Апгрейды', icon: ChevronsUp },
  { page: 'rocket', label: 'Ракетка', icon: Rocket },
  { page: 'bonuses', label: 'Бонусы', icon: Star },
  { page: 'referrals', label: 'Рефералы', icon: Users },
  { page: 'profile', label: 'Профиль', icon: User },
  { page: 'settings', label: 'Настройки', icon: SettingsIcon },
  { page: 'admin', label: 'Админка NFT', icon: Lock },
];

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="relative w-10 h-10 shrink-0">
        <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[#2aabee] to-[#1e6fd9] shadow-glow" />
        <div className="absolute inset-0 flex items-center justify-center text-white">
          <Send size={20} fill="white" strokeWidth={1} className="-rotate-12 translate-x-[1px]" />
        </div>
        <div
          className="absolute -inset-1.5 rounded-full border-2 border-accent/50"
          style={{ transform: 'rotateX(68deg) rotateZ(-18deg)', borderRadius: '50%' }}
        />
      </div>
      {!compact && (
        <div className="leading-none">
          <div className="text-lg font-black tracking-tight logo-grad">GramLOOT</div>
          {!compact && <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-soft mt-0.5">mini app · loot game</div>}
        </div>
      )}
    </div>
  );
}

export function Avatar({ size = 38, profile }: { size?: number; profile?: ReturnType<typeof getTelegramProfile> }) {
  const p = profile ?? getTelegramProfile();
  if (p.photoUrl) {
    return (
      <img
        src={p.photoUrl}
        alt={p.firstName}
        style={{ width: size, height: size }}
        className="rounded-full object-cover border-2 border-accent/50 shrink-0"
      />
    );
  }
  const initials = (p.firstName || 'G').slice(0, 1).toUpperCase();
  return (
    <div
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      className="rounded-full shrink-0 flex items-center justify-center font-black text-white border-2 border-accent/50"
    >
      <span
        className="w-full h-full rounded-full flex items-center justify-center"
        style={{
          background:
            'radial-gradient(circle at 32% 28%, #7dd3fc, #2aabee 45%, #1e6fd9 80%)',
          textShadow: '0 1px 3px rgba(0,0,0,.4)',
        }}
      >
        {initials}
      </span>
    </div>
  );
}

function BalancePill() {
  const { balance, go, pushToast, save } = useGame();
  return (
    <div className="flex items-center gap-1 bg-panel border border-line rounded-full pl-3 pr-1 py-1 shadow-soft">
      <span className="text-accent2">
        <Send size={15} fill="currentColor" strokeWidth={1} className="-rotate-12" />
      </span>
      <button onClick={() => go('bonuses')} className="font-extrabold text-[15px] tabular-nums hover:text-accent2 transition" title="Баланс виртуальных монет">
        {fmt(balance)}
      </button>
      <button
        onClick={() => {
          go('bonuses');
          pushToast({ title: 'Забери бонус', text: 'Ежедневный бонус, промокоды и задания — в разделе «Бонусы»', kind: 'info' });
        }}
        className="w-7 h-7 rounded-full btn-primary text-white flex items-center justify-center active:scale-90 transition"
        aria-label="Пополнить баланс бонусами"
      >
        <Plus size={15} strokeWidth={3} />
      </button>
      <span className="hidden">{save.inventory.length}</span>
    </div>
  );
}

export function TopBar() {
  const profile = getTelegramProfile();
  const { go, pushToast } = useGame();
  return (
    <header className="sticky top-0 z-40 backdrop-blur-xl topbar-bg border-b border-line">
      <div className="max-w-[1280px] mx-auto px-3 sm:px-5 h-[60px] flex items-center gap-2.5">
        <div className="lg:hidden">
          <Logo compact />
        </div>
        <BalancePill />
        <div className="flex-1" />
        <button
          onClick={() => go('profile')}
          className="flex items-center gap-2 bg-panel border border-line rounded-full pl-1 pr-2.5 py-1 hover:border-accent/50 transition active:scale-95"
        >
          <Avatar size={32} profile={profile} />
          <span className="text-sm font-bold max-w-[110px] truncate hidden min-[400px]:inline">
            @{profile.username ?? 'zxcuser'}
          </span>
          <ChevronDown size={14} className="text-muted" />
        </button>
        <button
          onClick={() =>
            pushToast({
              title: 'Уведомления',
              text: profile.inTelegram
                ? 'Новости можно подключить через бота @GramLOOTBot'
                : 'Демо-режим браузера: уведомления придут, когда откроешь GramLOOT в Telegram',
              kind: 'info',
            })
          }
          className="relative w-10 h-10 rounded-full bg-panel border border-line flex items-center justify-center hover:border-accent/50 active:scale-90 transition"
          aria-label="Уведомления"
        >
          <Bell size={17} />
          <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[var(--panel)]" />
        </button>
      </div>
    </header>
  );
}

export function Sidebar() {
  const { page, go, save } = useGame();
  const readyBonus = save.daily.lastClaimDate !== new Date().toISOString().slice(0, 10);
  return (
    <aside className="hidden lg:flex flex-col w-[248px] shrink-0 sticky top-0 h-dvh border-r border-line bg-panel/60 backdrop-blur px-4 py-5">
      <div className="px-1 mb-6">
        <Logo />
      </div>
      <nav className="flex flex-col gap-1">
        {NAV.map((n) => {
          const active = page === n.page;
          const Icon = n.icon;
          return (
            <button
              key={n.page}
              onClick={() => go(n.page)}
              className={`relative flex items-center gap-3 px-4 h-11 rounded-2xl font-semibold text-[15px] transition active:scale-[0.98] ${
                active ? 'btn-primary text-white' : 'text-muted hover:text-white hover:bg-panel2'
              }`}
            >
              <Icon size={19} strokeWidth={active ? 2.4 : 2} />
              {n.label}
              {n.page === 'bonuses' && readyBonus && !active && (
                <span className="ml-auto w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              )}
              {n.page === 'profile' && save.inventory.length > 0 && !active && (
                <span className="ml-auto text-[10px] font-extrabold bg-accent/25 text-accent2 px-1.5 py-0.5 rounded-full border border-accent/40">
                  {save.inventory.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto">
        <div className="relative overflow-hidden rounded-2xl border border-amber-400/25 bg-gradient-to-b from-amber-500/10 to-panel p-4">
          <Crown size={96} className="absolute -right-4 -bottom-4 text-amber-400/10 rotate-12" />
          <div className="flex items-center gap-2 text-amber-300 font-extrabold">
            <Crown size={18} fill="currentColor" /> VIP-статус
          </div>
          <p className="text-xs text-muted mt-1.5 leading-relaxed">
            Больше бонусов и крутых призов за активность в GramLOOT
          </p>
          <button
            onClick={() => go('bonuses')}
            className="mt-3 w-full h-9 rounded-xl bg-panel3 border border-line text-xs font-bold hover:border-amber-400/50 active:scale-95 transition"
          >
            Узнать подробнее
          </button>
        </div>
        <p className="text-[10px] text-soft text-center mt-3 leading-relaxed">
          Только виртуальная валюта.
          <br />
          Без реальных денег и вывода средств.
        </p>
      </div>
    </aside>
  );
}

export function BottomNav() {
  const { page, go } = useGame();
  const [moreOpen, setMoreOpen] = useState(false);
  const main = NAV.slice(0, 5); // Главная, Слоты, Кейсы, Апгрейды, Ракетка
  const more = NAV.slice(5); // Бонусы, Рефералы, Профиль, Настройки
  const moreActive = !main.some((n) => n.page === page);
  return (
    <>
      <AnimatePresence>
        {moreOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="lg:hidden fixed inset-0 z-40"
          >
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMoreOpen(false)} />
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              className="absolute inset-x-3 bottom-[76px] bg-panel border border-line rounded-[24px] p-3 shadow-card"
            >
              <div className="grid grid-cols-2 gap-2">
                {more.map((n) => {
                  const Icon = n.icon;
                  const active = page === n.page;
                  return (
                    <button
                      key={n.page}
                      onClick={() => {
                        setMoreOpen(false);
                        go(n.page);
                      }}
                      className={`flex items-center gap-3 px-4 h-12 rounded-2xl font-bold text-sm transition active:scale-95 ${active ? 'btn-primary text-white' : 'bg-panel2 border border-line text-muted hover:text-white'}`}
                    >
                      <Icon size={19} /> {n.label}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-panel/95 backdrop-blur-xl border-t border-line pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-6 h-[64px]">
        {main.map((n) => {
          const active = page === n.page;
          const Icon = n.icon;
          return (
            <button
              key={n.page}
              onClick={() => go(n.page)}
              className="relative flex flex-col items-center justify-center gap-1 active:scale-95 transition"
            >
              {active && (
                <motion.span
                  layoutId="bottom-pill"
                  className="absolute top-1.5 w-10 h-[3px] rounded-full bg-accent2 shadow-glow"
                  transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                />
              )}
              <Icon size={21} className={active ? 'text-accent2' : 'text-muted'} strokeWidth={active ? 2.4 : 2} />
              <span className={`text-[10px] font-bold ${active ? 'text-white' : 'text-muted'}`}>{n.label}</span>
            </button>
          );
        })}
        <button
          onClick={() => setMoreOpen((v) => !v)}
          className="relative flex flex-col items-center justify-center gap-1 active:scale-95 transition"
        >
          {moreActive && (
            <motion.span
              layoutId="bottom-pill"
              className="absolute top-1.5 w-10 h-[3px] rounded-full bg-accent2 shadow-glow"
              transition={{ type: 'spring', stiffness: 500, damping: 35 }}
            />
          )}
          <User size={21} className={moreActive || moreOpen ? 'text-accent2' : 'text-muted'} strokeWidth={moreActive || moreOpen ? 2.4 : 2} />
          <span className={`text-[10px] font-bold ${moreActive || moreOpen ? 'text-white' : 'text-muted'}`}>Ещё</span>
        </button>
      </div>
      </nav>
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh flex">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar />
        <main className="flex-1 w-full max-w-[1040px] mx-auto px-3 sm:px-5 pb-24 lg:pb-10 pt-4 sm:pt-5">
          {children}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
