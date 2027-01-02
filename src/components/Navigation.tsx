import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Backpack, Gamepad2, House, Package, Sparkles, TrendingUp, User, Wand2 } from 'lucide-react';
import { cn } from '../lib/cn';
import { haptic } from '../telegram/sdk';
import { useApp } from '../state/AppContext';
import { Logo } from './Logo';
import { Avatar } from './Avatar';
import { BalancePill } from './Common';
import { formatNumber } from '../lib/format';

export const NAV_ITEMS = [
  { to: '/', label: 'Главная', icon: House },
  { to: '/cases', label: 'Кейсы', icon: Package },
  { to: '/games', label: 'Игры', icon: Gamepad2 },
  { to: '/upgrades', label: 'Апгрейды', icon: TrendingUp },
  { to: '/inventory', label: 'Инвентарь', icon: Backpack },
  { to: '/profile', label: 'Профиль', icon: User },
] as const;

function isActivePath(pathname: string, to: string): boolean {
  if (to === '/') return pathname === '/';
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function BottomNav() {
  const location = useLocation();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 lg:hidden">
      <div className="mx-auto max-w-xl px-2 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
        <div className="flex items-stretch justify-between gap-0.5 rounded-2xl border border-white/10 bg-ink-850/95 px-1 py-1.5 shadow-[0_-8px_30px_-10px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          {NAV_ITEMS.map((item) => {
            const active = isActivePath(location.pathname, item.to);
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => haptic('selection')}
                className={cn(
                  'relative flex flex-1 flex-col items-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[9.5px] font-medium transition-colors',
                  active ? 'text-white' : 'text-muted',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="bottom-nav-active"
                    className="absolute inset-0 rounded-xl border border-accent/20 bg-accent/10"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  />
                )}
                <Icon className={cn('relative h-[19px] w-[19px]', active ? 'text-accent-400' : 'text-muted')} strokeWidth={2.1} />
                <span className="relative leading-none">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

export function SideNav() {
  const location = useLocation();
  const { me, wallet } = useApp();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/5 bg-ink-900/80 px-4 py-6 backdrop-blur-xl lg:flex">
      <Logo />
      <div className="mt-6 rounded-2xl border border-white/5 bg-white/[0.03] p-3">
        <div className="flex items-center gap-2.5">
          <Avatar photoUrl={me?.user.photoUrl} name={me?.user.firstName ?? 'Гость'} size={38} frameId={me?.user.equippedFrame} />
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-white">{me?.user.firstName ?? 'Гость'}</div>
            <div className="truncate text-[11px] text-muted">{me?.user.username ? `@${me.user.username}` : 'GramLOOT player'}</div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <BalancePill currency="coins" value={wallet.coins} compact />
          <BalancePill currency="gram" value={wallet.gram} compact />
        </div>
      </div>

      <nav className="mt-6 flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const active = isActivePath(location.pathname, item.to);
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                active ? 'bg-accent/12 text-white ring-1 ring-accent/20' : 'text-muted hover:bg-white/[0.04] hover:text-white',
              )}
            >
              <Icon className={cn('h-[18px] w-[18px]', active ? 'text-accent-400' : 'text-muted')} />
              {item.label}
            </NavLink>
          );
        })}
        <NavLink
          to="/shop"
          className={cn(
            'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
            isActivePath(location.pathname, '/shop')
              ? 'bg-accent/12 text-white ring-1 ring-accent/20'
              : 'text-muted hover:bg-white/[0.04] hover:text-white',
          )}
        >
          <Sparkles className="h-[18px] w-[18px] text-rarity-legendary" />
          Магазин Gram
        </NavLink>
        {me?.user.isAdmin && (
          <NavLink
            to="/admin"
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
              isActivePath(location.pathname, '/admin')
                ? 'bg-rose-500/10 text-white ring-1 ring-rose-500/20'
                : 'text-muted hover:bg-white/[0.04] hover:text-white',
            )}
          >
            <Wand2 className="h-[18px] w-[18px] text-rose-300" />
            Админ-панель
          </NavLink>
        )}
      </nav>

      <div className="mt-auto rounded-2xl border border-white/5 bg-white/[0.02] p-3 text-[10px] leading-relaxed text-muted">
        <div className="mb-1 font-semibold text-white/70">GramLOOT v1.0</div>
        Виртуальная экономика. Нет реальных ставок, вывода средств и обмена монет на деньги.
        <div className="mt-2 flex items-center justify-between text-[10px] text-white/40">
          <span>Сессия</span>
          <span className="font-mono">{formatNumber(wallet.coins)} G</span>
        </div>
      </div>
    </aside>
  );
}
