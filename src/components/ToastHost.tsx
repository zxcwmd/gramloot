import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { Toast } from '../types';

const ICONS = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
} as const;

const ACCENTS = {
  success: 'text-emerald-400',
  error: 'text-rose-400',
  warning: 'text-amber-400',
  info: 'text-accent-400',
} as const;

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const Icon = ICONS[toast.variant];
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
      className="pointer-events-auto flex w-full items-start gap-3 rounded-2xl border border-white/10 bg-ink-800/95 p-3 shadow-card backdrop-blur-xl"
    >
      <Icon className={`mt-0.5 h-4 w-4 flex-none ${ACCENTS[toast.variant]}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold text-white">{toast.title}</div>
        {toast.description && <div className="mt-0.5 text-[11px] leading-snug text-muted">{toast.description}</div>}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="flex h-6 w-6 flex-none items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-white"
        aria-label="Скрыть"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </motion.div>
  );
}

export function ToastHost() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] mx-auto flex w-full max-w-md flex-col gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={() => dismissToast(toast.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}
