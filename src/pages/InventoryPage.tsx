import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Backpack, Coins, PackageOpen, Search, Sparkles, X } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../state/AppContext';
import { useAsync } from '../hooks/useAsync';
import { useDebounced } from '../hooks/useDebounced';
import { ItemCard } from '../components/ItemCard';
import { EmptyState, ErrorState, Segmented } from '../components/Common';
import { SkeletonGrid } from '../components/Skeleton';
import { Button } from '../components/Button';
import { ItemDetailsSheet } from '../inventory/ItemDetailsSheet';
import { RARITY_ORDER, rarityStyle } from '../lib/rarity';
import { formatCompact, formatNumber } from '../lib/format';
import type { InventoryEntry, Rarity } from '../types';
import { haptic } from '../telegram/sdk';

type SortMode = 'value_desc' | 'value_asc' | 'date_desc' | 'date_asc';

export function InventoryPage() {
  const { me } = useApp();
  const [search, setSearch] = useState('');
  const [rarity, setRarity] = useState<'all' | Rarity>('all');
  const [sort, setSort] = useState<SortMode>('value_desc');
  const [selected, setSelected] = useState<InventoryEntry | null>(null);
  const debouncedSearch = useDebounced(search, 280);

  const inventory = useAsync(
    () => api.inventory({ search: debouncedSearch || undefined, rarity, sort }),
    [debouncedSearch, rarity, sort],
  );

  const entries = inventory.data?.entries ?? [];
  const stats = inventory.data?.stats;

  const totalValue = useMemo(() => entries.reduce((sum, entry) => sum + entry.item.valueCoins, 0), [entries]);

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Инвентарь</h1>
          <p className="mt-0.5 text-xs text-muted">{stats?.total ?? 0} предметов · {formatCompact(totalValue)} G стоимость</p>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/25 bg-accent/10">
          <Backpack className="h-5 w-5 text-accent-400" />
        </div>
      </header>

      <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wide text-muted">По редкости</span>
        </div>
        <div className="mt-2 flex gap-1.5 overflow-x-auto no-scrollbar">
          {RARITY_ORDER.map((value) => {
            const style = rarityStyle(value);
            const count = stats?.byRarity?.[value] ?? 0;
            const active = rarity === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => {
                  haptic('selection');
                  setRarity(active ? 'all' : value);
                }}
                className={`flex flex-none items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                  active ? `${style.border} ${style.bg} ${style.text}` : 'border-white/[0.06] bg-white/[0.02] text-muted'
                }`}
              >
                {style.label}
                <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[9px]">{count}</span>
              </button>
            );
          })}
          {rarity !== 'all' && (
            <button type="button" onClick={() => setRarity('all')} className="flex flex-none items-center gap-1 rounded-full border border-white/10 px-2 py-1 text-[10px] text-white/70">
              <X className="h-3 w-3" /> сброс
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-2 rounded-2xl border border-white/10 bg-ink-800/70 px-3">
          <Search className="h-4 w-4 flex-none text-muted" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Поиск по названию или коллекции"
            className="h-10 w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} aria-label="Очистить">
              <X className="h-4 w-4 text-muted" />
            </button>
          )}
        </div>
        <Segmented
          value={sort}
          onChange={(value) => setSort(value)}
          options={[
            { value: 'value_desc', label: 'Дороже' },
            { value: 'value_asc', label: 'Дешевле' },
            { value: 'date_desc', label: 'Новые' },
            { value: 'date_asc', label: 'Старые' },
          ]}
          className="flex-none"
          size="sm"
        />
      </div>

      {inventory.loading ? (
        <SkeletonGrid count={6} />
      ) : inventory.error ? (
        <ErrorState message={inventory.error} onRetry={() => void inventory.reload()} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<PackageOpen className="h-5 w-5" />}
          title={search || rarity !== 'all' ? 'Ничего не найдено' : 'Инвентарь пока пуст'}
          description={
            search || rarity !== 'all'
              ? 'Попробуйте изменить фильтры или поисковый запрос.'
              : 'Откройте кейс или сыграйте в режимы, чтобы получить коллекционные предметы. Инвентарь сохраняется на сервере.'
          }
          action={
            <Link to="/cases">
              <Button size="sm" icon={<Sparkles className="h-4 w-4" />}>
                Открыть кейсы
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {entries.map((entry) => (
            <ItemCard key={entry.id} item={entry.item} onClick={() => setSelected(entry)} />
          ))}
        </div>
      )}

      <div className="flex items-center justify-between rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[10.5px] text-muted">
        <span className="flex items-center gap-1.5">
          <Coins className="h-3 w-3 text-accent-400" />
          Суммарная стоимость показанных предметов
        </span>
        <span className="font-semibold text-white/85">{formatNumber(totalValue)} G</span>
      </div>

      <div className="rounded-2xl border border-white/[0.05] bg-white/[0.015] p-3 text-[10px] leading-relaxed text-white/35">
        Предметы хранятся на сервере и привязаны к вашему аккаунту {me?.user.username ? `@${me.user.username}` : ''}. Названия
        отображаются без серийных номеров; изображения — собственные иллюстрации GramLOOT без водяных знаков.
      </div>

      <ItemDetailsSheet entry={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
