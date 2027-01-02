import { motion } from 'framer-motion';
import { Coins } from 'lucide-react';
import type { Item } from '../types';
import { formatCompact } from '../lib/format';
import { rarityStyle } from '../lib/rarity';
import { cn } from '../lib/cn';
import { ItemImage } from './ItemImage';
import { RarityBadge } from './RarityBadge';

interface ItemCardProps {
  item: Item;
  onClick?: () => void;
  footer?: React.ReactNode;
  compact?: boolean;
  highlighted?: boolean;
  className?: string;
}

export function ItemCard({ item, onClick, footer, compact = false, highlighted = false, className }: ItemCardProps) {
  const style = rarityStyle(item.rarity);
  const interactive = Boolean(onClick);

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={interactive ? { scale: 0.98 } : undefined}
      className={cn(
        'group relative flex w-full flex-col overflow-hidden rounded-2xl border bg-ink-800/80 p-3 text-left transition-colors',
        style.border,
        style.glow,
        highlighted && 'ring-2 ring-white/40',
        interactive && 'hover:border-white/25',
        className,
      )}
    >
      <div className={cn('pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b opacity-60', style.gradient, compact ? 'h-20' : 'h-28')} />
      <div className="relative flex items-center justify-center">
        <ItemImage src={item.imageUrl} alt={item.name} rarity={item.rarity} size={compact ? 84 : 116} />
      </div>
      <div className="relative mt-2 min-w-0">
        <div className="truncate text-[13px] font-semibold text-white">{item.name}</div>
        <div className="mt-0.5 truncate text-[10px] text-muted">{item.collection}</div>
      </div>
      <div className="relative mt-2 flex items-center justify-between gap-1">
        <RarityBadge rarity={item.rarity} showIcon={false} />
        <span className="flex items-center gap-1 text-[11px] font-semibold text-white/90">
          <Coins className="h-3 w-3 text-accent-400" aria-hidden />
          {formatCompact(item.valueCoins)}
        </span>
      </div>
      {footer && <div className="relative mt-2">{footer}</div>}
    </motion.button>
  );
}
