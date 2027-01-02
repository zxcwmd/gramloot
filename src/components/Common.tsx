import { motion } from 'framer-motion';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Button } from './Button';

export function SectionTitle({
  title,
  action,
  subtitle,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="section-title">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.05] text-white/50">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <div className="text-sm font-semibold text-white">{title}</div>
      {description && <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-rose-500/20 bg-rose-500/[0.06] px-6 py-8 text-center">
      <AlertCircle className="mb-2 h-6 w-6 text-rose-400" />
      <div className="text-sm font-semibold text-white">Что-то пошло не так</div>
      <p className="mt-1 max-w-xs text-xs text-muted">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-3" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={onRetry}>
          Повторить
        </Button>
      )}
    </div>
  );
}

export function BalancePill({
  currency = 'coins',
  value,
  onClick,
  compact = false,
}: {
  currency?: 'coins' | 'gram';
  value: number;
  onClick?: () => void;
  compact?: boolean;
}) {
  const isCoins = currency === 'coins';
  return (
    <motion.button
      type="button"
      whileTap={onClick ? { scale: 0.96 } : undefined}
      onClick={onClick}
      disabled={!onClick}
      className={cn(
        'flex items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-2.5 font-semibold backdrop-blur',
        isCoins
          ? 'border-accent/25 bg-accent/10 text-white'
          : 'border-rarity-legendary/30 bg-rarity-legendary/10 text-white',
        !onClick && 'cursor-default',
      )}
    >
      <span
        className={cn(
          'flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-ink-950',
          isCoins ? 'bg-accent-gradient text-white' : 'bg-gold-gradient text-[#2a1a02]',
        )}
        aria-hidden
      >
        {isCoins ? 'G' : '★'}
      </span>
      <span className={compact ? 'text-[11px]' : 'text-xs'}>
        {new Intl.NumberFormat('ru-RU').format(Math.round(value))}
      </span>
    </motion.button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
  size = 'md',
}: {
  options: Array<{ value: T; label: string; icon?: ReactNode }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div className={cn('no-scrollbar flex gap-1 overflow-x-auto rounded-2xl border border-white/5 bg-white/[0.03] p-1', className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              'relative flex flex-none items-center gap-1.5 rounded-xl font-medium transition-colors',
              size === 'sm' ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs',
              active ? 'text-white' : 'text-muted hover:text-white/80',
            )}
          >
            {active && (
              <motion.span
                layoutId={`segmented-${options.map((item) => item.value).join('-')}`}
                className="absolute inset-0 rounded-xl bg-white/[0.09] ring-1 ring-white/10"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {option.icon}
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/[0.03] px-3.5 py-3">
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-white">{label}</div>
        {description && <div className="mt-0.5 text-[11px] leading-snug text-muted">{description}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 flex-none rounded-full border transition-colors',
          checked ? 'border-accent/60 bg-accent/80' : 'border-white/10 bg-white/10',
        )}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 500, damping: 32 }}
          className={cn('absolute top-[3px] h-4 w-4 rounded-full bg-white shadow', checked ? 'left-[25px]' : 'left-[4px]')}
        />
      </button>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-muted">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/15 border-t-accent" />
      {label && <span className="text-xs">{label}</span>}
    </div>
  );
}
