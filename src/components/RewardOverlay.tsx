import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Coins, Sparkles } from 'lucide-react';
import type { Item, Rarity } from '../types';
import { rarityStyle, RARITY_PARTICLES } from '../lib/rarity';
import { formatNumber } from '../lib/format';
import { useApp } from '../state/AppContext';
import { ItemImage } from './ItemImage';
import { RarityBadge } from './RarityBadge';
import { Confetti } from './Confetti';
import { Button } from './Button';
import { haptic } from '../telegram/sdk';

interface RewardOverlayProps {
  open: boolean;
  item?: Item | null;
  title: string;
  subtitle?: string;
  coins?: number | null;
  tone?: 'success' | 'fail';
  actionLabel?: string;
  onClose: () => void;
  extra?: React.ReactNode;
}

const TONE_COLORS = {
  success: '#229ED9',
  fail: '#F43F5E',
};

export function RewardOverlay({
  open,
  item,
  title,
  subtitle,
  coins,
  tone = 'success',
  actionLabel = 'Забрать',
  onClose,
  extra,
}: RewardOverlayProps) {
  const { reducedMotion } = useApp();
  const rarity: Rarity = item?.rarity ?? 'legendary';
  const style = rarityStyle(rarity);
  const palette = tone === 'fail' ? ['#F43F5E', '#FB7185', '#334155'] : RARITY_PARTICLES[rarity];
  const accent = tone === 'fail' ? TONE_COLORS.fail : RARITY_PARTICLES[rarity][0];

  const handleClose = () => {
    haptic(tone === 'fail' ? 'warning' : 'success');
    onClose();
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-ink-950/88 px-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 0.55 }}
              transition={{ duration: 0.6 }}
              className="absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
              style={{ background: `radial-gradient(circle, ${accent}55 0%, transparent 62%)` }}
            />
          </div>

          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { scale: 0.9, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { scale: 0.94, y: 16, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 26 }}
            className="relative z-10 w-full max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-ink-850 p-5 text-center shadow-[0_24px_80px_-20px_rgba(0,0,0,0.95)]"
          >
            <Confetti colors={palette} />
            <div className="relative">
              <div className="mb-1 flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: accent }}>
                <Sparkles className="h-3.5 w-3.5" />
                {tone === 'fail' ? 'Результат' : 'Награда'}
              </div>
              <h2 className="text-xl font-bold text-white">{title}</h2>
              {subtitle && <p className="mt-1 text-xs text-muted">{subtitle}</p>}

              {item && (
                <motion.div
                  initial={{ scale: 0.8, rotate: -4, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  transition={{ delay: 0.08, type: 'spring', stiffness: 260, damping: 20 }}
                  className="relative mx-auto mt-4 flex h-44 w-44 items-center justify-center"
                >
                  <div
                    className="absolute inset-0 rounded-full opacity-50 blur-2xl"
                    style={{ background: `radial-gradient(circle, ${accent}88, transparent 70%)` }}
                  />
                  <motion.div
                    animate={reducedMotion ? undefined : { rotate: 360 }}
                    transition={{ duration: 26, repeat: Infinity, ease: 'linear' }}
                    className="absolute inset-2 rounded-full border border-dashed opacity-30"
                    style={{ borderColor: accent }}
                  />
                  <ItemImage src={item.imageUrl} alt={item.name} size="100%" />
                </motion.div>
              )}

              {item && (
                <div className="mt-3 space-y-1.5">
                  <div className="text-lg font-bold text-white">{item.name}</div>
                  <div className="text-[11px] text-muted">{item.collection}</div>
                  <div className="flex items-center justify-center gap-2">
                    <RarityBadge rarity={item.rarity} size="md" />
                    <span className="chip">
                      <Coins className="h-3 w-3 text-accent-400" />
                      {formatNumber(item.valueCoins)}
                    </span>
                  </div>
                </div>
              )}

              {typeof coins === 'number' && coins > 0 && (
                <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-accent/20 bg-accent/10 py-3">
                  <Coins className="h-5 w-5 text-accent-400" />
                  <span className="text-2xl font-bold text-white">+{formatNumber(coins)}</span>
                  <span className="text-xs text-muted">Gram-монет</span>
                </div>
              )}

              {extra && <div className="mt-3">{extra}</div>}

              <Button fullWidth size="lg" className="mt-5" variant={tone === 'fail' ? 'secondary' : 'primary'} onClick={handleClose}>
                {actionLabel}
              </Button>
              <p className="mt-2 text-[10px] text-white/35">
                {tone === 'fail' ? 'Виртуальные монеты. Без реальных ставок.' : `Редкость: ${style.label} · предмет сохранён в инвентаре`}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
