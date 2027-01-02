import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export function AdminCard({ title, description, action, children, className }: { title?: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-2xl border border-white/[0.07] bg-ink-800/80 p-3.5', className)}>
      {(title || action) && (
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            {title && <h3 className="text-[13px] font-semibold text-white">{title}</h3>}
            {description && <p className="mt-0.5 text-[10.5px] leading-snug text-muted">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[9.5px] leading-snug text-white/35">{hint}</span>}
    </label>
  );
}

const INPUT_CLASS =
  'h-10 w-full rounded-xl border border-white/10 bg-ink-900/70 px-3 text-[12.5px] text-white outline-none transition-colors placeholder:text-white/25 focus:border-accent/50';

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(INPUT_CLASS, props.className)} />;
}

export function NumberInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input type="number" inputMode="numeric" {...props} className={cn(INPUT_CLASS, props.className)} />;
}

export function Select({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cn(INPUT_CLASS, 'appearance-none', props.className)}>
      {children}
    </select>
  );
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn('min-h-[92px] w-full rounded-xl border border-white/10 bg-ink-900/70 px-3 py-2 text-[12px] text-white outline-none placeholder:text-white/25 focus:border-accent/50', props.className)}
    />
  );
}

export function AdminBadge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent' }) {
  const tones: Record<string, string> = {
    neutral: 'border-white/10 bg-white/[0.04] text-white/70',
    success: 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300',
    warning: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
    danger: 'border-rose-400/25 bg-rose-400/10 text-rose-300',
    accent: 'border-accent/30 bg-accent/10 text-accent-400',
  };
  return <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold', tones[tone])}>{children}</span>;
}

export function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3">
      <div className="text-[9.5px] uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-lg font-bold text-white">{value}</div>
      {hint && <div className="text-[9px] text-white/30">{hint}</div>}
    </div>
  );
}

export function ModalActions({ children }: { children: ReactNode }) {
  return <div className="flex justify-end gap-2">{children}</div>;
}

export function ConfirmInline({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-rose-400/20 bg-rose-500/[0.06] p-3 text-[11px] text-rose-100/90">{children}</div>;
}
