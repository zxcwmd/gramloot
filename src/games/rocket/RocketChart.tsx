import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../../state/AppContext';

interface RocketChartProps {
  multiplier: number;
  status: 'waiting' | 'running' | 'crashed';
  growthPerSecond: number;
  crashPoint?: number | null;
}

const PAD_X = 7;
const PAD_TOP = 16;
const PAD_BOTTOM = 10;
const SAMPLES = 34;

function toPercent(xNorm: number, yNorm: number): { x: number; y: number } {
  return {
    x: PAD_X + xNorm * (100 - PAD_X * 2),
    y: 100 - PAD_BOTTOM - yNorm * (100 - PAD_TOP - PAD_BOTTOM),
  };
}

/**
 * График строится отдельно от изображения ракеты: линия — это SVG-путь роста,
 * ракета — независимый абсолютно позиционированный элемент у конечной точки.
 * Обе системы координат нормализованы и ограничены контейнером, поэтому
 * график не выходит за границы и не «прыгает» при росте множителя.
 */
export function RocketChart({ multiplier, status, growthPerSecond, crashPoint }: RocketChartProps) {
  const { reducedMotion } = useApp();
  const safeMultiplier = Math.max(1, Number.isFinite(multiplier) ? multiplier : 1);
  const growth = Math.max(0.005, growthPerSecond);

  const { path, areaPath, rocket, gridLines, crashMarker } = useMemo(() => {
    const elapsedSeconds = Math.max(0, Math.log(safeMultiplier) / growth);
    const xNormFor = (seconds: number) => 1 - Math.exp(-seconds / 18);
    const yNormFor = (value: number) => 1 - 1 / Math.max(1, value);

    const points: Array<{ x: number; y: number }> = [];
    for (let index = 0; index <= SAMPLES; index += 1) {
      const seconds = (elapsedSeconds * index) / SAMPLES;
      const value = Math.exp(growth * seconds);
      points.push(toPercent(xNormFor(seconds), yNormFor(value)));
    }

    const pathString = points
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
      .join(' ');
    const last = points[points.length - 1];
    const area = `${pathString} L${last.x.toFixed(2)} ${(100 - PAD_BOTTOM).toFixed(2)} L${points[0].x.toFixed(2)} ${(100 - PAD_BOTTOM).toFixed(2)} Z`;

    const grid = [1.5, 2, 5, 10].map((value) => ({
      value,
      ...toPercent(0, yNormFor(value)),
    }));

    const crash = crashPoint && crashPoint > 1 ? toPercent(1 - Math.exp(-(Math.log(crashPoint) / growth) / 18), yNormFor(crashPoint)) : null;

    return {
      path: pathString,
      areaPath: area,
      rocket: {
        x: Math.min(94, Math.max(8, last.x)),
        y: Math.min(92, Math.max(12, last.y)),
      },
      gridLines: grid,
      crashMarker: crash,
    };
  }, [safeMultiplier, growth, crashPoint]);

  const crashed = status === 'crashed';
  const lineColor = crashed ? '#F43F5E' : '#38BDF8';

  return (
    <div className="relative h-[236px] w-full overflow-hidden rounded-2xl border border-white/[0.06] bg-[radial-gradient(120%_100%_at_50%_120%,rgba(34,158,217,0.16),transparent_60%)] sm:h-[286px]">
      {/* сетка */}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="rocket-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={lineColor} stopOpacity="0.38" />
            <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="rocket-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={crashed ? '#7F1D1D' : '#1B87BB'} stopOpacity="0.55" />
            <stop offset="100%" stopColor={lineColor} stopOpacity="1" />
          </linearGradient>
          <filter id="rocket-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {gridLines.map((line) => (
          <g key={line.value}>
            <line x1={PAD_X} y1={line.y} x2={100 - PAD_X} y2={line.y} stroke="rgba(255,255,255,0.07)" strokeWidth="0.3" strokeDasharray="1.4 1.8" vectorEffect="non-scaling-stroke" />
          </g>
        ))}

        {path && (
          <>
            <path d={areaPath} fill="url(#rocket-area)" />
            <path
              d={path}
              fill="none"
              stroke="url(#rocket-line)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              filter="url(#rocket-glow)"
            />
          </>
        )}

        {crashMarker && crashed && (
          <g>
            <circle cx={crashMarker.x} cy={crashMarker.y} r="2.4" fill="#F43F5E" opacity="0.9" />
            <circle cx={crashMarker.x} cy={crashMarker.y} r="5.5" fill="none" stroke="#F43F5E" strokeOpacity="0.35" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />
          </g>
        )}
      </svg>

      {/* подписи сетки — отдельный слой, не мешает линии */}
      <div className="pointer-events-none absolute inset-0">
        {gridLines.map((line) => (
          <span key={line.value} className="absolute -translate-y-1/2 text-[9px] font-medium text-white/25" style={{ top: `${line.y}%`, left: '2%' }}>
            {line.value}×
          </span>
        ))}
        <span className="absolute bottom-[8%] right-[2%] text-[8.5px] uppercase tracking-[0.16em] text-white/20">time</span>
      </div>

      {/* ракета — отдельный слой, привязанный к конечной точке графика */}
      <motion.div
        className="pointer-events-none absolute z-10"
        style={{ left: `${rocket.x}%`, top: `${rocket.y}%` }}
        initial={false}
        animate={{ x: '-50%', y: '-50%', rotate: crashed ? 118 : -38 }}
        transition={{ type: 'spring', stiffness: 220, damping: 24 }}
      >
        <div className="relative flex items-center justify-center">
          <span
            className={`absolute h-9 w-9 rounded-full blur-lg ${crashed ? 'bg-rose-500/40' : 'bg-accent/40'}`}
            aria-hidden
          />
          <svg width="30" height="30" viewBox="0 0 32 32" className="relative drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]" aria-hidden>
            <defs>
              <linearGradient id="rocket-body-grad" x1="6" y1="6" x2="26" y2="26">
                <stop offset="0%" stopColor="#F8FAFC" />
                <stop offset="55%" stopColor="#CBD5E1" />
                <stop offset="100%" stopColor="#64748B" />
              </linearGradient>
            </defs>
            <path d="M16 2.5c4.6 3.3 6.9 8 6.9 13.4 0 3.5-1.3 6.8-3.4 9.2h-7c-2.1-2.4-3.4-5.7-3.4-9.2C9.1 10.5 11.4 5.8 16 2.5Z" fill="url(#rocket-body-grad)" />
            <circle cx="16" cy="12.6" r="2.7" fill="#0B111B" stroke="#7DD3FC" strokeWidth="1.2" />
            <path d="M9.4 22.4 6 27.1l4.9-1z" fill="#229ED9" />
            <path d="M22.6 22.4 26 27.1l-4.9-1z" fill="#229ED9" />
            {!crashed && (
              <motion.path
                d="M13.4 26.2h5.2c0 2.4-1.2 4.3-2.6 5.3-1.4-1-2.6-2.9-2.6-5.3Z"
                fill="#F5B544"
                animate={reducedMotion ? undefined : { opacity: [0.5, 1, 0.5], scaleY: [0.85, 1.15, 0.85] }}
                transition={{ duration: 0.35, repeat: Infinity }}
                style={{ transformOrigin: '16px 26px' }}
              />
            )}
          </svg>
        </div>
      </motion.div>

      {status === 'waiting' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
          <span className="rounded-full border border-white/10 bg-ink-950/70 px-2.5 py-1 text-[9.5px] text-white/50">
            ожидание старта раунда
          </span>
        </div>
      )}
    </div>
  );
}
