import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Rocket, Sparkles, TrendingUp } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { cn } from '../lib/cn';

const spring = { type: 'spring', stiffness: 300, damping: 24 } as const;

export function HeroCaseBanner() {
  const { reducedMotion } = useApp();
  return (
    <Link to="/cases" className="group relative block overflow-hidden rounded-3xl border border-white/[0.07] bg-ink-800">
      <div className="absolute inset-0 bg-[radial-gradient(120%_100%_at_100%_0%,rgba(34,158,217,0.35),transparent_60%),radial-gradient(80%_80%_at_0%_100%,rgba(168,85,247,0.22),transparent_55%)]" />
      <div className="relative flex items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="chip border-accent/25 bg-accent/10 text-accent-400">
            <Sparkles className="h-3 w-3" /> Кейсы
          </div>
          <h3 className="mt-2 text-xl font-bold leading-tight text-white">Открой свой первый лут</h3>
          <p className="mt-1 text-[11px] leading-snug text-muted">
            Прозрачные шансы, рулетка и предметы пяти редкостей — от Common до Legendary.
          </p>
          <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-accent-400">
            Перейти к кейсам <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </div>
        <motion.img
          src="/art/cases/neon.svg"
          alt=""
          className="h-32 w-32 flex-none object-contain drop-shadow-[0_10px_30px_rgba(34,158,217,0.35)]"
          animate={reducedMotion ? undefined : { y: [0, -6, 0], rotate: [0, -2, 2, 0] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          loading="lazy"
        />
      </div>
    </Link>
  );
}

export function SlotsBanner({ compact = false }: { compact?: boolean }) {
  const { reducedMotion } = useApp();
  const symbols = ['7️⃣', '💎', '👑'];
  return (
    <Link
      to="/games/slots"
      className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-white/[0.07] bg-ink-800 p-4"
    >
      <div className="absolute inset-0 bg-[radial-gradient(100%_100%_at_100%_0%,rgba(74,222,128,0.16),transparent_60%)]" />
      <div className="relative flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-base">🎰</span>
        <div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Слоты</div>
          <div className="text-sm font-semibold text-white">Lucky Reels</div>
        </div>
      </div>
      <div className="relative mt-3 flex justify-center gap-1.5">
        {symbols.map((symbol, index) => (
          <motion.span
            key={symbol}
            className="flex h-11 w-9 items-center justify-center rounded-lg border border-white/10 bg-ink-950/70 text-lg shadow-inner"
            animate={reducedMotion ? undefined : { y: [0, index === 1 ? -3 : 2, 0] }}
            transition={{ duration: 2.4, delay: index * 0.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            {symbol}
          </motion.span>
        ))}
      </div>
      {!compact && <p className="relative mt-2 text-[10px] leading-snug text-muted">Три барабана, серверный RNG, выплаты до ×1900.</p>}
      <div className="relative mt-auto flex items-center gap-1 pt-2 text-[11px] font-semibold text-emerald-300">
        Играть <ArrowUpRight className="h-3 w-3" />
      </div>
    </Link>
  );
}

export function RocketBanner({ compact = false }: { compact?: boolean }) {
  const { reducedMotion } = useApp();
  return (
    <Link
      to="/games/rocket"
      className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-white/[0.07] bg-ink-800 p-4"
    >
      <div className="absolute inset-0 bg-[radial-gradient(100%_100%_at_0%_0%,rgba(245,181,68,0.14),transparent_60%)]" />
      <div className="relative flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15">
          <Rocket className="h-4 w-4 text-amber-300" />
        </span>
        <div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Ракетка</div>
          <div className="text-sm font-semibold text-white">Rocket Cash</div>
        </div>
      </div>
      <div className="relative mt-2 h-14">
        <svg viewBox="0 0 120 52" className="h-full w-full" aria-hidden>
          <defs>
            <linearGradient id="banner-rocket-line" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#F5B544" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#F5B544" />
            </linearGradient>
          </defs>
          <path d="M4 48 C 32 46, 52 36, 70 24 S 104 8, 114 6" fill="none" stroke="url(#banner-rocket-line)" strokeWidth="2.5" strokeLinecap="round" />
          <motion.circle
            cx="114"
            cy="6"
            r="2.6"
            fill="#FDE68A"
            animate={reducedMotion ? undefined : { opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.6, repeat: Infinity }}
          />
        </svg>
      </div>
      {!compact && <p className="relative mt-1 text-[10px] leading-snug text-muted">Множитель растёт — успей забрать награду до падения.</p>}
      <div className="relative mt-auto flex items-center gap-1 pt-2 text-[11px] font-semibold text-amber-300">
        Запустить <ArrowUpRight className="h-3 w-3" />
      </div>
    </Link>
  );
}

export function UpgradesBanner({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      to="/upgrades"
      className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-white/[0.07] bg-ink-800 p-4"
    >
      <div className="absolute inset-0 bg-[radial-gradient(100%_100%_at_100%_100%,rgba(168,85,247,0.16),transparent_60%)]" />
      <div className="relative flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-500/15">
          <TrendingUp className="h-4 w-4 text-purple-300" />
        </span>
        <div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Апгрейды</div>
          <div className="text-sm font-semibold text-white">Item Upgrade</div>
        </div>
      </div>
      <div className="relative mt-3 flex items-center gap-2">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rarity-rare/30 bg-rarity-rare/10 text-xs font-bold text-rarity-rare">
          R
        </div>
        <ArrowRight className="h-4 w-4 text-muted" />
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rarity-legendary/30 bg-rarity-legendary/10 text-xs font-bold text-rarity-legendary">
          L
        </div>
        <div className="ml-auto rounded-lg bg-white/[0.06] px-2 py-1 text-[10px] font-semibold text-white/70">шанс %</div>
      </div>
      {!compact && <p className="relative mt-2 text-[10px] leading-snug text-muted">Обменивайте предметы с прозрачной вероятностью успеха.</p>}
      <div className="relative mt-auto flex items-center gap-1 pt-2 text-[11px] font-semibold text-purple-300">
        Улучшить <ArrowUpRight className="h-3 w-3" />
      </div>
    </Link>
  );
}

export function ModeGrid({ className }: { className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 gap-3', className)}>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.03 }}>
        <SlotsBanner />
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.06 }}>
        <RocketBanner />
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.09 }}>
        <UpgradesBanner />
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.12 }}>
        <Link
          to="/inventory"
          className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-white/[0.07] bg-ink-800 p-4"
        >
          <div className="absolute inset-0 bg-[radial-gradient(100%_100%_at_0%_0%,rgba(34,158,217,0.16),transparent_60%)]" />
          <div className="relative flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 text-base">🎒</span>
            <div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Коллекция</div>
              <div className="text-sm font-semibold text-white">Инвентарь</div>
            </div>
          </div>
          <div className="relative mt-3 flex -space-x-2">
            {['plush-pepe', 'heart-locket', 'cyber-katana'].map((slug) => (
              <img key={slug} src={`/art/items/${slug}.svg`} alt="" className="h-11 w-11 object-contain" loading="lazy" />
            ))}
          </div>
          <div className="relative mt-auto flex items-center gap-1 pt-2 text-[11px] font-semibold text-accent-400">
            Открыть <ArrowUpRight className="h-3 w-3" />
          </div>
        </Link>
      </motion.div>
    </div>
  );
}
