import { useEffect, useMemo, useState } from 'react';
import { Save, SlidersHorizontal, TrendingUp, Rocket as RocketIcon, Package } from 'lucide-react';
import { api } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { useApp } from '../state/AppContext';
import { Button } from '../components/Button';
import { ErrorState, Spinner } from '../components/Common';
import { AdminCard, Field, NumberInput, TextArea } from './ui';
import type { AdminGameConfigs, SlotsConfig } from '../types';

export function GamesPanel() {
  const { toast } = useApp();
  const data = useAsync(() => api.admin.games(), []);
  const [configs, setConfigs] = useState<AdminGameConfigs | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    if (data.data?.configs) setConfigs(data.data.configs as unknown as AdminGameConfigs);
  }, [data.data]);

  const slotsRtp = useMemo(() => {
    if (!configs) return 0;
    const total = configs.slots.symbols.reduce((sum, symbol) => sum + Math.max(1, symbol.weight), 0);
    let rtp = 0;
    for (const symbol of configs.slots.symbols) {
      const probability = Math.max(1, symbol.weight) / total;
      rtp += probability ** 3 * symbol.payoutThree + 3 * probability ** 2 * (1 - probability) * symbol.payoutTwo;
    }
    return Number((rtp * 100).toFixed(2));
  }, [configs]);

  const totalWeight = configs?.slots.symbols.reduce((sum, symbol) => sum + Math.max(1, symbol.weight), 0) ?? 0;

  const save = async (key: 'slots' | 'upgrades' | 'rocket' | 'cases') => {
    if (!configs) return;
    setSaving(key);
    try {
      await api.admin.updateGame(key, configs[key]);
      toast({
        title: 'Конфигурация сохранена',
        description: 'Изменения применяются к новым раундам. Уже запущенные раунды используют прежние правила.',
        variant: 'success',
      });
      await data.reload();
    } catch (error) {
      toast({ title: 'Не удалось сохранить', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    } finally {
      setSaving(null);
    }
  };

  if (data.loading || !configs) return <Spinner label="Загружаем конфигурации" />;
  if (data.error) return <ErrorState message={data.error} onRetry={() => void data.reload()} />;

  const updateSlots = (patch: Partial<SlotsConfig>) => setConfigs({ ...configs, slots: { ...configs.slots, ...patch } });

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-3 text-[10.5px] leading-relaxed text-amber-100/80">
        Изменения вероятностей и множителей применяются к новым раундам. Пользователям показываются действующие правила и
        вероятности на экранах игр. Все правки фиксируются в журнале администратора.
      </div>

      <AdminCard
        title="Слоты"
        description={`Символов: ${configs.slots.symbols.length} · суммарный вес: ${totalWeight} · RTP ≈ ${slotsRtp}%`}
        action={
          <Button size="sm" loading={saving === 'slots'} icon={<Save className="h-3.5 w-3.5" />} onClick={() => void save('slots')}>
            Сохранить
          </Button>
        }
      >
        <div className="space-y-2.5">
          <label className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2">
            <span className="text-[11.5px] text-white">Режим включён</span>
            <input type="checkbox" checked={configs.slots.enabled} onChange={(event) => updateSlots({ enabled: event.target.checked })} className="h-4 w-4 accent-[#229ED9]" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Мин. ставка">
              <NumberInput value={configs.slots.minBet} onChange={(event) => updateSlots({ minBet: Number(event.target.value) })} />
            </Field>
            <Field label="Макс. ставка">
              <NumberInput value={configs.slots.maxBet} onChange={(event) => updateSlots({ maxBet: Number(event.target.value) })} />
            </Field>
          </div>

          <div className="overflow-hidden rounded-xl border border-white/[0.06]">
            <div className="grid grid-cols-[1.3fr_0.8fr_0.8fr_0.8fr_0.7fr] gap-1 bg-white/[0.04] px-2 py-1.5 text-[9px] uppercase tracking-wide text-muted">
              <span>Символ</span>
              <span>Вес</span>
              <span>×3</span>
              <span>×2</span>
              <span>Шанс</span>
            </div>
            {configs.slots.symbols.map((symbol, index) => (
              <div key={symbol.id} className="grid grid-cols-[1.3fr_0.8fr_0.8fr_0.8fr_0.7fr] items-center gap-1 border-t border-white/[0.04] px-2 py-1.5">
                <span className="flex items-center gap-1 truncate text-[10.5px] text-white">
                  <span className="text-sm">{symbol.icon}</span>
                  {symbol.label}
                </span>
                <input
                  type="number"
                  min={1}
                  value={symbol.weight}
                  onChange={(event) => {
                    const symbols = configs.slots.symbols.map((entry, position) =>
                      position === index ? { ...entry, weight: Math.max(1, Number(event.target.value) || 1) } : entry,
                    );
                    updateSlots({ symbols });
                  }}
                  className="h-7 w-full rounded-md border border-white/10 bg-ink-900 px-1 text-[10.5px] text-white"
                />
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={symbol.payoutThree}
                  onChange={(event) => {
                    const symbols = configs.slots.symbols.map((entry, position) =>
                      position === index ? { ...entry, payoutThree: Number(event.target.value) || 0 } : entry,
                    );
                    updateSlots({ symbols });
                  }}
                  className="h-7 w-full rounded-md border border-white/10 bg-ink-900 px-1 text-[10.5px] text-white"
                />
                <input
                  type="number"
                  min={0}
                  step="0.05"
                  value={symbol.payoutTwo}
                  onChange={(event) => {
                    const symbols = configs.slots.symbols.map((entry, position) =>
                      position === index ? { ...entry, payoutTwo: Number(event.target.value) || 0 } : entry,
                    );
                    updateSlots({ symbols });
                  }}
                  className="h-7 w-full rounded-md border border-white/10 bg-ink-900 px-1 text-[10.5px] text-white"
                />
                <span className="text-[10px] text-white/60">{((Math.max(1, symbol.weight) / Math.max(1, totalWeight)) * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
          <Field label="Правила (видны игрокам)">
            <TextArea value={configs.slots.rules} onChange={(event) => updateSlots({ rules: event.target.value })} />
          </Field>
        </div>
      </AdminCard>

      <AdminCard
        title="Апгрейды"
        description="Комиссия и границы шанса"
        action={
          <Button size="sm" loading={saving === 'upgrades'} icon={<TrendingUp className="h-3.5 w-3.5" />} onClick={() => void save('upgrades')}>
            Сохранить
          </Button>
        }
      >
        <div className="space-y-2.5">
          <label className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2">
            <span className="text-[11.5px] text-white">Режим включён</span>
            <input
              type="checkbox"
              checked={configs.upgrades.enabled}
              onChange={(event) => setConfigs({ ...configs, upgrades: { ...configs.upgrades, enabled: event.target.checked } })}
              className="h-4 w-4 accent-[#229ED9]"
            />
          </label>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Комиссия, %">
              <NumberInput
                value={configs.upgrades.edgePercent}
                onChange={(event) => setConfigs({ ...configs, upgrades: { ...configs.upgrades, edgePercent: Number(event.target.value) } })}
              />
            </Field>
            <Field label="Мин. шанс, %">
              <NumberInput
                value={configs.upgrades.minChancePercent}
                onChange={(event) => setConfigs({ ...configs, upgrades: { ...configs.upgrades, minChancePercent: Number(event.target.value) } })}
              />
            </Field>
            <Field label="Макс. шанс, %">
              <NumberInput
                value={configs.upgrades.maxChancePercent}
                onChange={(event) => setConfigs({ ...configs, upgrades: { ...configs.upgrades, maxChancePercent: Number(event.target.value) } })}
              />
            </Field>
          </div>
          <Field label="Правила">
            <TextArea value={configs.upgrades.rules} onChange={(event) => setConfigs({ ...configs, upgrades: { ...configs.upgrades, rules: event.target.value } })} />
          </Field>
        </div>
      </AdminCard>

      <AdminCard
        title="Ракетка"
        description="Кривая роста и преимущество"
        action={
          <Button size="sm" loading={saving === 'rocket'} icon={<RocketIcon className="h-3.5 w-3.5" />} onClick={() => void save('rocket')}>
            Сохранить
          </Button>
        }
      >
        <div className="space-y-2.5">
          <label className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2">
            <span className="text-[11.5px] text-white">Режим включён</span>
            <input
              type="checkbox"
              checked={configs.rocket.enabled}
              onChange={(event) => setConfigs({ ...configs, rocket: { ...configs.rocket, enabled: event.target.checked } })}
              className="h-4 w-4 accent-[#229ED9]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Мин. ставка">
              <NumberInput value={configs.rocket.minBet} onChange={(event) => setConfigs({ ...configs, rocket: { ...configs.rocket, minBet: Number(event.target.value) } })} />
            </Field>
            <Field label="Макс. ставка">
              <NumberInput value={configs.rocket.maxBet} onChange={(event) => setConfigs({ ...configs, rocket: { ...configs.rocket, maxBet: Number(event.target.value) } })} />
            </Field>
            <Field label="Рост (e^kt)" hint="0.02–0.3">
              <NumberInput
                step="0.001"
                value={configs.rocket.growthPerSecond}
                onChange={(event) => setConfigs({ ...configs, rocket: { ...configs.rocket, growthPerSecond: Number(event.target.value) } })}
              />
            </Field>
            <Field label="Преимущество, %">
              <NumberInput
                value={configs.rocket.houseEdgePercent}
                onChange={(event) => setConfigs({ ...configs, rocket: { ...configs.rocket, houseEdgePercent: Number(event.target.value) } })}
              />
            </Field>
            <Field label="Ожидание, с">
              <NumberInput
                value={configs.rocket.waitingSeconds}
                onChange={(event) => setConfigs({ ...configs, rocket: { ...configs.rocket, waitingSeconds: Number(event.target.value) } })}
              />
            </Field>
            <Field label="Пауза, с">
              <NumberInput
                value={configs.rocket.cooldownSeconds}
                onChange={(event) => setConfigs({ ...configs, rocket: { ...configs.rocket, cooldownSeconds: Number(event.target.value) } })}
              />
            </Field>
            <Field label="Макс. множитель">
              <NumberInput
                value={configs.rocket.maxMultiplier}
                onChange={(event) => setConfigs({ ...configs, rocket: { ...configs.rocket, maxMultiplier: Number(event.target.value) } })}
              />
            </Field>
          </div>
          <Field label="Правила">
            <TextArea value={configs.rocket.rules} onChange={(event) => setConfigs({ ...configs, rocket: { ...configs.rocket, rules: event.target.value } })} />
          </Field>
        </div>
      </AdminCard>

      <AdminCard
        title="Кейсы"
        description="Глобальное включение режима"
        action={
          <Button size="sm" loading={saving === 'cases'} icon={<Package className="h-3.5 w-3.5" />} onClick={() => void save('cases')}>
            Сохранить
          </Button>
        }
      >
        <label className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2">
          <span className="text-[11.5px] text-white">Открытие кейсов включено</span>
          <input
            type="checkbox"
            checked={configs.cases.enabled}
            onChange={(event) => setConfigs({ ...configs, cases: { ...configs.cases, enabled: event.target.checked } })}
            className="h-4 w-4 accent-[#229ED9]"
          />
        </label>
        <p className="mt-2 flex items-center gap-1 text-[10px] text-white/35">
          <SlidersHorizontal className="h-3 w-3" /> При отключении игроки видят сообщение, а сервер отклоняет открытие.
        </p>
      </AdminCard>
    </div>
  );
}
