import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, ApiError } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { useApp } from '../state/AppContext';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { ItemImage } from '../components/ItemImage';
import { RarityBadge } from '../components/RarityBadge';
import { ErrorState, Spinner } from '../components/Common';
import { AdminBadge, AdminCard, Field, NumberInput, Select, TextArea, TextInput } from './ui';
import { RARITY_ORDER } from '../lib/rarity';
import { formatNumber } from '../lib/format';
import type { Item, Rarity } from '../types';

interface FormState {
  name: string;
  collection: string;
  rarity: Rarity;
  valueCoins: number;
  imageUrl: string;
  description: string;
  status: 'active' | 'hidden';
  source: string;
}

const EMPTY_FORM: FormState = {
  name: '',
  collection: '',
  rarity: 'rare',
  valueCoins: 10000,
  imageUrl: '',
  description: '',
  status: 'active',
  source: 'GramLOOT original',
};

export function ItemsPanel() {
  const { toast } = useApp();
  const items = useAsync(() => api.admin.items(), []);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editing, setEditing] = useState<Item | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<Item | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const list = useMemo(() => {
    const all = items.data?.items ?? [];
    if (!search.trim()) return all;
    const query = search.toLowerCase();
    return all.filter((item) => item.name.toLowerCase().includes(query) || item.collection.toLowerCase().includes(query));
  }, [items.data, search]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({
        name: editing.name,
        collection: editing.collection,
        rarity: editing.rarity,
        valueCoins: editing.valueCoins,
        imageUrl: editing.imageUrl,
        description: editing.description ?? '',
        status: editing.status,
        source: editing.source,
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [editing, open]);

  const handleUpload = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      toast({ title: 'Файл слишком большой', description: 'Максимум 2 МБ для изображения предмета.', variant: 'error' });
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
        reader.readAsDataURL(file);
      });
      const result = await api.admin.upload(dataUrl);
      setForm((current) => ({ ...current, imageUrl: result.url }));
      toast({ title: 'Изображение загружено', description: 'Формат проверен на сервере.', variant: 'success' });
    } catch (error) {
      toast({
        title: 'Загрузка не удалась',
        description: error instanceof ApiError ? error.message : 'Разрешены PNG, WebP и JPEG до 2 МБ',
        variant: 'error',
      });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const save = async () => {
    if (!form.name.trim() || !form.collection.trim()) {
      toast({ title: 'Заполните название и коллекцию', variant: 'warning' });
      return;
    }
    if (!form.imageUrl.trim()) {
      toast({ title: 'Загрузите изображение или укажите путь', variant: 'warning' });
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.admin.updateItem(editing.id, { ...form, description: form.description || null });
        toast({ title: 'Предмет обновлён', variant: 'success' });
      } else {
        await api.admin.createItem({ ...form, description: form.description || null });
        toast({ title: 'Предмет создан', variant: 'success' });
      }
      setOpen(false);
      setEditing(null);
      await items.reload();
    } catch (error) {
      toast({ title: 'Не удалось сохранить', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      const result = await api.admin.deleteItem(deleting.id);
      toast({
        title: result.hidden ? 'Предмет скрыт' : 'Предмет удалён',
        description: result.hidden ? 'Он используется в инвентаре или кейсах — удаление заменило скрытием.' : undefined,
        variant: 'success',
      });
      setDeleting(null);
      await items.reload();
    } catch (error) {
      toast({ title: 'Ошибка удаления', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    }
  };

  return (
    <div className="space-y-3">
      <AdminCard
        title="Каталог предметов"
        description="Создание, редактирование, редкость и стоимость"
        action={
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => { setEditing(null); setOpen(true); }}>
            Добавить
          </Button>
        }
      >
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-white/10 bg-ink-900/70 px-3">
          <Search className="h-4 w-4 flex-none text-muted" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Поиск предмета"
            className="h-9 w-full bg-transparent text-[12px] text-white outline-none placeholder:text-white/25"
          />
        </div>

        {items.loading ? (
          <Spinner />
        ) : items.error ? (
          <ErrorState message={items.error} onRetry={() => void items.reload()} />
        ) : (
          <div className="space-y-1.5">
            {list.map((item) => (
              <div key={item.id} className="flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] p-2">
                <ItemImage src={item.imageUrl} alt={item.name} size={36} glow={false} rarity={item.rarity} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[11.5px] font-medium text-white">{item.name}</span>
                    {item.status === 'hidden' && <AdminBadge tone="warning">скрыт</AdminBadge>}
                  </div>
                  <div className="truncate text-[9.5px] text-muted">{item.collection}</div>
                </div>
                <RarityBadge rarity={item.rarity} showIcon={false} />
                <span className="w-16 text-right text-[10.5px] font-semibold text-white/80">{formatNumber(item.valueCoins)}</span>
                <button
                  type="button"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.05] text-white/70"
                  onClick={() => { setEditing(item); setOpen(true); }}
                  aria-label="Редактировать"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/10 text-rose-300"
                  onClick={() => setDeleting(item)}
                  aria-label="Удалить"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
            {list.length === 0 && <div className="py-4 text-center text-[11px] text-muted">Ничего не найдено</div>}
          </div>
        )}
      </AdminCard>

      <Modal
        open={open}
        onClose={() => { setOpen(false); setEditing(null); }}
        title={editing ? 'Редактировать предмет' : 'Новый предмет'}
        subtitle="Название сохраняется без серийного номера"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setOpen(false); setEditing(null); }}>
              Отмена
            </Button>
            <Button loading={saving} onClick={() => void save()}>
              Сохранить
            </Button>
          </div>
        }
      >
        <div className="space-y-2.5">
          <Field label="Название">
            <TextInput value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Plush Pepe" />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Коллекция">
              <TextInput value={form.collection} onChange={(event) => setForm({ ...form, collection: event.target.value })} placeholder="Telegram Icons" />
            </Field>
            <Field label="Редкость">
              <Select value={form.rarity} onChange={(event) => setForm({ ...form, rarity: event.target.value as Rarity })}>
                {RARITY_ORDER.map((rarity) => (
                  <option key={rarity} value={rarity}>
                    {rarity}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Стоимость (G)">
              <NumberInput value={form.valueCoins} onChange={(event) => setForm({ ...form, valueCoins: Number(event.target.value) })} />
            </Field>
            <Field label="Статус">
              <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as 'active' | 'hidden' })}>
                <option value="active">active</option>
                <option value="hidden">hidden</option>
              </Select>
            </Field>
          </div>
          <Field label="Изображение (PNG/WebP/JPEG, до 2 МБ)" hint="Сервер проверяет сигнатуру файла и сохраняет его локально">
            <div className="flex items-center gap-2">
              <TextInput value={form.imageUrl} onChange={(event) => setForm({ ...form, imageUrl: event.target.value })} placeholder="/art/items/toy-bear.svg" />
              <Button size="sm" variant="secondary" loading={uploading} icon={<ImagePlus className="h-3.5 w-3.5" />} onClick={() => fileRef.current?.click()}>
                Файл
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/webp,image/jpeg"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleUpload(file);
                }}
              />
            </div>
          </Field>
          {form.imageUrl && (
            <div className="flex items-center gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-2">
              <ItemImage src={form.imageUrl} alt="" size={48} glow={false} />
              <span className="truncate text-[10px] text-muted">{form.imageUrl}</span>
            </div>
          )}
          <Field label="Описание">
            <TextArea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
          <Field label="Источник">
            <TextInput value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value })} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Удалить предмет?"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Отмена
            </Button>
            <Button variant="danger" onClick={() => void remove()}>
              Удалить
            </Button>
          </div>
        }
      >
        <p className="text-[11.5px] leading-relaxed text-muted">
          «{deleting?.name}» будет удалён из каталога. Если предмет уже выдан игрокам или входит в кейс, он будет скрыт, а не удалён,
          чтобы не потерять данные инвентаря.
        </p>
      </Modal>
    </div>
  );
}
