import { Link } from 'react-router-dom';
import { Activity, Bot, CreditCard, Database, Rocket, ShieldAlert, Upload } from 'lucide-react';
import { api } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { ErrorState, Spinner } from '../components/Common';
import { AdminBadge, AdminCard, StatCard } from './ui';
import { formatDate, formatNumber } from '../lib/format';

export function OverviewPanel() {
  const overview = useAsync(() => api.admin.overview(), []);
  const integrations = useAsync(() => api.admin.integrations(), []);

  if (overview.loading) return <Spinner label="Загружаем статистику" />;
  if (overview.error || !overview.data) return <ErrorState message={overview.error ?? 'Нет данных'} onRetry={() => void overview.reload()} />;

  const data = overview.data.overview;
  const integrationsData = (integrations.data ?? {}) as Record<string, unknown>;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <StatCard label="Пользователи" value={formatNumber(data.users)} />
        <StatCard label="Предметы" value={formatNumber(data.items)} hint={`${data.cases} кейсов`} />
        <StatCard label="Монет в обороте" value={formatNumber(data.coinsInCirculation)} hint="Gram-монеты" />
        <StatCard label="Premium Gram" value={formatNumber(data.gramInCirculation)} hint={`продано ${formatNumber(data.gramSold)}`} />
        <StatCard label="Stars выручка" value={`${formatNumber(data.starsRevenue)} ★`} hint="оплаченные счета" />
        <StatCard label="Раунды за 24ч" value={formatNumber(data.rounds24h)} hint={`${data.drops24h} дропов`} />
      </div>

      <AdminCard title="Интеграции и режимы" description="Проверка серверной конфигурации">
        <div className="space-y-2">
          <Row icon={<Bot className="h-3.5 w-3.5" />} label="Telegram Bot" value={String(integrationsData.botConfigured ?? false)} ok={Boolean(integrationsData.botConfigured)} />
          <Row icon={<CreditCard className="h-3.5 w-3.5" />} label="Платежи" value={String(integrationsData.paymentsMode ?? data.pendingPayments)} />
          <Row
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
            label="Webhook secret"
            value={integrationsData.webhookSecretConfigured ? 'настроен' : 'не задан'}
            ok={Boolean(integrationsData.webhookSecretConfigured)}
          />
          <Row
            icon={<Upload className="h-3.5 w-3.5" />}
            label="Fragment feed"
            value={overview.data.fragmentFeedConfigured ? 'настроен' : 'ручной импорт'}
            ok={overview.data.fragmentFeedConfigured}
          />
          <Row icon={<Activity className="h-3.5 w-3.5" />} label="Rocket" value={`${overview.data.rocket.status}${overview.data.rocket.lastCrashPoint ? ` · последний ×${overview.data.rocket.lastCrashPoint}` : ''}`} />
          <Row icon={<Database className="h-3.5 w-3.5" />} label="Dev auth" value={String(integrationsData.devAuth ?? '—')} />
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-white/35">
          Fragment не публикует официальный API: GramLOOT не парсит его страницы и не обходит защиту. Для автоматического импорта
          укажите разрешённый JSON-фид в FRAGMENT_FEED_URL или используйте ручной импорт.
        </p>
      </AdminCard>

      <AdminCard
        title="Последние действия"
        description="Все административные операции пишутся в журнал"
        action={
          <Link to="/admin/audit" className="text-[10.5px] font-medium text-accent-400">
            весь журнал
          </Link>
        }
      >
        {overview.data.audit.length === 0 ? (
          <div className="text-[11px] text-muted">Пока нет записей.</div>
        ) : (
          <div className="space-y-1.5">
            {overview.data.audit.map((entry) => (
              <div key={entry.id} className="flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-2.5 py-2">
                <AdminBadge tone="accent">{entry.action}</AdminBadge>
                <div className="min-w-0 flex-1 truncate text-[10.5px] text-muted">
                  {entry.actor} · {entry.target ?? '—'}
                </div>
                <span className="text-[9px] text-white/30">{formatDate(entry.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </AdminCard>

      <div className="grid grid-cols-2 gap-2">
        <Link to="/admin/import" className="flex items-center gap-2 rounded-2xl border border-accent/20 bg-accent/[0.06] p-3 text-[11px] font-medium text-white">
          <Upload className="h-4 w-4 text-accent-400" /> Импорт предметов
        </Link>
        <Link to="/admin/games" className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-[11px] font-medium text-white">
          <Rocket className="h-4 w-4 text-amber-300" /> Настройки игр
        </Link>
      </div>
    </div>
  );
}

function Row({ icon, label, value, ok }: { icon: React.ReactNode; label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-2.5 py-2">
      <span className="text-white/50">{icon}</span>
      <span className="flex-1 text-[10.5px] text-muted">{label}</span>
      <span className={`text-[10.5px] font-medium ${ok === undefined ? 'text-white/70' : ok ? 'text-emerald-300' : 'text-amber-300'}`}>{value}</span>
    </div>
  );
}
