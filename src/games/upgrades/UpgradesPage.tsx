import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Backpack, Coins, Info, Percent, RefreshCw, Search, Sparkles, TrendingUp } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useApp } from '../../state/AppContext';
import { useAsync } from '../../hooks/useAsync';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { ItemCard } from '../../components/ItemCard';
import { ItemImage } from '../../components/ItemImage';
import { RarityBadge } from '../../components/RarityBadge';
import { RewardOverlay } from '../../components/RewardOverlay';
import { ProgressRing } from '../../components/ProgressRing';
import { EmptyState, ErrorState, SectionTitle, Segmented } from '../../components/Common';
import { SkeletonGrid } from '../../components/Skeleton';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { formatNumber } from '../../lib/format';
import { newIdempotencyKey } from '../../lib/cn';
import { haptic } from '../../telegram/sdk';
import type { InventoryEntry, UpgradeAttemptResult, UpgradeTarget } from '../../types';

type Phase = 'pick-source' | 'pick-target';

export function UpgradesPage() {
  const { wallet, refresh, toast } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>('pick-source');
  const [source, setSource] = useState<InventoryEntry | null>(null);
  const [target, setTarget] = useState<UpgradeTarget | null>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'chance' | 'value'>('chance');
  const [attempting, setAttempting] = useState(false);
  const [result, setResult] = useState<UpgradeAttemptResult | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [inventoryVersion, setInventoryVersion] = useState(0);

  const inventory = useAsync(() => api.inventory({ sort: 'value_desc' }), [inventoryVersion]);
  const preview = useAsync(
    () => (source ? api.upgradePreview(source.id) : Promise.resolve(null)),
    [source?.id, inventoryVersion],
  );

  useEffect(() => {
    setTarget(null);
  }, [source?.id]);

  // Переход из инвентаря: сразу подставляем выбранный предмет.
  useEffect(() => {
    const inventoryId = (location.state as { inventoryId?: string } | null)?.inventoryId;
    if (!inventoryId || !inventory.data) return;
    const entry = inventory.data.entries.find((item) => item.id === inventoryId);
    if (entry) {
      setSource(entry);
      setPhase('pick-target');
      navigate('/upgrades', { replace: true, state: null });
    }
  }, [inventory.data, location.state, navigate]);

  const entries = useMemo(() => {
    const list = inventory.data?.entries ?? [];
    if (!search.trim()) return list;
    const query = search.trim().toLowerCase();
    return list.filter((entry) => entry.item.name.toLowerCase().includes(query) || entry.item.collection.toLowerCase().includes(query));
  }, [inventory.data, search]);

  const targets = useMemo(() => {
    const list = preview.data?.targets ?? [];
    const filtered = list.filter((entry) => entry.item.valueCoins > (source?.item.valueCoins ?? 0));
    const base = filtered.length > 0 ? filtered : list;
    return base.slice().sort((a, b) => (sort === 'chance' ? b.chancePercent - a.chancePercent : b.potentialValue - a.potentialValue));
  }, [preview.data, source?.item.valueCoins, sort]);

  const handleAttempt = async () => {
    if (!source || !target || attempting) return;
    setAttempting(true);
    haptic('medium');
    try {
      const data = await api.upgradeAttempt(source.id, target.item.id, newIdempotencyKey('upgrade'));
      // Даём круговой анимации завершиться, чтобы результат не «прыгал».
      await new Promise((resolve) => setTimeout(resolve, 2200));
      setResult(data);
      setShowResult(true);
      haptic(data.success ? 'success' : 'error');
      await refresh();
      setInventoryVersion((value) => value + 1);
      setSource(null);
      setTarget(null);
      setPhase('pick-source');
    } catch (error) {
      toast({
        title: 'Апгрейд не выполнен',
        description: error instanceof ApiError ? error.message : 'Попробуйте ещё раз',
        variant: 'error',
      });
    } finally {
      setAttempting(false);
    }
  };

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.18em] text-muted">Коллекции</div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Апгрейды</h1>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-3 py-1.5 text-sm font-semibold text-white">
          <Coins className="h-4 w-4 text-accent-400" />
          <AnimatedNumber value={wallet.coins} compact />
        </div>
      </header>

      <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.16em]">
        <span className={phase === 'pick-source' ? 'text-accent-400' : 'text-white/25'}>Шаг 1 · предмет</span>
        <span className="h-px flex-1 bg-white/10" />
        <span className={phase === 'pick-target' ? 'text-accent-400' : 'text-white/25'}>Шаг 2 · цель</span>
      </div>

      <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3 text-[11px] leading-relaxed text-muted">
        <div className="flex items-center gap-1.5 font-semibold text-white/85">
          <Percent className="h-3.5 w-3.5 text-accent-400" />
          Прозрачная формула
        </div>
        <div className="mt-1 font-mono text-[10.5px] text-accent-400">
          chance = (value_source / value_target) × (100% − {preview.data?.config.edgePercent ?? 6}%)
        </div>
        <div className="mt-1">
          Диапазон {preview.data?.config.minChancePercent ?? 1}%–{preview.data?.config.maxChancePercent ?? 95}%. Итоговый шанс считает и применяет
          сервер; интерфейс показывает то же значение.
        </div>
      </div>

      {!source ? (
        <section>
          <SectionTitle
            title="Шаг 1 · Исходный предмет"
            subtitle="Выберите предмет из инвентаря"
            action={
              <Link to="/inventory" className="flex items-center gap-1 text-[11px] font-medium text-accent-400">
                <Backpack className="h-3 w-3" /> Инвентарь
              </Link>
            }
          />

          <div className="mb-3 flex items-center gap-2 rounded-2xl border border-white/10 bg-ink-800/70 px-3">
            <Search className="h-4 w-4 flex-none text-muted" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Поиск по названию"
              className="h-10 w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30"
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="text-[10px] text-muted">
                сброс
              </button>
            )}
          </div>

          {inventory.loading ? (
            <SkeletonGrid count={6} />
          ) : inventory.error ? (
            <ErrorState message={inventory.error} onRetry={() => void inventory.reload()} />
          ) : entries.length === 0 ? (
            <EmptyState
              title="Инвентарь пуст"
              description="Откройте кейс, чтобы получить предметы для апгрейда."
              action={
                <Link to="/cases">
                  <Button size="sm">Открыть кейсы</Button>
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {entries.map((entry) => (
                <ItemCard
                  key={entry.id}
                  item={entry.item}
                  onClick={() => {
                    haptic('light');
                    setSource(entry);
                    setPhase('pick-target');
                  }}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          <section className="rounded-3xl border border-white/[0.08] bg-ink-800 p-3.5">
            <div className="flex items-center justify-between">
              <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Исходный предмет</div>
              <button
                type="button"
                onClick={() => {
                  setSource(null);
                  setTarget(null);
                  setPhase('pick-source');
                }}
                className="text-[10.5px] font-medium text-accent-400"
              >
                изменить
              </button>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <ItemImage src={source.item.imageUrl} alt={source.item.name} rarity={source.item.rarity} size={72} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-white">{source.item.name}</div>
                <div className="truncate text-[10px] text-muted">{source.item.collection}</div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <RarityBadge rarity={source.item.rarity} />
                  <span className="chip text-[10px]">
                    <Coins className="h-3 w-3 text-accent-400" /> {formatNumber(source.item.valueCoins)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section>
            <SectionTitle
              title="Шаг 2 · Целевой предмет"
              subtitle="Чем выше стоимость цели, тем ниже шанс"
              action={
                <Segmented
                  size="sm"
                  value={sort}
                  onChange={setSort}
                  options={[
                    { value: 'chance', label: 'По шансу' },
                    { value: 'value', label: 'По цене' },
                  ]}
                />
              }
            />

            {preview.loading ? (
              <SkeletonGrid count={4} />
            ) : targets.length === 0 ? (
              <EmptyState title="Нет доступных целей" description="Добавьте предметы в каталог или выберите другой исходный предмет." />
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {targets.map((entry) => {
                  const active = target?.item.id === entry.item.id;
                  return (
                    <motion.button
                      key={entry.item.id}
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        haptic('selection');
                        setTarget(entry);
                      }}
                      className={`relative flex items-center gap-2.5 rounded-2xl border p-2 text-left transition-colors ${
                        active ? 'border-accent/60 bg-accent/[0.12]' : 'border-white/[0.06] bg-white/[0.025]'
                      }`}
                    >
                      <ItemImage src={entry.item.imageUrl} alt={entry.item.name} rarity={entry.item.rarity} size={48} glow={false} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11.5px] font-semibold text-white">{entry.item.name}</div>
                        <div className="mt-0.5 flex items-center gap-1 text-[9.5px] text-muted">
                          <Coins className="h-2.5 w-2.5" /> {formatNumber(entry.potentialValue)}
                        </div>
                        <div className="mt-1 flex items-center gap-1">
                          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-300">
                            {entry.chancePercent}%
                          </span>
                          <RarityBadge rarity={entry.item.rarity} showIcon={false} />
                        </div>
                      </div>
                      {active && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-accent" />}
                    </motion.button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="sticky bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-20 rounded-2xl border border-white/10 bg-ink-850/95 p-3 shadow-[0_-10px_40px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl lg:bottom-2">
            {target ? (
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <ItemImage src={source.item.imageUrl} alt="" size={34} glow={false} rarity={source.item.rarity} />
                  <ArrowRight className="h-3.5 w-3.5 text-muted" />
                  <ItemImage src={target.item.imageUrl} alt="" size={34} glow={false} rarity={target.item.rarity} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] text-muted">Шанс успеха</div>
                  <div className="text-sm font-bold text-emerald-300">{target.chancePercent}%</div>
                </div>
                <Button loading={attempting} onClick={() => void handleAttempt()} icon={<Sparkles className="h-4 w-4" />}>
                  Улучшить
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[11px] text-muted">
                <Info className="h-3.5 w-3.5" />
                Выберите целевой предмет, чтобы увидеть шанс и запустить попытку
              </div>
            )}
          </section>
        </>
      )}

      <section>
        <SectionTitle title="Правила апгрейда" subtitle="Действуют для новых попыток" />
        <div className="space-y-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5 text-[11px] leading-relaxed text-muted">
          <p>{preview.data?.config.rules ?? 'Загрузка правил…'}</p>
          <p>
            Исходный предмет списывается при любой попытке. При успехе в инвентарь добавляется целевой предмет, при неудаче —
            ничего. Повторный запрос с тем же ключом идемпотентности не расходует предмет повторно.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link to="/inventory" className="chip text-[10px] text-accent-400">
              <Backpack className="h-3 w-3" /> Инвентарь
            </Link>
            <button type="button" className="chip text-[10px]" onClick={() => setInventoryVersion((value) => value + 1)}>
              <RefreshCw className="h-3 w-3" /> Обновить данные
            </button>
            <span className="chip text-[10px]">
              <TrendingUp className="h-3 w-3" /> {inventory.data?.entries.length ?? 0} предметов
            </span>
          </div>
        </div>
      </section>

      <Modal
        open={attempting}
        onClose={() => undefined}
        dismissible={false}
        hideClose
        title="Апгрейд предмета"
        subtitle="Сервер рассчитывает результат"
        size="sm"
      >
        <div className="flex flex-col items-center gap-4 py-4">
          <ProgressRing progress={0.92} size={168} stroke={10} color={target?.item.rarity === 'legendary' ? '#F5B544' : '#229ED9'}>
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'linear' }}
              className="absolute inset-3 rounded-full border border-dashed border-white/15"
            />
            <div className="text-[10px] uppercase tracking-[0.16em] text-muted">шанс</div>
            <div className="text-2xl font-bold text-white">{target?.chancePercent}%</div>
          </ProgressRing>
          <div className="text-center text-xs text-muted">
            {source?.item.name} → {target?.item.name}
            <div className="mt-1 text-[10px] text-white/35">Не закрывайте окно</div>
          </div>
        </div>
      </Modal>

      <RewardOverlay
        open={showResult && Boolean(result)}
        item={result?.success ? result.targetItem : result?.sourceItem}
        tone={result?.success ? 'success' : 'fail'}
        title={result?.success ? 'Улучшение успешно!' : 'Не повезло'}
        subtitle={result?.success ? `Шанс был ${result.chancePercent}%` : `Шанс был ${result?.chancePercent}% · предмет списан`}
        actionLabel={result?.success ? 'Отлично' : 'Понятно'}
        onClose={() => {
          setShowResult(false);
          setResult(null);
        }}
        extra={
          !result?.success ? (
            <div className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2 text-[10px] text-muted">
              Попробуйте другой предмет или цель с более высоким шансом.
            </div>
          ) : undefined
        }
      />
    </div>
  );
}
