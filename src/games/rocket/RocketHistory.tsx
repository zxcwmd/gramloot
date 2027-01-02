import type { RocketHistoryEntry } from '../../types';
import { formatMultiplier } from '../../lib/format';

export function RocketHistory({ history }: { history: RocketHistoryEntry[] }) {
  if (history.length === 0) {
    return (
      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[10.5px] text-muted">
        История раундов появится после первого завершения
      </div>
    );
  }

  return (
    <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5">
      {history.map((entry) => {
        const color =
          entry.crashPoint >= 10
            ? 'border-rarity-legendary/40 bg-rarity-legendary/10 text-rarity-legendary'
            : entry.crashPoint >= 2
              ? 'border-accent/30 bg-accent/10 text-accent-400'
              : 'border-rose-500/25 bg-rose-500/[0.08] text-rose-300';
        return (
          <div
            key={entry.roundId}
            className={`flex flex-none items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold ${color}`}
            title={new Date(entry.at).toLocaleTimeString('ru-RU')}
          >
            {formatMultiplier(entry.crashPoint)}
          </div>
        );
      })}
    </div>
  );
}
