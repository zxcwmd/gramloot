import { useState } from 'react';
import type { Rarity } from '../types';
import { rarityStyle } from '../lib/rarity';
import { cn } from '../lib/cn';

interface ItemImageProps {
  src: string;
  alt: string;
  rarity?: Rarity;
  size?: number | string;
  className?: string;
  glow?: boolean;
}

export function ItemImage({ src, alt, rarity, size, className, glow = true }: ItemImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const style = rarity ? rarityStyle(rarity) : null;

  return (
    <div
      className={cn('relative flex items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      {glow && style && (
        <div
          className="pointer-events-none absolute inset-0 rounded-full opacity-60 blur-2xl"
          style={{ background: `radial-gradient(circle at 50% 60%, ${particleColor(rarity)}55, transparent 65%)` }}
        />
      )}
      {!loaded && !failed && <div className="skeleton absolute inset-2 rounded-2xl" />}
      {failed ? (
        <div className="flex h-full w-full items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-xs text-muted">
          нет изображения
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          onLoad={() => setLoaded(true)}
          className={cn('relative h-full w-full object-contain transition-opacity duration-300', loaded ? 'opacity-100' : 'opacity-0')}
          draggable={false}
        />
      )}
    </div>
  );
}

function particleColor(rarity?: Rarity): string {
  switch (rarity) {
    case 'legendary':
      return '#F5B544';
    case 'epic':
      return '#A855F7';
    case 'rare':
      return '#38BDF8';
    case 'uncommon':
      return '#4ADE80';
    default:
      return '#8AA0B8';
  }
}
