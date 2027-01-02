import { useState } from 'react';
import { FileClock } from 'lucide-react';
import { api } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { ErrorState, Spinner } from '../components/Common';
import { AdminBadge, AdminCard } from './ui';
import { formatDate } from '../lib/format';

export function AuditPanel() {
  const audit = useAsync(() => api.admin.audit(200), []);
  const [expanded, setExpanded] = useState<string | null>(null);

  if (audit.loading) return <Spinner label="Загружаем журнал" />;
  if (audit.error) return <ErrorState message={audit.error} onRetry={() => void audit.reload()} />;

  return (
    <AdminCard
      title="Журнал административных действий"
      description="Корректировки, импорт, правки каталога, конфигурации и возвраты"
      action={<span className="chip text-[9.5px]">{audit.data?.entries.length ?? 0} записей</span>}
    >
      <div className="space-y-1.5">
        {audit.data?.entries.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => setExpanded(expanded === entry.id ? null : entry.id)}
            className="w-full rounded-xl border border-white/[0.05] bg-white/[0.02] px-2.5 py-2 text-left"
          >
            <div className="flex items-center gap-2">
              <AdminBadge tone={entry.action.startsWith('payment') ? 'warning' : entry.action.startsWith('import') ? 'accent' : 'neutral'}>
                {entry.action}
              </AdminBadge>
              <span className="min-w-0 flex-1 truncate text-[10px] text-muted">
                {entry.actor} · {entry.target ?? '—'}
              </span>
              <span className="flex-none text-[9px] text-white/30">{formatDate(entry.createdAt)}</span>
            </div>
            {expanded === entry.id && (
              <pre className="mt-1.5 max-h-40 overflow-auto rounded-lg bg-ink-950/70 p-2 text-[9px] leading-relaxed text-white/60">
                {JSON.stringify(entry.payload, null, 2)}
              </pre>
            )}
          </button>
        ))}
        {audit.data?.entries.length === 0 && (
          <div className="flex flex-col items-center py-6 text-center">
            <FileClock className="mb-2 h-5 w-5 text-muted" />
            <div className="text-[11px] text-muted">Журнал пуст. Выполните любое административное действие.</div>
          </div>
        )}
      </div>
    </AdminCard>
  );
}
