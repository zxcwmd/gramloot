import { useMemo, useState } from 'react';
import { Coins, ShieldCheck } from 'lucide-react';
import { useAsync } from '../hooks/useAsync';
import { api } from '../services/api';
import { useApp } from '../state/AppContext';
import { CaseCard } from '../games/cases/CaseCard';
import { CaseOpenModal } from '../games/cases/CaseOpenModal';
import { Skeleton } from '../components/Skeleton';
import { EmptyState, ErrorState } from '../components/Common';
import { AnimatedNumber } from '../components/AnimatedNumber';
import type { LootCase } from '../types';

export function CasesPage() {
  const { wallet, refresh } = useApp();
  const cases = useAsync(() => api.cases(), []);
  const [selected, setSelected] = useState<LootCase | null>(null);

  const list = useMemo(() => cases.data?.cases ?? [], [cases.data]);

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Кейсы</h1>
          <p className="mt-0.5 text-xs text-muted">Предметы, редкости и честные шансы</p>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-3 py-1.5 text-sm font-semibold text-white">
          <Coins className="h-4 w-4 text-accent-400" />
          <AnimatedNumber value={wallet.coins} compact />
        </div>
      </header>

      <div className="flex items-start gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3 text-[11px] leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-accent-400" />
        <span>
          Содержимое кейсов и вероятности публикуются до открытия. Победный предмет, последовательность рулетки и списание баланса
          рассчитывает сервер в одной транзакции.
        </span>
      </div>

      {cases.loading ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-64 rounded-3xl" />
          ))}
        </div>
      ) : cases.error ? (
        <ErrorState message={cases.error} onRetry={() => void cases.reload()} />
      ) : list.length === 0 ? (
        <EmptyState title="Кейсы недоступны" description="Администратор ещё не добавил активные кейсы." />
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {list.map((item, index) => (
            <CaseCard key={item.id} lootCase={item} index={index} onOpen={() => setSelected(item)} />
          ))}
        </div>
      )}

      <CaseOpenModal
        lootCase={selected}
        onClose={() => setSelected(null)}
        onOpened={() => {
          void refresh();
          void cases.reload();
        }}
      />
    </div>
  );
}
