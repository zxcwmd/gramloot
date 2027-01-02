import { NavLink, useParams } from 'react-router-dom';
import { BarChart3, FileClock, Gamepad2, Package, ShieldCheck, Upload, Users, Wand2 } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { OverviewPanel } from '../admin/OverviewPanel';
import { ItemsPanel } from '../admin/ItemsPanel';
import { CasesPanel } from '../admin/CasesPanel';
import { GamesPanel } from '../admin/GamesPanel';
import { UsersPanel } from '../admin/UsersPanel';
import { ImportPanel } from '../admin/ImportPanel';
import { AuditPanel } from '../admin/AuditPanel';

const TABS = [
  { key: 'overview', label: 'Обзор', icon: BarChart3 },
  { key: 'items', label: 'Предметы', icon: Package },
  { key: 'cases', label: 'Кейсы', icon: Wand2 },
  { key: 'games', label: 'Игры', icon: Gamepad2 },
  { key: 'users', label: 'Пользователи', icon: Users },
  { key: 'import', label: 'Импорт', icon: Upload },
  { key: 'audit', label: 'Журнал', icon: FileClock },
] as const;

export function AdminPage() {
  const { tab = 'overview' } = useParams<{ tab: string }>();
  const { me } = useApp();

  return (
    <div className="space-y-4">
      <header className="rounded-3xl border border-rose-400/15 bg-[radial-gradient(120%_100%_at_100%_0%,rgba(244,63,94,0.14),transparent_60%)] bg-ink-800 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] text-rose-300/80">
              <ShieldCheck className="h-3.5 w-3.5" /> только для администраторов
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Админ-панель</h1>
            <p className="mt-0.5 text-xs text-muted">Управление каталогом, играми, пользователями и платежами</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1 text-right">
            <div className="text-[9px] uppercase tracking-wide text-muted">роль</div>
            <div className="text-[11px] font-semibold text-white">{me?.user.role ?? 'user'}</div>
          </div>
        </div>

        <nav className="no-scrollbar -mx-1 mt-4 flex gap-1 overflow-x-auto px-1">
          {TABS.map((entry) => {
            const Icon = entry.icon;
            return (
              <NavLink
                key={entry.key}
                to={`/admin/${entry.key}`}
                className={({ isActive }) =>
                  `flex flex-none items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                    isActive
                      ? 'border-rose-400/30 bg-rose-500/10 text-white'
                      : 'border-white/[0.06] bg-white/[0.02] text-muted hover:text-white'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {entry.label}
              </NavLink>
            );
          })}
        </nav>
      </header>

      {tab === 'items' && <ItemsPanel />}
      {tab === 'cases' && <CasesPanel />}
      {tab === 'games' && <GamesPanel />}
      {tab === 'users' && <UsersPanel />}
      {tab === 'import' && <ImportPanel />}
      {tab === 'audit' && <AuditPanel />}
      {(tab === 'overview' || !TABS.some((entry) => entry.key === tab)) && <OverviewPanel />}
    </div>
  );
}
