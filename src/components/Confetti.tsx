import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../state/AppContext';

interface ConfettiProps {
  colors?: string[];
  count?: number;
  duration?: number;
  className?: string;
}

/** Лёгкие частицы на canvas-подобном слое: только transform/opacity. */
export function Confetti({ colors = ['#229ED9', '#38BDF8', '#A855F7', '#F5B544', '#FFFFFF'], count = 26, duration = 1.8, className }: ConfettiProps) {
  const { reducedMotion } = useApp();

  const particles = useMemo(
    () =>
      Array.from({ length: count }).map((_, index) => ({
        id: index,
        x: (Math.random() - 0.5) * 280,
        y: 120 + Math.random() * 260,
        rotate: Math.random() * 720 - 360,
        delay: Math.random() * 0.35,
        size: 4 + Math.random() * 6,
        color: colors[Math.floor(Math.random() * colors.length)],
        round: Math.random() > 0.55,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [count],
  );

  if (reducedMotion) return null;

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ''}`} aria-hidden>
      {particles.map((particle) => (
        <motion.span
          key={particle.id}
          initial={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
          animate={{ opacity: 0, x: particle.x, y: particle.y, rotate: particle.rotate, scale: 0.7 }}
          transition={{ duration, delay: particle.delay, ease: [0.2, 0.6, 0.35, 1] }}
          className="absolute left-1/2 top-1/2"
          style={{
            width: particle.size,
            height: particle.round ? particle.size : particle.size * 2.2,
            borderRadius: particle.round ? '999px' : '2px',
            background: particle.color,
          }}
        />
      ))}
    </div>
  );
}
