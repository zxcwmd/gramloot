import {
  Send, Gift, Crown, Gem, Rocket, Star, Coins, Moon, Diamond, Heart,
  Shield, Zap, Trophy, KeyRound, Sparkles, Package, Bell, Clover,
} from 'lucide-react';
import type { ItemIconKind, ItemTemplate } from '../lib/types';
import { RARITY_META } from '../lib/data';

const ICONS: Record<ItemIconKind, typeof Send> = {
  plane: Send,
  gift: Gift,
  crown: Crown,
  gem: Gem,
  rocket: Rocket,
  star: Star,
  coin: Coins,
  moon: Moon,
  diamond: Diamond,
  heart: Heart,
  shield: Shield,
  zap: Zap,
  trophy: Trophy,
  key: KeyRound,
  sparkles: Sparkles,
  package: Package,
  bell: Bell,
  clover: Clover,
};

export function ItemIcon({ kind, size = 28, color = '#fff' }: { kind: ItemIconKind; size?: number; color?: string }) {
  const Icon = ICONS[kind] ?? Package;
  return <Icon size={size} color={color} strokeWidth={2} />;
}

/** Объёмная 3D-иконка предмета: градиентная сфера/плитка, свечение, блик */
export function ItemArt({
  item,
  size = 84,
  rounded = true,
}: {
  item: Pick<ItemTemplate, 'icon' | 'hue' | 'rarity'>;
  size?: number;
  rounded?: boolean;
}) {
  const meta = RARITY_META[item.rarity];
  const h = item.hue;
  return (
    <div
      className="relative shrink-0 flex items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: rounded ? size * 0.28 : size * 0.5,
        background: `radial-gradient(circle at 30% 22%, hsl(${h} 95% 72% / .95), hsl(${h} 85% 52%) 38%, hsl(${(h + 28) % 360} 80% 34%) 78%, hsl(${(h + 40) % 360} 75% 26%))`,
        boxShadow: `inset 0 2px 6px rgba(255,255,255,.45), inset 0 -8px 14px rgba(0,0,0,.35), 0 10px 24px ${meta.glow}, 0 4px 12px rgba(0,0,0,.4)`,
        border: `1px solid hsl(${h} 90% 70% / .5)`,
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          borderRadius: rounded ? size * 0.28 : size * 0.5,
          background: 'linear-gradient(180deg, rgba(255,255,255,.35) 0%, rgba(255,255,255,0) 42%)',
        }}
      />
      <ItemIcon kind={item.icon} size={size * 0.44} color="#ffffff" />
    </div>
  );
}

export function RarityBadge({ rarity, small = false }: { rarity: ItemTemplate['rarity']; small?: boolean }) {
  const meta = RARITY_META[rarity];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-semibold ${small ? 'text-[10px] px-2 py-0.5' : 'text-[11px] px-2.5 py-1'}`}
      style={{ color: meta.color, background: meta.bg, border: `1px solid ${meta.border}` }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: meta.color }} />
      {meta.label}
    </span>
  );
}
