import { Sparkles } from 'lucide-react';
import type { Rarity } from '../types';
import { rarityStyle } from '../lib/rarity';
import { cn } from '../lib/cn';

export function RarityBadge({ rarity, size = 'sm', showIcon = true }: { rarity: Rarity; size?: 'sm' | 'md'; showIcon?: boolean }) {
  const style = rarityStyle(rarity);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border font-semibold uppercase tracking-wide',
        style.text,
        style.border,
        style.bg,
        size === 'sm' ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10px]',
      )}
    >
      {showIcon && <Sparkles className={size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3'} aria-hidden />}
      {style.label}
    </span>
  );
}
