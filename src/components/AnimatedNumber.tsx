import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/AppContext';
import { formatCompact, formatNumber } from '../lib/format';

interface AnimatedNumberProps {
  value: number;
  compact?: boolean;
  className?: string;
  duration?: number;
  prefix?: string;
}

/** Плавная анимация изменения баланса без re-render на каждом кадре. */
export function AnimatedNumber({ value, compact = false, className, duration = 650, prefix }: AnimatedNumberProps) {
  const { reducedMotion } = useApp();
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (reducedMotion || duration === 0) {
      setDisplay(value);
      fromRef.current = value;
      return;
    }
    const from = fromRef.current;
    if (from === value) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      setDisplay(Math.round(from + (value - from) * eased));
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      fromRef.current = value;
    };
  }, [value, duration, reducedMotion]);

  const formatted = compact ? formatCompact(display) : formatNumber(display);
  return (
    <span className={className}>
      {prefix}
      {formatted}
    </span>
  );
}
