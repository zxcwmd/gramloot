import { motion } from 'framer-motion';
import { Coins, Sparkles } from 'lucide-react';
import type { LootCase } from '../../types';
import { formatNumber } from '../../lib/format';
import { ItemImage } from '../../components/ItemImage';
import { haptic } from '../../telegram/sdk';
import { useApp } from '../../state/AppContext';

export function CaseCard({ lootCase, onOpen, index = 0 }: { lootCase: LootCase; onOpen: () => void; index?: number }) {
  const { reducedMotion } = useApp();
  const affordable = true;

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.25), type: 'spring', stiffness: 240, damping: 26 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => {
        haptic('light');
        onOpen();
      }}
      className="group relative flex flex-col overflow-hidden rounded-3xl border border-white/[0.07] bg-ink-800 p-3 text-left"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{ background: `radial-gradient(120% 90% at 80% 0%, ${lootCase.accent}30, transparent 60%)` }}
      />
      <div className="relative mx-auto flex h-28 w-full items-center justify-center sm:h-32">
        <motion.img
          src={lootCase.imageUrl}
          alt={lootCase.name}
          className="h-28 w-28 object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.5)] sm:h-32 sm:w-32"
          animate={reducedMotion ? undefined : { y: [0, -4, 0] }}
          transition={{ duration: 5 + index * 0.4, repeat: Infinity, ease: 'easeInOut' }}
          loading="lazy"
        />
      </div>
      <div className="relative mt-1">
        <div className="truncate text-sm font-semibold text-white">{lootCase.name}</div>
        <div className="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
          <Sparkles className="h-2.5 w-2.5" />
          {lootCase.itemCount} предметов
        </div>
      </div>

      <div className="relative mt-2 flex items-center justify-between gap-1">
        <div className="flex -space-x-2">
          {lootCase.preview.map((item) => (
            <div key={item.id} className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-ink-900/80">
              <ItemImage src={item.imageUrl} alt={item.name} size={26} glow={false} />
            </div>
          ))}
        </div>
        <span className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${affordable ? 'bg-white/[0.07] text-white' : 'bg-rose-500/10 text-rose-300'}`}>
          <Coins className="h-3 w-3 text-accent-400" />
          {formatNumber(lootCase.priceCoins)}
        </span>
      </div>

      <div className="relative mt-2.5 flex h-8 items-center justify-center rounded-xl bg-white/[0.05] text-[11px] font-semibold text-white/85 transition-colors group-hover:bg-accent/15 group-hover:text-accent-400">
        Открыть кейс
      </div>
    </motion.button>
  );
}
