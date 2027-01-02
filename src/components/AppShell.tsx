import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, ShieldCheck, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../state/AppContext';
import { useBackButton } from '../telegram/useTelegram';
import { BottomNav, SideNav } from './Navigation';
import { Logo } from './Logo';
import { Avatar } from './Avatar';
import { BalancePill } from './Common';
import { ToastHost } from './ToastHost';
import { cn } from '../lib/cn';

const TAB_PATHS = new Set(['/', '/cases', '/games', '/upgrades', '/inventory', '/profile']);

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { me, wallet, status, isDemoAccount } = useApp();
  const isTab = TAB_PATHS.has(location.pathname);
  const canGoBack = !isTab;

  useBackButton(canGoBack ? () => navigate(-1) : null);

  return (
    <div className="relative min-h-[100dvh] bg-ink-900">
      <SideNav />

      <div className="lg:pl-64">
        <div className="mx-auto w-full max-w-3xl pb-[calc(5.6rem+env(safe-area-inset-bottom))] lg:max-w-5xl lg:pb-10">
          <header className="sticky top-0 z-30 border-b border-white/[0.04] bg-ink-900/80 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-3 px-4 pb-2.5 pt-[max(0.65rem,env(safe-area-inset-top))] sm:px-6">
              <div className="flex items-center gap-2.5">
                {canGoBack ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => navigate(-1)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/80"
                    aria-label="Назад"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </motion.button>
                ) : (
                  <div className="lg:hidden">
                    <Logo compact />
                  </div>
                )}
                {!canGoBack && (
                  <div className="hidden lg:block">
                    <PageGreeting />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <BalancePill currency="coins" value={wallet.coins} />
                <Link to="/shop" className="relative" aria-label="Магазин Gram">
                  <BalancePill currency="gram" value={wallet.gram} />
                  <Sparkles className="absolute -right-1 -top-1 h-3 w-3 text-rarity-legendary" aria-hidden />
                </Link>
                {me?.user.isAdmin && (
                  <Link
                    to="/admin"
                    className="hidden h-8 w-8 items-center justify-center rounded-full border border-rose-400/30 bg-rose-500/10 text-rose-300 sm:flex"
                    aria-label="Админ-панель"
                  >
                    <ShieldCheck className="h-4 w-4" />
                  </Link>
                )}
                <Link to="/profile" aria-label="Профиль">
                  <Avatar
                    photoUrl={me?.user.photoUrl}
                    name={me?.user.firstName ?? 'Гость'}
                    size={32}
                    frameId={me?.user.equippedFrame}
                    isPremium={me?.user.isPremium}
                  />
                </Link>
              </div>
            </div>
            {isDemoAccount && status === 'ready' && (
              <div className="flex items-center justify-center gap-1.5 border-t border-white/[0.04] bg-accent/[0.06] px-3 py-1 text-[10px] text-accent-400/90">
                <Bell className="h-3 w-3" />
                Демо-режим: вы не в Telegram. Данные сохраняются на сервере.
              </div>
            )}
          </header>

          <AnimatePresence mode="wait" initial={false}>
            <motion.main
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className={cn('relative z-10 min-h-[60dvh]', isTab ? 'px-4 pb-4 pt-4 sm:px-6' : 'px-4 pb-6 pt-3 sm:px-6')}
            >
              {children}
            </motion.main>
          </AnimatePresence>
        </div>
      </div>

      <BottomNav />
      <ToastHost />
    </div>
  );
}

function PageGreeting() {
  const { me } = useApp();
  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Доброй ночи' : hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';
  return (
    <div className="flex items-center gap-3">
      <div>
        <div className="text-[11px] uppercase tracking-[0.18em] text-muted">{greeting}</div>
        <div className="text-sm font-semibold text-white">{me?.user.firstName ?? 'Игрок'}</div>
      </div>
    </div>
  );
}
