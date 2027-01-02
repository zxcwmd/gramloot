import { useMemo, useRef, useState } from 'react';
import { Check, CloudDownload, ImagePlus, Plus, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { api } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { useApp } from '../state/AppContext';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { ItemImage } from '../components/ItemImage';
import { RarityBadge } from '../components/RarityBadge';
import { Spinner } from '../components/Common';
import { AdminBadge, AdminCard, NumberInput, Select, TextInput } from './ui';
import { formatDate, formatNumber } from '../lib/format';
import { RARITY_ORDER } from '../lib/rarity';
import type { ImportBatch, ImportRow, Rarity } from '../types';

interface DraftRow {
  key: string;
  name: string;
  collection: string;
  rarity: Rarity;
  valueCoins: number;
  imageDataUrl: string;
  externalId: string;
}

function emptyRow(): DraftRow {
  return {
    key: `draft-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    name: '',
    collection: 'Telegram Icons',
    rarity: 'rare',
    valueCoins: 15000,
    imageDataUrl: '',
    externalId: '',
  };
}

export function ImportPanel() {
  const { toast } = useApp();
  const batches = useAsync(() => api.admin.importBatches(), []);
  const [rows, setRows] = useState<DraftRow[]>([emptyRow()]);
  const [loading, setLoading] = useState(false);
  const [feedMessage, setFeedMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ batchId: string; rows: ImportRow[] } | null>(null);
  const [batchDetail, setBatchDetail] = useState<ImportBatch | null>(null);
  const [busyBatch, setBusyBatch] = useState(false);

  const uploadRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const validCount = useMemo(() => rows.filter((row) => row.name.trim() && row.imageDataUrl).length, [rows]);

  const updateRow = (key: string, patch: Partial<DraftRow>) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const pickImage = async (key: string, file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      toast({ title: 'Файл больше 2 МБ', description: 'Уменьшите изображение перед загрузкой.', variant: 'error' });
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('read error'));
      reader.readAsDataURL(file);
    }).catch(() => '');
    if (!dataUrl) {
      toast({ title: 'Не удалось прочитать файл', variant: 'error' });
      return;
    }
    updateRow(key, { imageDataUrl: dataUrl });
  };

  const sendPreview = async () => {
    const prepared = rows
      .filter((row) => row.name.trim() || row.imageDataUrl)
      .map((row) => ({
        name: row.name,
        collection: row.collection,
        rarity: row.rarity,
        valueCoins: row.valueCoins,
        imageBase64: row.imageDataUrl || undefined,
        externalId: row.externalId || undefined,
      }));
    if (prepared.length === 0) {
      toast({ title: 'Добавьте хотя бы один предмет', variant: 'warning' });
      return;
    }
    setLoading(true);
    try {
      const result = await api.admin.importPreview(prepared, 'Ручной импорт из админ-панели');
      setPreview(result);
      setRows([emptyRow()]);
      await batches.reload();
    } catch (error) {
      toast({ title: 'Предпросмотр не создан', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const requestFeed = async () => {
    setLoading(true);
    setFeedMessage(null);
    try {
      const result = await api.admin.importFeed();
      setFeedMessage(result.message);
      if (result.preview) setPreview(result.preview);
      await batches.reload();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Источник недоступен';
      setFeedMessage(message);
      toast({ title: 'Источник недоступен', description: message, variant: 'warning' });
    } finally {
      setLoading(false);
    }
  };

  const openBatch = async (id: string) => {
    setLoading(true);
    try {
      const result = await api.admin.importBatch(id);
      setBatchDetail(result.batch);
    } catch (error) {
      toast({ title: 'Не удалось открыть партию', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const confirmBatch = async (id: string) => {
    setBusyBatch(true);
    try {
      const result = await api.admin.confirmImport(id);
      toast({ title: 'Импорт подтверждён', description: `Добавлено предметов: ${result.imported}`, variant: 'success' });
      setPreview(null);
      setBatchDetail(null);
      await batches.reload();
    } catch (error) {
      toast({ title: 'Ошибка подтверждения', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    } finally {
      setBusyBatch(false);
    }
  };

  const cancelBatch = async (id: string) => {
    setBusyBatch(true);
    try {
      await api.admin.cancelImport(id);
      toast({ title: 'Импорт отменён', variant: 'info' });
      setPreview(null);
      setBatchDetail(null);
      await batches.reload();
    } catch (error) {
      toast({ title: 'Ошибка', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    } finally {
      setBusyBatch(false);
    }
  };

  const feedConfigured = batches.data?.feedConfigured ?? false;

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-accent/20 bg-accent/[0.05] p-3 text-[10.5px] leading-relaxed text-muted">
        <div className="flex items-center gap-1.5 font-semibold text-white/85">
          <ShieldCheck className="h-3.5 w-3.5 text-accent-400" /> Безопасный импорт
        </div>
        Fragment не публикует официальный API, поэтому GramLOOT не парсит страницы и не обходит ограничения доступа. Автоматический
        импорт возможен только из разрешённого JSON-фида (FRAGMENT_FEED_URL). В остальных случаях используйте ручной импорт:
        сервер проверит PNG/WebP/JPEG по сигнатуре, ограничит размер, удалит дубликаты и создаст предпросмотр до публикации.
      </div>

      <AdminCard
        title="Источник Fragment"
        description={feedConfigured ? 'Фид настроен на сервере' : 'Фид не настроен — доступен ручной импорт'}
        action={
          <Button size="sm" variant="secondary" loading={loading} icon={<CloudDownload className="h-3.5 w-3.5" />} onClick={() => void requestFeed()}>
            Запросить фид
          </Button>
        }
      >
        <p className="text-[10.5px] leading-relaxed text-muted">
          {feedMessage ?? 'Запрос создаёт предпросмотр и не публикует предметы автоматически. Ошибка источника не останавливает приложение.'}
        </p>
      </AdminCard>

      <AdminCard title="Ручной импорт" description="Загрузите изображение и заполните метаданные">
        <div className="space-y-2">
          {rows.map((row) => (
            <div key={row.key} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
              <div className="flex items-start gap-2">
                <div className="flex h-16 w-16 flex-none items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-ink-950/60">
                  {row.imageDataUrl ? (
                    <img src={row.imageDataUrl} alt="" className="h-full w-full object-contain" />
                  ) : (
                    <ImagePlus className="h-5 w-5 text-white/25" />
                  )}
                </div>
                <div className="grid flex-1 grid-cols-2 gap-1.5">
                  <TextInput value={row.name} onChange={(event) => updateRow(row.key, { name: event.target.value })} placeholder="Название без #номера" />
                  <TextInput value={row.collection} onChange={(event) => updateRow(row.key, { collection: event.target.value })} placeholder="Коллекция" />
                  <Select value={row.rarity} onChange={(event) => updateRow(row.key, { rarity: event.target.value as Rarity })}>
                    {RARITY_ORDER.map((rarity) => (
                      <option key={rarity} value={rarity}>
                        {rarity}
                      </option>
                    ))}
                  </Select>
                  <NumberInput value={row.valueCoins} onChange={(event) => updateRow(row.key, { valueCoins: Number(event.target.value) })} placeholder="Стоимость" />
                  <TextInput value={row.externalId} onChange={(event) => updateRow(row.key, { externalId: event.target.value })} placeholder="externalId (необязательно)" className="col-span-2" />
                </div>
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => uploadRefs.current[row.key]?.click()}
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-white/70"
                    aria-label="Загрузить изображение"
                  >
                    <Upload className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRows((current) => (current.length === 1 ? [emptyRow()] : current.filter((entry) => entry.key !== row.key)))}
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/10 text-rose-300"
                    aria-label="Удалить строку"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <input
                ref={(element) => { uploadRefs.current[row.key] = element; }}
                type="file"
                accept="image/png,image/webp,image/jpeg"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void pickImage(row.key, file);
                }}
              />
              <div className="mt-1 truncate text-[9px] text-white/30">
                {row.imageDataUrl ? 'Изображение готово к проверке' : 'Требуется PNG/WebP/JPEG до 2 МБ'}
              </div>
            </div>
          ))}

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setRows((current) => [...current, emptyRow()])}>
              Добавить строку
            </Button>
            <Button size="sm" loading={loading} disabled={validCount === 0} onClick={() => void sendPreview()}>
              Предпросмотр ({validCount})
            </Button>
          </div>
        </div>
      </AdminCard>

      <AdminCard
        title="Партии импорта"
        description="Предпросмотр → проверка → подтверждение или отмена"
        action={<Button size="sm" variant="ghost" onClick={() => void batches.reload()}>Обновить</Button>}
      >
        {batches.loading ? (
          <Spinner />
        ) : (
          <div className="space-y-1.5">
            {batches.data?.batches.map((batch) => (
              <button
                key={batch.id}
                type="button"
                onClick={() => void openBatch(batch.id)}
                className="flex w-full items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-2.5 py-2 text-left"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[11px] font-medium text-white">{batch.source}</span>
                    <AdminBadge tone={batch.status === 'confirmed' ? 'success' : batch.status === 'cancelled' ? 'neutral' : 'warning'}>{batch.status}</AdminBadge>
                  </div>
                  <div className="text-[9.5px] text-muted">
                    {formatDate(batch.createdAt)} · {batch.actor} · {batch.total} строк · валидных {batch.pending}
                  </div>
                </div>
                <span className="text-[10px] text-white/30">{batch.id.slice(-6)}</span>
              </button>
            ))}
            {batches.data?.batches.length === 0 && <div className="py-3 text-center text-[11px] text-muted">Партий пока нет</div>}
          </div>
        )}
      </AdminCard>

      {/* Предпросмотр новой партии */}
      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="Предпросмотр импорта"
        subtitle="Проверьте изображения, редкость и статусы"
        size="lg"
        footer={
          preview ? (
            <div className="flex justify-end gap-2">
              <Button variant="secondary" loading={busyBatch} onClick={() => void cancelBatch(preview.batchId)}>
                Отменить
              </Button>
              <Button
                loading={busyBatch}
                disabled={!preview.rows.some((row) => row.status === 'valid')}
                onClick={() => void confirmBatch(preview.batchId)}
              >
                Подтвердить импорт
              </Button>
            </div>
          ) : null
        }
      >
        {preview && <ImportRows rows={preview.rows} />}
      </Modal>

      {/* Детали ранее созданной партии */}
      <Modal
        open={Boolean(batchDetail)}
        onClose={() => setBatchDetail(null)}
        title="Партия импорта"
        subtitle={batchDetail ? `${batchDetail.source} · ${formatDate(batchDetail.createdAt)}` : undefined}
        size="lg"
        footer={
          batchDetail?.status === 'preview' ? (
            <div className="flex justify-end gap-2">
              <Button variant="secondary" loading={busyBatch} onClick={() => void cancelBatch(batchDetail.id)}>
                Отменить импорт
              </Button>
              <Button
                loading={busyBatch}
                disabled={!batchDetail.rows.some((row) => row.status === 'valid')}
                onClick={() => void confirmBatch(batchDetail.id)}
              >
                Подтвердить
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-1.5 text-[10.5px] text-muted">
              <Check className="h-3.5 w-3.5 text-emerald-400" /> Партия {batchDetail?.status}
            </div>
          )
        }
      >
        {batchDetail && <ImportRows rows={batchDetail.rows} />}
      </Modal>
    </div>
  );
}

function ImportRows({ rows }: { rows: ImportRow[] }) {
  return (
    <div className="space-y-1.5">
      {rows.map((row) => (
        <div key={row.id} className="flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] p-2">
          <div className="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-lg bg-ink-950/60">
            {row.item?.imageUrl ? <ItemImage src={row.item.imageUrl} alt="" size={38} glow={false} rarity={row.item.rarity} /> : <X className="h-4 w-4 text-rose-400" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] font-medium text-white">{row.item?.name ?? String(row.raw?.name ?? 'Без названия')}</div>
            <div className="truncate text-[9.5px] text-muted">
              {row.item?.collection ?? '—'} · {row.item ? formatNumber(row.item.valueCoins) : '—'} G
            </div>
            {row.reason && <div className="mt-0.5 text-[9px] text-rose-300/80">{row.reason}</div>}
          </div>
          {row.item && <RarityBadge rarity={row.item.rarity} showIcon={false} />}
          <AdminBadge tone={row.status === 'valid' ? 'success' : row.status === 'duplicate' ? 'warning' : 'danger'}>
            {row.status === 'valid' ? 'ок' : row.status === 'duplicate' ? 'дубликат' : 'ошибка'}
          </AdminBadge>
        </div>
      ))}
      {rows.length === 0 && <div className="py-4 text-center text-[11px] text-muted">Нет строк</div>}
    </div>
  );
}
