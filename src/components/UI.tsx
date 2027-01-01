import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Coins, Minus, Plus, X, Trophy, TrendingDown, Info, Gift } from 'lucide-react';
import { fmt } from '../lib/format';
import { useGame } from '../store/GameContext';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/telegram';
import type { ItemTemplate } from '../lib/types';
import { ITEM_BY_ID } from '../lib/data';
import { ItemVisual, RarityBadge } from './ItemArt';

export function CoinAmount({ amount, size = 'text-base', className = '' }: { amount: number; size?: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-bold ${size} ${className}`}>
      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-[10px] text-amber-900 shadow">
        <Coins size={12} strokeWidth={2.5} />
      </span>
      {fmt(amount)}
    </span>
  );
}

const BET_PRESETS = [50, 100, 250, 500, 1000, 2500];

export function BetSelector({
  bet,
  setBet,
  min = 10,
  max = 50000,
  disabled = false,
}: {
  bet: number;
  setBet: (n: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}) {
  const [custom, setCustom] = useState('');
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n || 0)));

  return (
    <div className="bg-panel2 border border-line rounded-2xl p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-muted uppercase tracking-wide">Ставка</span>
        <span className="text-xs text-soft">мин. {fmt(min)} · макс. {fmt(max)}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          disabled={disabled}
          onClick={() => setBet(clamp(bet - 50))}
          className="w-10 h-11 shrink-0 rounded-xl bg-panel3 border border-line flex items-center justify-center hover:border-accent/60 active:scale-95 transition disabled:opacity-40"
          aria-label="Уменьшить ставку"
        >
          <Minus size={16} />
        </button>
        <input
          disabled={disabled}
          type="number"
          inputMode="numeric"
          value={custom === '' ? String(bet) : custom}
          onChange={(e) => {
            setCustom(e.target.value);
            const n = parseInt(e.target.value, 10);
            if (!Number.isNaN(n)) setBet(clamp(n));
          }}
          onBlur={() => setCustom('')}
          className="flex-1 min-w-0 h-11 rounded-xl bg-[var(--input-bg)] border border-line px-3 text-center font-extrabold text-lg outline-none focus:border-accent"
        />
        <button
          disabled={disabled}
          onClick={() => setBet(clamp(bet + 50))}
          className="w-10 h-11 shrink-0 rounded-xl bg-panel3 border border-line flex items-center justify-center hover:border-accent/60 active:scale-95 transition disabled:opacity-40"
          aria-label="Увеличить ставку"
        >
          <Plus size={16} />
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-2.5">
        {BET_PRESETS.filter((p) => p >= min && p <= max).map((p) => (
          <button
            key={p}
            disabled={disabled}
            onClick={() => setBet(p)}
            className={`px-3 h-8 rounded-full text-xs font-bold transition active:scale-95 disabled:opacity-40 ${
              bet === p ? 'pill-active text-white' : 'bg-panel3 border border-line text-muted hover:text-white'
            }`}
          >
            {fmt(p)}
          </button>
        ))}
        <button
          disabled={disabled}
          onClick={() => setBet(clamp(bet / 2))}
          className="px-3 h-8 rounded-full text-xs font-bold bg-panel3 border border-line text-muted hover:text-white transition active:scale-95 disabled:opacity-40"
        >
          ÷2
        </button>
        <button
          disabled={disabled}
          onClick={() => setBet(clamp(bet * 2))}
          className="px-3 h-8 rounded-full text-xs font-bold bg-panel3 border border-line text-muted hover:text-white transition active:scale-95 disabled:opacity-40"
        >
          ×2
        </button>
        <button
          disabled={disabled}
          onClick={() => setBet(min)}
          className="px-3 h-8 rounded-full text-xs font-bold bg-panel3 border border-line text-muted hover:text-white transition active:scale-95 disabled:opacity-40"
        >
          Минимум
        </button>
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            className={`relative w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[92dvh] overflow-y-auto bg-panel border border-line rounded-t-3xl sm:rounded-3xl shadow-card`}
          >
            <button
              onClick={onClose}
              className="absolute right-3 top-3 z-10 w-9 h-9 rounded-full bg-panel2 border border-line flex items-center justify-center hover:border-accent/60 active:scale-90 transition"
              aria-label="Закрыть"
            >
              <X size={16} />
            </button>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ItemCard({
  item,
  ownedUid,
  source,
  selected,
  onClick,
  onSell,
  compact = false,
}: {
  item: ItemTemplate;
  ownedUid?: string;
  source?: string;
  selected?: boolean;
  onClick?: () => void;
  onSell?: () => void;
  compact?: boolean;
}) {
  const { save } = useGame();
  void save;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`relative bg-panel2 border rounded-2xl p-3 flex flex-col items-center text-center gap-2 transition ${
        selected ? 'border-accent shadow-glow' : 'border-line'
      } ${onClick ? 'cursor-pointer hover:border-accent/50' : ''}`}
      onClick={onClick}
    >
      <ItemVisual item={item} size={compact ? 56 : 72} />
      <div className="min-h-[34px] flex flex-col items-center justify-start w-full">
        <div className="font-bold text-sm leading-tight line-clamp-2">{item.name}</div>
        {source && <div className="text-[11px] text-soft mt-0.5 line-clamp-1">{source}</div>}
      </div>
      <RarityBadge rarity={item.rarity} small />
      <div className="text-sm font-extrabold text-accent2">{fmt(item.value)} <span className="text-[10px] text-soft font-semibold">монет</span></div>
      {onSell && ownedUid && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSell();
          }}
          className="mt-1 w-full h-9 rounded-xl bg-panel3 border border-line text-xs font-bold hover:border-amber-400/60 hover:text-amber-300 active:scale-95 transition"
        >
          Продать за {fmt(item.value)}
        </button>
      )}
    </motion.div>
  );
}

export { ITEM_BY_ID };

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="bg-panel border border-line rounded-3xl p-8 flex flex-col items-center text-center gap-3">
      <div className="w-16 h-16 rounded-2xl bg-panel2 border border-line flex items-center justify-center text-accent2">
        {icon}
      </div>
      <div className="font-extrabold text-lg">{title}</div>
      <p className="text-sm text-muted max-w-sm">{text}</p>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  icon,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 mb-5">
      {icon && (
        <div className="w-11 h-11 rounded-2xl btn-primary flex items-center justify-center text-white shrink-0">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <h1 className="text-2xl font-black tracking-tight truncate">{title}</h1>
        {subtitle && <p className="text-sm text-muted truncate">{subtitle}</p>}
      </div>
    </div>
  );
}

export function StatRow({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-line last:border-b-0">
      <span className="text-sm text-muted">{label}</span>
      <span className={`font-bold ${accent ? 'text-accent2' : ''}`}>{value}</span>
    </div>
  );
}

export function HistoryList({
  limit = 8,
  gameFilter,
}: {
  limit?: number;
  gameFilter?: string;
}) {
  const { save } = useGame();
  const rows = useMemo(
    () => save.history.filter((h) => !gameFilter || h.game === gameFilter).slice(0, limit),
    [save.history, gameFilter, limit],
  );
  if (rows.length === 0) {
    return (
      <div className="text-sm text-muted text-center py-6 flex flex-col items-center gap-2">
        <Info size={18} className="text-soft" />
        История пуста — сыграйте первый раунд!
      </div>
    );
  }
  return (
    <div className="divide-y divide-[var(--line)]">
      {rows.map((h) => (
        <div key={h.id} className="flex items-center gap-3 py-2.5">
          <span
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border ${
              h.win ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300' : 'bg-rose-500/10 border-rose-400/30 text-rose-300'
            }`}
          >
            {h.win ? <Trophy size={14} /> : <TrendingDown size={14} />}
          </span>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold truncate">{h.detail}</div>
            <div className="text-[11px] text-soft">
              Ставка {fmt(h.bet)} · {new Date(h.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
          <div className={`font-extrabold text-sm shrink-0 ${h.win ? 'text-emerald-300' : 'text-rose-300'}`}>
            {h.win ? `+${fmt(h.payout)}` : `−${fmt(h.bet)}`}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Toasts() {
  const { toasts, dismissToast, save } = useGame();
  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-24px)] max-w-md flex flex-col gap-2 pointer-events-none">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            initial={{ y: -24, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -16, opacity: 0 }}
            onClick={() => dismissToast(t.id)}
            className="pointer-events-auto text-left bg-panel2/95 backdrop-blur border border-line rounded-2xl px-4 py-3 shadow-card flex items-start gap-3"
          >
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                t.kind === 'win'
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                  : t.kind === 'lose'
                    ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                    : t.kind === 'coin'
                      ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                      : 'bg-accent/20 border-accent/40 text-accent2'
              }`}
            >
              {t.kind === 'coin' ? <Coins size={17} /> : t.kind === 'info' ? <Gift size={17} /> : <Trophy size={17} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-sm">{t.title}</span>
              {t.text && <span className="block text-xs text-muted mt-0.5">{t.text}</span>}
            </span>
          </motion.button>
        ))}
      </AnimatePresence>
      <span className="hidden">{save.balance}</span>
    </div>
  );
}

export function useNow(intervalMs = 1000, active = true): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, active]);
  void intervalMs;
  return now;
}

export function playClick() {
  // звук клика с учётом настроек читается в компонентах через useGame;
  // здесь — тихий fallback для мест без хука
  try {
    sfx.click(true);
  } catch {
    /* noop */
  }
  haptic('click', true);
}
