import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { Item } from '../../types';
import { rarityStyle } from '../../lib/rarity';
import { useApp } from '../../state/AppContext';
import { ItemImage } from '../../components/ItemImage';

const ITEM_WIDTH = 96;
const GAP = 8;
const STEP = ITEM_WIDTH + GAP;

interface CaseRouletteProps {
  strip: Item[];
  winnerIndex: number;
  spinning: boolean;
  spinId: number;
  onFinished?: () => void;
}

export function CaseRoulette({ strip, winnerIndex, spinning, spinId, onFinished }: CaseRouletteProps) {
  const { reducedMotion } = useApp();
  const containerRef = useRef<HTMLDivElement>(null);
  const [targetX, setTargetX] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'done'>('idle');

  useEffect(() => {
    if (!spinning || strip.length === 0) return;
    const width = containerRef.current?.clientWidth ?? 360;
    const jitter = (Math.random() - 0.5) * (ITEM_WIDTH * 0.55);
    const offset = winnerIndex * STEP + ITEM_WIDTH / 2 - width / 2 + jitter;
    setTargetX(-offset);
    setPhase('spinning');
    const timeout = window.setTimeout(() => {
      setPhase('done');
      onFinished?.();
    }, reducedMotion ? 420 : 4600);
    return () => window.clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinId, spinning]);

  const showStrip = strip.length > 0;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-950/70">
      <div className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-accent to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 left-1/2 z-20 -ml-1 w-2 -translate-x-1/2 rounded-full bg-accent/30 blur-md" />
      <div className="pointer-events-none absolute inset-y-0 left-0 z-20 w-10 bg-gradient-to-r from-ink-950 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-10 bg-gradient-to-l from-ink-950 to-transparent" />

      <div ref={containerRef} className="relative h-[132px] overflow-hidden">
        {showStrip ? (
          <motion.div
            key={spinId}
            initial={{ x: 0 }}
            animate={{ x: phase === 'idle' ? 0 : targetX }}
            transition={{ duration: reducedMotion ? 0.01 : 4.5, ease: [0.16, 0.72, 0.06, 1] }}
            onAnimationComplete={() => {
              if (phase === 'spinning') {
                setPhase('done');
                onFinished?.();
              }
            }}
            className="absolute inset-y-0 left-0 flex items-center gap-2 pl-0"
            style={{ gap: GAP }}
          >
            {strip.map((item, index) => {
              const style = rarityStyle(item.rarity);
              const isWinner = phase === 'done' && index === winnerIndex;
              return (
                <div
                  key={`${item.id}-${index}`}
                  className={`relative flex h-[112px] flex-none flex-col items-center justify-center rounded-xl border bg-ink-800/80 px-1 ${style.border} ${
                    isWinner ? 'ring-2 ring-white/70' : ''
                  }`}
                  style={{ width: ITEM_WIDTH }}
                >
                  <div className={`absolute inset-x-0 top-0 h-10 rounded-t-xl bg-gradient-to-b opacity-50 ${style.gradient}`} />
                  <ItemImage src={item.imageUrl} alt={item.name} rarity={item.rarity} size={62} glow={false} />
                  <div className="mt-1 w-full truncate px-1 text-center text-[9.5px] font-medium text-white/80">{item.name}</div>
                  <div className={`mt-0.5 text-[8.5px] font-semibold uppercase ${style.text}`}>{style.label}</div>
                </div>
              );
            })}
          </motion.div>
        ) : (
          <div className="flex h-full items-center justify-center gap-2 text-[11px] text-muted">
            <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
            Рулетка готова к запуску
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-white/[0.05] px-3 py-2 text-[10px] text-white/40">
        <span>Шансы видны в списке содержимого</span>
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          Серверный результат
        </span>
      </div>
    </div>
  );
}
