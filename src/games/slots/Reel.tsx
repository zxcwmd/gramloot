import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { SlotsSymbol } from '../../types';
import { useApp } from '../../state/AppContext';

interface ReelProps {
  finalSymbol: SlotsSymbol;
  pool: SlotsSymbol[];
  spinning: boolean;
  stopDelay: number;
  highlight: boolean;
  index: number;
}

export function Reel({ finalSymbol, pool, spinning, stopDelay, highlight, index }: ReelProps) {
  const { reducedMotion } = useApp();
  const [current, setCurrent] = useState<SlotsSymbol>(finalSymbol);
  const [landed, setLanded] = useState(false);
  const timers = useRef<{ interval?: number; timeout?: number }>({});

  useEffect(() => {
    if (!spinning) {
      setCurrent(finalSymbol);
      setLanded(false);
      return;
    }

    setLanded(false);
    const interval = window.setInterval(() => {
      const next = pool[Math.floor(Math.random() * pool.length)];
      setCurrent(next);
    }, reducedMotion ? 240 : 70);

    const timeout = window.setTimeout(() => {
      window.clearInterval(interval);
      setCurrent(finalSymbol);
      setLanded(true);
    }, reducedMotion ? 200 + index * 120 : stopDelay);

    timers.current = { interval, timeout };
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [spinning, finalSymbol, pool, stopDelay, reducedMotion, index]);

  return (
    <div
      className={`relative flex h-[86px] flex-1 items-center justify-center overflow-hidden rounded-2xl border bg-ink-950/80 sm:h-[104px] ${
        highlight ? 'border-amber-300/70 shadow-[0_0_28px_-6px_rgba(245,181,68,0.8)]' : 'border-white/10'
      }`}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-ink-950 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-gradient-to-t from-ink-950 to-transparent" />

      <motion.div
        key={`${current.id}-${landed}`}
        initial={{ y: spinning ? -26 : 0, opacity: spinning ? 0.35 : 1 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: reducedMotion ? 0 : landed ? 0.28 : 0.06, ease: 'easeOut' }}
        className="flex flex-col items-center"
      >
        <span className="text-[34px] leading-none sm:text-[42px]" style={{ filter: highlight ? 'drop-shadow(0 0 12px rgba(245,181,68,0.65))' : undefined }}>
          {current.icon}
        </span>
        <span className="mt-1 text-[9px] font-medium uppercase tracking-wide text-white/40">{current.label}</span>
      </motion.div>

      {spinning && <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/[0.04] via-transparent to-white/[0.04]" />}
      {highlight && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: [0.35, 0.7, 0.35] }}
          transition={{ duration: 1.6, repeat: Infinity }}
          className="pointer-events-none absolute inset-0 rounded-2xl bg-amber-300/10"
        />
      )}
    </div>
  );
}
