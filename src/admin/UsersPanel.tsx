import { useState } from 'react';
import { Ban, Check, Coins, Search, ShieldCheck, Sparkles, UserCog } from 'lucide-react';
import { api } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { useDebounced } from '../hooks/useDebounced';
import { useApp } from '../state/AppContext';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { Spinner, ErrorState } from '../components/Common';
import { ItemImage } from '../components/ItemImage';
import { AdminBadge, AdminCard, Field, NumberInput, Select, TextInput } from './ui';
import { formatDate, formatNumber } from '../lib/format';
import type { AdminUserDetail, AdminUserRow } from '../types';

export function UsersPanel() {
  const { toast, me } = useApp();
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 300);
  const users = useAsync(() => api.admin.users(debounced || undefined), [debounced]);
  const [selected, setSelected] = useState<AdminUserRow | null>(null);
  const detail = useAsync(() => (selected ? api.admin.userDetail(selected.id) : Promise.resolve(null)), [selected?.id]);
  const [currency, setCurrency] = useState<'coins' | 'gram'>('coins');
  const [delta, setDelta] = useState(1000);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const adjust = async () => {
    if (!selected) return;
    if (reason.trim().length < 3) {
      toast({ title: 'Укажите причину', description: 'Минимум 3 символа — операция попадёт в журнал.', variant: 'warning' });
      return;
    }
    setSaving(true);
    try {
      await api.admin.adjustBalance(selected.id, { currency, delta, reason: reason.trim() });
      toast({ title: 'Баланс скорректирован', description: `${delta > 0 ? '+' : ''}${formatNumber(delta)} ${currency === 'coins' ? 'G' : 'premium Gram'}`, variant: 'success' });
      setReason('');
      await detail.reload();
      await users.reload();
    } catch (error) {
      toast({ title: 'Не удалось изменить баланс', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const toggleBan = async (banned: boolean) => {
    if (!selected) return;
    try {
      await api.admin.setBan(selected.id, banned);
      toast({ title: banned ? 'Пользователь заблокирован' : 'Блокировка снята', variant: 'success' });
      await users.reload();
      await detail.reload();
    } catch (error) {
      toast({ title: 'Ошибка', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    }
  };

  const setRole = async (role: 'user' | 'admin') => {
    if (!selected) return;
    try {
      await api.admin.setRole(selected.id, role);
      toast({ title: 'Роль обновлена', variant: 'success' });
      await users.reload();
      await detail.reload();
    } catch (error) {
      toast({ title: 'Не удалось изменить роль', description: error instanceof Error ? error.message : 'Ошибка', variant: 'error' });
    }
  };

  const userDetail = detail.data as AdminUserDetail | null;

  return (
    <div className="space-y-3">
      <AdminCard title="Пользователи" description="Баланс, инвентарь и история операций">
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-white/10 bg-ink-900/70 px-3">
          <Search className="h-4 w-4 flex-none text-muted" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Имя, username или Telegram ID"
            className="h-9 w-full bg-transparent text-[12px] text-white outline-none placeholder:text-white/25"
          />
        </div>

        {users.loading ? (
          <Spinner />
        ) : users.error ? (
          <ErrorState message={users.error} onRetry={() => void users.reload()} />
        ) : (
          <div className="space-y-1.5">
            {users.data?.users.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={() => { setSelected(user); setDelta(1000); setReason(''); }}
                className="flex w-full items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04]"
              >
                <div className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white/[0.06] text-[11px] font-semibold text-white/80">
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[11.5px] font-medium text-white">{user.name}</span>
                    {user.role !== 'user' && <AdminBadge tone={user.role === 'owner' ? 'danger' : 'accent'}>{user.role}</AdminBadge>}
                    {user.isBanned && <AdminBadge tone="danger">ban</AdminBadge>}
                  </div>
                  <div className="truncate text-[9.5px] text-muted">
                    {user.username ? `@${user.username} · ` : ''}id {user.telegramId} · {user.itemCount} предметов
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10.5px] font-semibold text-white">{formatNumber(user.coins)} G</div>
                  <div className="text-[9px] text-rarity-legendary">{formatNumber(user.gram)} premium</div>
                </div>
              </button>
            ))}
            {users.data?.users.length === 0 && <div className="py-4 text-center text-[11px] text-muted">Пользователи не найдены</div>}
          </div>
        )}
      </AdminCard>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.name}` : 'Пользователь'}
        subtitle={selected?.username ? `@${selected.username}` : `Telegram ID ${selected?.telegramId ?? ''}`}
        size="lg"
      >
        {detail.loading || !userDetail ? (
          <Spinner label="Загружаем профиль" />
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-accent/20 bg-accent/[0.07] p-2.5">
                <div className="flex items-center gap-1 text-[9.5px] uppercase text-accent-400">
                  <Coins className="h-3 w-3" /> Gram-монеты
                </div>
                <div className="text-lg font-bold text-white">{formatNumber(userDetail.user.coins)}</div>
              </div>
              <div className="rounded-xl border border-rarity-legendary/20 bg-rarity-legendary/[0.07] p-2.5">
                <div className="flex items-center gap-1 text-[9.5px] uppercase text-rarity-legendary">
                  <Sparkles className="h-3 w-3" /> Premium Gram
                </div>
                <div className="text-lg font-bold text-white">{formatNumber(userDetail.user.gram)}</div>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
              <div className="mb-1.5 text-[10.5px] font-semibold text-white">Корректировка баланса</div>
              <div className="grid grid-cols-[0.8fr_0.8fr] gap-2">
                <Field label="Валюта">
                  <Select value={currency} onChange={(event) => setCurrency(event.target.value as 'coins' | 'gram')}>
                    <option value="coins">Gram-монеты</option>
                    <option value="gram">Premium Gram</option>
                  </Select>
                </Field>
                <Field label="Сумма (±)">
                  <NumberInput value={delta} onChange={(event) => setDelta(Number(event.target.value))} />
                </Field>
              </div>
              <div className="mt-2">
                <Field label="Причина (обязательно)">
                  <TextInput value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Компенсация за сбой раунда" />
                </Field>
              </div>
              <Button size="sm" className="mt-2" loading={saving} onClick={() => void adjust()}>
                Применить
              </Button>
              <p className="mt-1.5 text-[9px] text-white/30">Отрицательная корректировка не может сделать баланс ниже нуля.</p>
            </div>

            {(userDetail.user.role !== 'owner' || me?.user.role === 'owner') && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" icon={<UserCog className="h-3.5 w-3.5" />} onClick={() => void setRole(userDetail.user.role === 'admin' ? 'user' : 'admin')}>
                  {userDetail.user.role === 'admin' ? 'Снять админа' : 'Назначить админом'}
                </Button>
                <Button
                  size="sm"
                  variant={userDetail.user.isBanned ? 'secondary' : 'danger'}
                  icon={userDetail.user.isBanned ? <Check className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                  onClick={() => void toggleBan(!userDetail.user.isBanned)}
                >
                  {userDetail.user.isBanned ? 'Разблокировать' : 'Заблокировать'}
                </Button>
                <span className="chip text-[9.5px]">
                  <ShieldCheck className="h-3 w-3" /> {userDetail.user.role}
                </span>
              </div>
            )}

            <div>
              <div className="mb-1 text-[10.5px] font-semibold text-white">Инвентарь · {userDetail.stats.total}</div>
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                {userDetail.inventory.slice(0, 12).map((entry) => (
                  <div key={entry.id} className="flex w-16 flex-none flex-col items-center rounded-lg border border-white/[0.06] bg-white/[0.02] p-1">
                    <ItemImage src={entry.item.imageUrl} alt={entry.item.name} size={32} glow={false} rarity={entry.item.rarity} />
                    <span className="mt-0.5 w-full truncate text-center text-[8px] text-white/60">{entry.item.name}</span>
                  </div>
                ))}
                {userDetail.inventory.length === 0 && <span className="text-[10px] text-muted">Инвентарь пуст</span>}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[10.5px] font-semibold text-white">Последние операции</div>
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {userDetail.ledger.slice(0, 20).map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between rounded-lg bg-white/[0.02] px-2 py-1 text-[9.5px]">
                    <span className="truncate text-muted">{entry.type}</span>
                    <span className={entry.delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                      {entry.delta >= 0 ? '+' : ''}
                      {formatNumber(entry.delta)} {entry.currency === 'coins' ? 'G' : '⭐'}
                    </span>
                  </div>
                ))}
                {userDetail.ledger.length === 0 && <span className="text-[10px] text-muted">Нет операций</span>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[9.5px] text-muted">
              <div className="rounded-lg bg-white/[0.02] p-2">Создан: {formatDate(userDetail.user.createdAt)}</div>
              <div className="rounded-lg bg-white/[0.02] p-2">Платежей: {userDetail.payments.length}</div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
