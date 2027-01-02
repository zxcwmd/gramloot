import { useEffect, useState } from 'react';
import { Eye, ListPlus, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { useApp } from '../state/AppContext';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { ItemImage } from '../components/ItemImage';
import { ErrorState, Spinner } from '../components/Common';
import { AdminBadge, AdminCard, Field, NumberInput, TextArea, TextInput } from './ui';
import { formatNumber } from '../lib/format';
import type { Item, LootCase } from '../types';

interface CaseForm {
  name: string;
  description: string;
  priceCoins: number;
  imageUrl: string;
  accent: string;
  isActive: boolean;
  sortOrder: number;
}

const EMPTY: CaseForm = {
  name: '',
  description: '',
  priceCoins: 5000,
  imageUrl: '/art/cases/starter.svg',
  accent: '#229ED9',
  isActive: true,
  sortOrder: 100,
};

export function CasesPanel() {
  const { toast } = useApp();
  const data = useAsync(() => api.admin.cases(), []);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LootCase | null>(null);
  const [form, setForm] = useState<CaseForm>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<LootCase | null>(null);

  const [managing, setManaging] = useState<LootCase | null>(null);
  const [selection, setSelection] = useState<Array<{ itemId: string; weight: number }>>([]);
  const [preview, setPreview] = useState<Item[] | null>(null);

  const items = data.data?.items ?? [];
  const cases = data.data?.cases ?? [];
  useEffect(() => {
    if (!formOpen) return;
    if (editing) {
      setForm({
        name: editing.name,
        description: editing.description ?? '',
        priceCoins: editing.priceCoins,
        imageUrl: editing.imageUrl,
        accent: editing.accent,
        isActive: editing.isActive,
        sortOrder: 0,
      });
    } else {
      setForm(EMPTY);
    }
  }, [editing, formOpen]);

  useEffect(() => {
    if (!managing) return;
    const contents = managing.contents ?? [];
    setSelection(contents.map((entry) => ({ itemId: entry.item.id, weight: entry.weight })));
  }, [managing]);

  const saveCase = async () => {
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        description: form.description || null,
        priceCoins: form.priceCoins,
        imageUrl: form.imageUrl,
        accent: form.accent,
        isActive: form.isActive,
        sortOrder: form.sortOrder,
      };
      if (editing) {
        await api.admin.updateCase(editing.id, payload);
        toast({ title: 'Кейс обновлён', variant: 'success' });
      } else {
        const created = await api.admin.createCase(payload);
        toast({ title: 'Кейс создан', description: 'Теперь добавьте предметы и веса.', variant: 'success' });
        setManaging(created.case);
      }
      setFormOpen(false);
      setEditing(null);
      await data.reload();
    } catch (error) {
      toast({ title: 'Не удалось сохранить кейс', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const saveItems = async () => {
    if (!managing) return;
    if (selection.length === 0) {
      toast({ title: 'Добавьте хотя бы один предмет', variant: 'warning' });
      return;
    }
    setSaving(true);
    try {
      await api.admin.setCaseItems(managing.id, selection);
      toast({ title: 'Содержимое сохранено', description: 'Вероятности пересчитаны по весам.', variant: 'success' });
      setManaging(null);
      await data.reload();
    } catch (error) {
      toast({ title: 'Ошибка сохранения', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const deleteCase = async () => {
    if (!deleting) return;
    try {
      await api.admin.deleteCase(deleting.id);
      toast({ title: 'Кейс удалён', variant: 'success' });
      setDeleting(null);
      await data.reload();
    } catch (error) {
      toast({ title: 'Ошибка', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    }
  };

  const runPreview = async (lootCase: LootCase) => {
    try {
      const result = await api.admin.previewRoulette(lootCase.id);
      setPreview(result.strip);
    } catch (error) {
      toast({ title: 'Предпросмотр недоступен', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    }
  };

  if (data.loading) return <Spinner label="Загружаем кейсы" />;
  if (data.error) return <ErrorState message={data.error} onRetry={() => void data.reload()} />;

  return (
    <div className="space-y-3">
      <AdminCard
        title="Кейсы"
        description="Стоимость, содержимое и вероятности выпадения"
        action={
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => { setEditing(null); setFormOpen(true); }}>
            Новый кейс
          </Button>
        }
      >
        <div className="space-y-2">
          {cases.map((lootCase) => (
            <div key={lootCase.id} className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-2.5">
              <div className="flex items-center gap-2">
                <img src={lootCase.imageUrl} alt="" className="h-10 w-10 object-contain" loading="lazy" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[12px] font-semibold text-white">{lootCase.name}</span>
                    {!lootCase.isActive && <AdminBadge tone="warning">выключен</AdminBadge>}
                  </div>
                  <div className="text-[9.5px] text-muted">
                    {formatNumber(lootCase.priceCoins)} G · {lootCase.itemCount} предметов
                  </div>
                </div>
                <button type="button" className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.05]" onClick={() => setManaging(lootCase)} aria-label="Содержимое">
                  <ListPlus className="h-3 w-3" />
                </button>
                <button type="button" className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.05]" onClick={() => void runPreview(lootCase)} aria-label="Предпросмотр">
                  <Eye className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.05]"
                  onClick={() => { setEditing(lootCase); setFormOpen(true); }}
                  aria-label="Редактировать"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button type="button" className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/10 text-rose-300" onClick={() => setDeleting(lootCase)} aria-label="Удалить">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {(lootCase.contents ?? []).slice(0, 8).map((entry) => (
                  <span key={entry.item.id} className="rounded-md bg-white/[0.04] px-1.5 py-0.5 text-[9px] text-white/60">
                    {entry.item.name} · {entry.chance.toFixed(1)}%
                  </span>
                ))}
                {(lootCase.contents?.length ?? 0) > 8 && <span className="text-[9px] text-white/35">+{(lootCase.contents?.length ?? 0) - 8}</span>}
              </div>
            </div>
          ))}
          {cases.length === 0 && <div className="py-4 text-center text-[11px] text-muted">Кейсов пока нет.</div>}
        </div>
      </AdminCard>

      <Modal
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        title={editing ? 'Редактировать кейс' : 'Новый кейс'}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setFormOpen(false); setEditing(null); }}>
              Отмена
            </Button>
            <Button loading={saving} onClick={() => void saveCase()}>
              Сохранить
            </Button>
          </div>
        }
      >
        <div className="space-y-2.5">
          <Field label="Название">
            <TextInput value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label="Описание">
            <TextArea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Стоимость (G)">
              <NumberInput value={form.priceCoins} onChange={(event) => setForm({ ...form, priceCoins: Number(event.target.value) })} />
            </Field>
            <Field label="Акцентный цвет">
              <TextInput value={form.accent} onChange={(event) => setForm({ ...form, accent: event.target.value })} placeholder="#229ED9" />
            </Field>
          </div>
          <Field label="Изображение кейса" hint="Путь /art/cases/... или загруженный /uploads/...">
            <TextInput value={form.imageUrl} onChange={(event) => setForm({ ...form, imageUrl: event.target.value })} />
          </Field>
          <Field label="Порядок сортировки">
            <NumberInput value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: Number(event.target.value) })} />
          </Field>
          <label className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5">
            <span className="text-[12px] text-white">Кейс активен</span>
            <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} className="h-4 w-4 accent-[#229ED9]" />
          </label>
        </div>
      </Modal>

      <Modal
        open={Boolean(managing)}
        onClose={() => setManaging(null)}
        title={`Содержимое · ${managing?.name ?? ''}`}
        subtitle="Отметьте предметы и задайте веса"
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setManaging(null)}>
              Закрыть
            </Button>
            <Button loading={saving} onClick={() => void saveItems()}>
              Сохранить ({selection.length})
            </Button>
          </div>
        }
      >
        <div className="space-y-1.5">
          {items.map((item) => {
            const current = selection.find((entry) => entry.itemId === item.id);
            const checked = Boolean(current);
            return (
              <div key={item.id} className="flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] p-2">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(event) =>
                    setSelection((prev) =>
                      event.target.checked
                        ? [...prev, { itemId: item.id, weight: 100 }]
                        : prev.filter((entry) => entry.itemId !== item.id),
                    )
                  }
                  className="h-4 w-4 accent-[#229ED9]"
                />
                <ItemImage src={item.imageUrl} alt={item.name} size={30} glow={false} rarity={item.rarity} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-medium text-white">{item.name}</div>
                  <div className="text-[9px] text-muted">
                    {item.collection} · {formatNumber(item.valueCoins)} G
                  </div>
                </div>
                <div className="w-20">
                  <NumberInput
                    min={1}
                    value={current?.weight ?? ''}
                    disabled={!checked}
                    placeholder="вес"
                    onChange={(event) =>
                      setSelection((prev) => prev.map((entry) => (entry.itemId === item.id ? { ...entry, weight: Math.max(1, Number(event.target.value) || 1) } : entry)))
                    }
                    className="h-8 text-[11px]"
                  />
                </div>
              </div>
            );
          })}
        </div>
        {selection.length > 0 && (
          <div className="mt-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-2.5 text-[10px] text-muted">
            Сумма весов:{' '}
            <span className="font-semibold text-white/80">{selection.reduce((sum, entry) => sum + entry.weight, 0)}</span>. Шанс каждого
            предмета = вес / сумма весов. Сервер пересчитывает и публикует вероятности автоматически.
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Удалить кейс?"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Отмена
            </Button>
            <Button variant="danger" onClick={() => void deleteCase()}>
              Удалить
            </Button>
          </div>
        }
      >
        <p className="text-[11.5px] text-muted">
          «{deleting?.name}» будет удалён вместе со списком содержимого. Уже выданные игрокам предметы останутся в инвентаре.
        </p>
      </Modal>

      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title="Предпросмотр рулетки" subtitle="Демонстрационная последовательность по текущим весам" size="lg">
        <div className="grid grid-cols-5 gap-1.5">
          {(preview ?? []).map((item, index) => (
            <div key={`${item.id}-${index}`} className="flex flex-col items-center rounded-xl border border-white/[0.06] bg-white/[0.02] p-1.5">
              <ItemImage src={item.imageUrl} alt={item.name} size={38} glow={false} rarity={item.rarity} />
              <span className="mt-1 w-full truncate text-center text-[8px] text-white/60">{item.name}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 flex items-center gap-1 text-[10px] text-white/35">
          <Package className="h-3 w-3" /> Предпросмотр не выдаёт предметы и не списывает баланс.
        </p>
      </Modal>
    </div>
  );
}
