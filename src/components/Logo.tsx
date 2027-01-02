import { motion } from 'framer-motion';

export function LogoMark({ size = 40, animate = false }: { size?: number; animate?: boolean }) {
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      animate={animate ? { rotate: [0, -6, 6, 0] } : undefined}
      transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
    >
      <defs>
        <linearGradient id="logo-body" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4CB8EA" />
          <stop offset="0.55" stopColor="#229ED9" />
          <stop offset="1" stopColor="#16648F" />
        </linearGradient>
        <linearGradient id="logo-star" x1="16" y1="14" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#CFEFFF" />
        </linearGradient>
        <filter id="logo-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="13" fill="url(#logo-body)" />
      <rect x="3" y="3" width="42" height="42" rx="13" stroke="rgba(255,255,255,0.28)" strokeWidth="1.4" />
      <path
        d="M24 11.5 L28.4 20.6 L38.5 22.1 L31.2 29.1 L33 39.1 L24 34.3 L15 39.1 L16.8 29.1 L9.5 22.1 L19.6 20.6 Z"
        fill="url(#logo-star)"
        filter="url(#logo-glow)"
      />
      <circle cx="17" cy="17" r="2.4" fill="rgba(255,255,255,0.45)" />
    </motion.svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark size={compact ? 34 : 40} />
      <div className="leading-none">
        <div className={`font-extrabold tracking-tight text-white ${compact ? 'text-[17px]' : 'text-xl'}`}>
          Gram<span className="text-accent-400">LOOT</span>
        </div>
        {!compact && <div className="mt-1 text-[10px] font-medium uppercase tracking-[0.22em] text-muted">Loot · Play · Collect</div>}
      </div>
    </div>
  );
}
