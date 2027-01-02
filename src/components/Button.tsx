import { motion, type HTMLMotionProps } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { cn } from '../lib/cn';
import { haptic } from '../telegram/sdk';

type Variant = 'primary' | 'secondary' | 'ghost' | 'gold' | 'danger' | 'success';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent-gradient text-white shadow-glow-sm',
  secondary: 'bg-white/[0.07] text-white border border-white/10',
  ghost: 'bg-transparent text-white/80 border border-white/10',
  gold: 'bg-gold-gradient text-[#251603] shadow-[0_0_24px_-6px_rgba(245,181,68,0.7)]',
  danger: 'bg-rose-500/90 text-white shadow-[0_0_24px_-8px_rgba(244,63,94,0.8)]',
  success: 'bg-emerald-500/90 text-white shadow-[0_0_24px_-8px_rgba(16,185,129,0.8)]',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-[13px] rounded-xl gap-1.5',
  md: 'h-11 px-4 text-sm rounded-2xl gap-2',
  lg: 'h-14 px-6 text-base rounded-2xl gap-2.5',
};

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  children?: React.ReactNode;
  hapticStyle?: 'light' | 'medium' | 'heavy' | 'none';
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  icon,
  children,
  className,
  disabled,
  hapticStyle = 'light',
  onClick,
  ...props
}: ButtonProps) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: disabled || loading ? 1 : 0.97 }}
      whileHover={{ scale: disabled || loading ? 1 : 1.01 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      className={cn(
        'inline-flex select-none items-center justify-center font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        fullWidth && 'w-full',
        className,
      )}
      disabled={disabled || loading}
      onClick={(event) => {
        if (!disabled && !loading && hapticStyle !== 'none') haptic(hapticStyle);
        onClick?.(event);
      }}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
    </motion.button>
  );
}
