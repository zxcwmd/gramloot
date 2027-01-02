import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { cn } from '../lib/cn';
import { haptic } from '../telegram/sdk';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  dismissible?: boolean;
  hideClose?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  dismissible = true,
  hideClose = false,
}: ModalProps) {
  const { reducedMotion } = useApp();

  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissible) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = original;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, dismissible]);

  const close = () => {
    if (!dismissible) return;
    haptic('light');
    onClose();
  };

  const width = size === 'sm' ? 'sm:max-w-sm' : size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg';

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center">
          <motion.button
            type="button"
            aria-label="Закрыть"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
            className="absolute inset-0 bg-ink-950/80 backdrop-blur-sm"
            onClick={close}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reducedMotion ? { opacity: 0 } : { y: '100%', opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { y: '100%', opacity: 0.5 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            drag={dismissible ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.4 }}
            onDragEnd={(_event, info) => {
              if (info.offset.y > 130) close();
            }}
            className={cn(
              'relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-ink-850 shadow-[0_-20px_60px_-20px_rgba(0,0,0,0.9)] sm:rounded-3xl',
              width,
            )}
          >
            <div className="flex items-start gap-3 border-b border-white/5 px-4 pb-3 pt-3 sm:px-5">
              <div className="mx-auto mt-1 h-1 w-10 flex-none rounded-full bg-white/15 sm:hidden" aria-hidden />
              <div className="hidden flex-1 sm:block">
                {title && <h2 className="text-base font-semibold text-white">{title}</h2>}
                {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
              </div>
              {title && (
                <div className="flex-1 sm:hidden">
                  <h2 className="text-sm font-semibold text-white">{title}</h2>
                  {subtitle && <p className="mt-0.5 text-[11px] text-muted">{subtitle}</p>}
                </div>
              )}
              {!hideClose && (
                <button
                  type="button"
                  onClick={close}
                  className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white/[0.06] text-white/70 transition-colors hover:bg-white/[0.12]"
                  aria-label="Закрыть"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">{children}</div>
            {footer && <div className="border-t border-white/5 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-5">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
