import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ShieldCheck, RefreshCw, AlertTriangle, CheckCircle2, Link2, Images,
  KeyRound, Upload, Trash2, Eye, X, Check,
} from 'lucide-react';
import { useGame } from '../store/GameContext';
import { CASES, ITEMS, RARITY_META } from '../lib/data';
import { fmt } from '../lib/format';
import { PageHeader } from '../components/UI';
import { API_BASE, invalidateNftCatalog, nftAssetUrl, type NftGiftRecord } from '../lib/nft';
import { RarityBadge } from '../components/ItemArt';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/telegram';

interface AdminStatus {
  driver: string;
  telegram: { configured: boolean; sessionPresent: boolean };
  catalog: {
    count: number;
    collections: string[];
    withImage: number;
    withAnimation: number;
    assetErrors: number;
    lastSyncAt: number | null;
    lastSyncResult: unknown;
  };
  sync: { running: boolean; startedAt: number | null; finishedAt: number | null; error: string | null; lastResult: unknown };
  errors: { id: string; at: number; scope: string; message: string; slug: string | null }[];
}

interface Health {
  ok: boolean;
  driver: string;
  telegram: { configured: boolean; sessionPresent: boolean };
  adminConfigured: boolean;
  catalog: { count: number; lastSyncAt: number | null };
}

interface FragmentDraft {
  id: string;
  status: 'pending' | 'confirmed' | 'rejected';
  sourceType: 'fragment' | 'telegram' | 'manual';
  sourceUrl: string;
  slug: string;
  collection: string;
  collectionName: string;
  edition: number;
  modelName: string | null;
  backdropName: string | null;
  pattern: string | null;
  rarity: string | null;
  rarityPermille: number | null;
  fileName: string;
  previewUrl: string;
  analysis: {
    format: string;
    mimeType: string;
    width: number | null;
    height: number | null;
    animated: boolean;
    hasAlpha: boolean | null;
    transparentRatio: number | null;
    cornerTransparentRatio: number | null;
    transparency: 'transparent' | 'background' | 'unknown';
    assetKind: 'model' | 'animation' | 'background-image';
    fileSize: number;
    sha256: string;
  };
  warning: string | null;
  createdAt: number;
  confirmedSlug: string | null;
}

interface AuditEntry {
  id: string;
  at: number;
  actor: string;
  action: string;
  target: string | null;
  details: string | null;
}

const FRAG_RARITIES = [
  { id: 'common', label: 'Обычный' },
  { id: 'rare', label: 'Редкий' },
  { id: 'epic', label: 'Эпический' },
  { id: 'legendary', label: 'Легендарный' },
  { id: 'mythic', label: 'Мифический' },
];

const TOKEN_KEY = 'gramloot-admin-token';

async function apiFetch(path: string, opts: RequestInit = {}, token = ''): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = { ...(opts.headers as Record<string, string> | undefined) };
  if (token) headers['x-admin-token'] = token;
  const res = await fetch(`${API_BASE}${path}`, { ...opts, headers });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

export default function Admin() {
  const { save, pushToast } = useGame();
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) || '');
  const [tokenInput, setTokenInput] = useState('');
  const [health, setHealth] = useState<Health | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<NftGiftRecord[]>([]);
  const [manualUrl, setManualUrl] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [caseCfg, setCaseCfg] = useState<Record<string, string[]>>({});
  const [fragUrl, setFragUrl] = useState('');
  const [fragDrafts, setFragDrafts] = useState<FragmentDraft[]>([]);
  const [fragRarity, setFragRarity] = useState<Record<string, string>>({});
  const [uploadCollection, setUploadCollection] = useState('');
  const [uploadEdition, setUploadEdition] = useState('');
  const [uploadRarity, setUploadRarity] = useState('common');
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [fragAutoResult, setFragAutoResult] = useState<{ added: number; previews: number; skipped: number; notFound: number; errors: number; autoConfirm: boolean; results: { collection: string; status: string; slug: string | null; message: string | null }[] } | null>(null);

  const loadHealth = useCallback(async () => {
    try {
      const { status: st, data } = await apiFetch('/api/health');
      if (st === 200 && data?.ok) {
        setHealth(data as Health);
        setBackendError(null);
        return true;
      }
      setBackendError('Сервер не ответил корректно');
      return false;
    } catch {
      setBackendError('Backend недоступен: запустите npm run server:dev');
      return false;
    }
  }, []);

  const loadStatus = useCallback(async (tok: string) => {
    if (!tok) return;
    try {
      const { status: st, data } = await apiFetch('/api/admin/status', {}, tok);
      if (st === 200 && data?.ok) {
        setStatus(data as AdminStatus);
        setStatusError(null);
      } else {
        setStatus(null);
        setStatusError(data?.message || `HTTP ${st}`);
      }
    } catch {
      setStatusError('Сервер недоступен');
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    try {
      const { status: st, data } = await apiFetch('/api/catalog?limit=500&sort=rarity');
      if (st === 200 && Array.isArray(data?.items)) setCatalog(data.items);
    } catch {
      /* публичный каталог опционален, покажем сохранённый ниже */
    }
    try {
      const { data } = await apiFetch('/api/cases/config');
      if (data?.cases) setCaseCfg((prev) => ({ ...data.cases, ...Object.fromEntries(Object.entries(prev).filter(([k]) => !(k in data.cases))) }));
    } catch {
      /* noop */
    }
  }, []);

  useEffect(() => {
    void loadHealth();
    void loadCatalog();
    if (token) void loadStatus(token);
  }, [loadHealth, loadCatalog, loadStatus, token]);

  // во время синхронизации поллим статус
  useEffect(() => {
    if (!status?.sync.running || !token) return;
    const id = window.setInterval(() => void loadStatus(token), 3000);
    return () => window.clearInterval(id);
  }, [status?.sync.running, token, loadStatus]);

  const loadFragmentImports = useCallback(async (tok: string) => {
    if (!tok) { setFragDrafts([]); return; }
    try {
      const { data } = await apiFetch('/api/admin/fragment/imports', {}, tok);
      if (Array.isArray(data?.imports)) setFragDrafts(data.imports);
    } catch { /* список предпросмотров необязателен для остальной админки */ }
  }, []);

  const loadAudit = useCallback(async (tok: string) => {
    if (!tok) { setAudit([]); return; }
    try {
      const { data } = await apiFetch('/api/admin/audit', {}, tok);
      if (Array.isArray(data?.audit)) setAudit(data.audit);
    } catch { /* noop */ }
  }, []);

  useEffect(() => {
    if (token) { void loadFragmentImports(token); void loadAudit(token); }
    else { setFragDrafts([]); setAudit([]); }
  }, [token, loadFragmentImports, loadAudit]);

  const knownCollections = useMemo(() => {
    const set = new Set<string>();
    ITEMS.filter((i) => i.nft).forEach((i) => set.add(i.nft!.collection));
    catalog.forEach((r) => set.add(r.collection));
    status?.catalog.collections.forEach((c) => set.add(c));
    return [...set].sort();
  }, [catalog, status]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter((r) => `${r.name} ${r.modelName || ''} ${r.collection} ${r.slug}`.toLowerCase().includes(q));
  }, [catalog, search]);

  const saveToken = () => {
    const v = tokenInput.trim();
    if (!v) return;
    sessionStorage.setItem(TOKEN_KEY, v);
    setToken(v);
    pushToast({ title: 'Токен админа сохранён', text: 'Он действует только в этой вкладке браузера', kind: 'info' });
    void loadStatus(v);
  };

  const doSync = async () => {
    setBusy('sync');
    try {
      const { status: st, data } = await apiFetch('/api/admin/sync', { method: 'POST' }, token);
      if (st === 202 || (st === 200 && data?.ok)) {
        pushToast({ title: 'Синхронизация запущена', text: 'Скачивание оригинальных моделей идёт в фоне — статус обновится автоматически', kind: 'info' });
        sfx.pop(save.settings.sound);
        void loadStatus(token);
      } else {
        pushToast({ title: 'Не удалось запустить sync', text: data?.message || `HTTP ${st}`, kind: 'lose' });
        haptic('error', save.settings.haptics);
      }
    } catch {
      pushToast({ title: 'Сервер недоступен', text: 'Запустите backend: npm run server:dev', kind: 'lose' });
    } finally {
      setBusy(null);
    }
  };

  const doManual = async () => {
    const url = manualUrl.trim();
    if (!url) return;
    setBusy('manual');
    try {
      const { status: st, data } = await apiFetch(
        '/api/admin/gifts/manual',
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) },
        token,
      );
      if (st === 200 && data?.ok) {
        pushToast({ title: 'Предмет добавлен', text: `${data.item.name} · ${data.item.slug}`, kind: 'win' });
        setManualUrl('');
        void loadCatalog();
        void loadStatus(token);
      } else {
        pushToast({ title: 'Не удалось добавить', text: data?.message || `HTTP ${st}`, kind: 'lose' });
      }
    } catch {
      pushToast({ title: 'Сервер недоступен', text: 'Запустите backend: npm run server:dev', kind: 'lose' });
    } finally {
      setBusy(null);
    }
  };

  const doRetry = async (rec: NftGiftRecord) => {
    setBusy(`retry-${rec.id}`);
    try {
      const { status: st, data } = await apiFetch(`/api/admin/gifts/${encodeURIComponent(rec.id)}/retry-assets`, { method: 'POST' }, token);
      if (st === 200 && data?.ok) {
        pushToast({ title: 'Ассеты перезагружены', text: data.item.slug, kind: 'win' });
        invalidateNftCatalog();
        void loadCatalog();
        void loadStatus(token);
      } else {
        pushToast({ title: 'Не удалось перезагрузить', text: data?.message || `HTTP ${st}`, kind: 'lose' });
      }
    } catch {
      pushToast({ title: 'Сервер недоступен', text: '', kind: 'lose' });
    } finally {
      setBusy(null);
    }
  };

  const toggleCaseCollection = (caseId: string, collection: string) => {
    setCaseCfg((prev) => {
      const cur = prev[caseId] ?? CASES.find((c) => c.id === caseId)?.nftCollections ?? [];
      const next = cur.includes(collection) ? cur.filter((c) => c !== collection) : [...cur, collection];
      return { ...prev, [caseId]: next };
    });
  };

  const saveCaseCfg = async () => {
    setBusy('cases');
    try {
      const { status: st, data } = await apiFetch(
        '/api/admin/cases/config',
        { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cases: caseCfg }) },
        token,
      );
      if (st === 200 && data?.ok) {
        pushToast({ title: 'Коллекции кейсов сохранены', text: 'Кейсы подхватят новую конфигурацию при следующем открытии', kind: 'win' });
      } else {
        pushToast({ title: 'Не удалось сохранить', text: data?.message || `HTTP ${st}`, kind: 'lose' });
      }
    } catch {
      pushToast({ title: 'Сервер недоступен', text: '', kind: 'lose' });
    } finally {
      setBusy(null);
    }
  };

  const doFragPreview = async () => {
    if (!fragUrl.trim()) return;
    setBusy('frag-preview');
    try {
      const { status: st, data } = await apiFetch('/api/admin/fragment/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: fragUrl.trim() }) }, token);
      if (st === 200 && data?.ok && data.draft) {
        setFragDrafts((prev) => [data.draft, ...prev.filter((d) => d.id !== data.draft.id)]);
        pushToast({ title: 'Предпросмотр готов', text: `${data.draft.collectionName} — проверьте прозрачность и подтвердите`, kind: 'win' });
        haptic('success', save?.settings?.haptics ?? true);
      } else {
        pushToast({ title: 'Fragment недоступен или ссылка отклонена', text: data?.message || `HTTP ${st}`, kind: 'lose' });
        void loadFragmentImports(token);
      }
    } catch {
      pushToast({ title: 'Сервер недоступен', text: 'Ранее сохранённые ассеты не затронуты', kind: 'lose' });
    } finally { setBusy(null); }
  };

  const doFragUpload = async (file: File | null) => {
    if (!file) return;
    if (!uploadCollection.trim()) { pushToast({ title: 'Укажите коллекцию', text: 'Например PlushPepe или Plush Pepe', kind: 'lose' }); return; }
    setBusy('frag-upload');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('collection', uploadCollection.trim());
      if (uploadEdition.trim()) form.append('edition', uploadEdition.trim());
      if (uploadRarity) form.append('rarity', uploadRarity);
      const { status: st, data } = await apiFetch('/api/admin/fragment/upload', { method: 'POST', body: form }, token);
      if (st === 200 && data?.ok && data.draft) {
        setFragDrafts((prev) => [data.draft, ...prev.filter((d) => d.id !== data.draft.id)]);
        pushToast({ title: 'Файл проверен', text: `${data.draft.collectionName} — предпросмотр ниже`, kind: 'win' });
      } else {
        pushToast({ title: 'Загрузка отклонена', text: data?.message || `HTTP ${st}`, kind: 'lose' });
      }
    } catch {
      pushToast({ title: 'Сервер недоступен', text: '', kind: 'lose' });
    } finally { setBusy(null); }
  };

  const doFragConfirm = async (draft: FragmentDraft) => {
    if (draft.analysis.transparency === 'background') {
      const ok = window.confirm('Это изображение С ФОНОМ, а не прозрачная модель. Добавить в каталог именно так? Фон не будет выдаваться за прозрачность.');
      if (!ok) return;
    }
    setBusy(`frag-confirm-${draft.id}`);
    try {
      const { status: st, data } = await apiFetch(`/api/admin/fragment/imports/${draft.id}/confirm`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rarity: fragRarity[draft.id] || draft.rarity || undefined, acknowledgeBackground: draft.analysis.transparency === 'background' }),
      }, token);
      if (st === 200 && data?.ok) {
        pushToast({ title: 'Добавлено в каталог', text: data.item.slug, kind: 'win' });
        invalidateNftCatalog();
        haptic('success', save?.settings?.haptics ?? true);
        void loadCatalog(); void loadStatus(token); void loadFragmentImports(token); void loadAudit(token);
      } else {
        pushToast({ title: 'Не удалось добавить', text: data?.message || `HTTP ${st}`, kind: 'lose' });
      }
    } catch {
      pushToast({ title: 'Сервер недоступен', text: '', kind: 'lose' });
    } finally { setBusy(null); }
  };

  const doFragReject = async (draft: FragmentDraft) => {
    setBusy(`frag-reject-${draft.id}`);
    try {
      const { status: st, data } = await apiFetch(`/api/admin/fragment/imports/${draft.id}/reject`, { method: 'POST' }, token);
      if (st === 200 && data?.ok) {
        setFragDrafts((prev) => prev.map((d) => (d.id === draft.id ? { ...d, status: 'rejected' as const } : d)));
        void loadAudit(token);
      } else {
        pushToast({ title: 'Не удалось отклонить', text: data?.message || `HTTP ${st}`, kind: 'lose' });
      }
    } catch {
      pushToast({ title: 'Сервер недоступен', text: '', kind: 'lose' });
    } finally { setBusy(null); }
  };

  const doFragAutoSync = async (autoConfirm: boolean) => {
    setBusy('frag-auto');
    setFragAutoResult(null);
    try {
      const { status: st, data } = await apiFetch('/api/admin/fragment/auto-sync', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoConfirm, limitPerCollection: 2 }),
      }, token);
      if (st === 200 && data?.ok && data.summary) {
        setFragAutoResult(data.summary);
        invalidateNftCatalog();
        const s = data.summary;
        pushToast({
          title: autoConfirm ? 'Авто-синхронизация завершена' : 'Поиск моделей завершён',
          text: `Добавлено: ${s.added} · предпросмотров: ${s.previews} · пропущено: ${s.skipped} · ошибок: ${s.errors}`,
          kind: s.errors > 0 && s.added === 0 && s.previews === 0 ? 'lose' : 'win',
        });
        haptic('success', save?.settings?.haptics ?? true);
        void loadCatalog(); void loadStatus(token); void loadFragmentImports(token); void loadAudit(token);
      } else {
        pushToast({ title: 'Авто-синхронизация не выполнена', text: data?.message || `HTTP ${st}`, kind: 'lose' });
      }
    } catch {
      pushToast({ title: 'Сервер недоступен', text: 'Ранее сохранённые ассеты не затронуты', kind: 'lose' });
    } finally { setBusy(null); }
  };

  const doDeleteGift = async (rec: NftGiftRecord) => {
    const ok = window.confirm(`Удалить «${rec.name}» (${rec.slug}) из каталога GramLOOT? Действие запишется в аудит.`);
    if (!ok) return;
    setBusy(`delete-${rec.id}`);
    try {
      const { status: st, data } = await apiFetch(`/api/admin/gifts/${encodeURIComponent(rec.slug)}`, { method: 'DELETE' }, token);
      if (st === 200 && data?.ok) {
        pushToast({ title: 'Удалено из каталога', text: rec.slug, kind: 'win' });
        invalidateNftCatalog();
        void loadCatalog(); void loadStatus(token); void loadAudit(token); void loadFragmentImports(token);
      } else {
        pushToast({ title: 'Не удалось удалить', text: data?.message || `HTTP ${st}`, kind: 'lose' });
      }
    } catch {
      pushToast({ title: 'Сервер недоступен', text: '', kind: 'lose' });
    } finally { setBusy(null); }
  };

  const savedCatalogItems = ITEMS.filter((i) => i.nft);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Админ-панель NFT" subtitle="Синхронизация каталога Telegram, модели и коллекции кейсов" icon={<ShieldCheck size={22} />} />

      {/* Состояние backend и авторизация */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <div className="flex flex-wrap items-center gap-3">
          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-extrabold border ${health ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-300' : 'bg-rose-500/12 border-rose-400/35 text-rose-300'}`}>
            {health ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
            Backend: {health ? `доступен (драйвер ${health.driver})` : 'недоступен'}
          </span>
          {health && (
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-extrabold border ${health.telegram.configured ? 'bg-sky-500/12 border-sky-400/35 text-sky-300' : 'bg-amber-500/12 border-amber-400/35 text-amber-300'}`}>
              Telegram API: {health.telegram.configured ? 'настроен' : 'ключи не заданы'}
            </span>
          )}
          {health && (
            <span className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-extrabold border bg-panel2 border-line text-muted">
              Сессия MTProto: {health.telegram.sessionPresent ? 'есть' : 'нет'}
            </span>
          )}
          <span className="text-xs text-soft">API: {API_BASE || '(тот же origin)'} /api</span>
        </div>

        {backendError && !health && (
          <p className="text-xs text-rose-300 font-semibold mt-2">{backendError}</p>
        )}
        {!health && (
          <div className="mt-4 rounded-2xl bg-rose-500/10 border border-rose-400/30 px-4 py-3 text-sm leading-relaxed">
            <b>Серверная часть не запущена.</b> Каталог при этом берётся из ранее сохранённой витрины GramLOOT.
            Для синхронизации оригиналов: <span className="font-mono">npm install --prefix server</span>, настройте{' '}
            <span className="font-mono">server/.env</span> по <span className="font-mono">.env.example</span> и запустите{' '}
            <span className="font-mono">npm run server:dev</span>.
          </div>
        )}

        {health && !health.telegram.configured && (
          <div className="mt-4 rounded-2xl bg-amber-500/10 border border-amber-400/30 px-4 py-3 text-sm leading-relaxed text-amber-100" style={{ color: 'var(--text)' }}>
            <b>Telegram API не настроен.</b> Получите <span className="font-mono">TELEGRAM_API_ID</span> и{' '}
            <span className="font-mono">TELEGRAM_API_HASH</span> на my.telegram.org, выполните{' '}
            <span className="font-mono">npm --prefix server run telegram:login</span> и укажите сессию в{' '}
            <span className="font-mono">server/.env</span>. До этого работает ранее сохранённый каталог.
          </div>
        )}

        <div className="flex flex-wrap items-end gap-2.5 mt-4">
          <label className="flex-1 min-w-[240px]">
            <span className="block text-xs font-bold text-muted mb-1.5 flex items-center gap-1.5">
              <KeyRound size={13} /> ADMIN_TOKEN (только в этой вкладке)
            </span>
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && saveToken()}
              placeholder={token ? 'Токен сохранён — введите новый, чтобы заменить' : 'Токен из server/.env'}
              className="w-full h-11 rounded-2xl bg-[var(--input-bg)] border border-line px-3.5 font-semibold outline-none focus:border-accent"
            />
          </label>
          <button onClick={saveToken} className="btn-primary text-white font-bold px-4 h-11 rounded-2xl active:scale-95 shrink-0">
            Сохранить токен
          </button>
          <button
            onClick={() => {
              sessionStorage.removeItem(TOKEN_KEY);
              setToken('');
              setStatus(null);
              setFragDrafts([]);
              setAudit([]);
            }}
            className="bg-panel2 border border-line font-bold px-4 h-11 rounded-2xl hover:border-accent/50 active:scale-95 transition shrink-0"
          >
            Сбросить
          </button>
        </div>
        {statusError && token && (
          <p className="text-xs text-rose-300 font-semibold mt-2.5">{statusError}</p>
        )}
      </section>

      {/* Синхронизация и статистика */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="font-extrabold flex items-center gap-2 flex-1 min-w-[180px]">
            <RefreshCw size={18} className={status?.sync.running ? 'text-accent2 animate-spin' : 'text-accent2'} />
            Синхронизация каталога Telegram
          </h3>
          <button
            onClick={doSync}
            disabled={busy === 'sync' || status?.sync.running || !token}
            className="btn-primary text-white font-bold px-5 h-11 rounded-2xl inline-flex items-center gap-2 disabled:opacity-40 active:scale-95 shrink-0"
          >
            <RefreshCw size={17} className={status?.sync.running ? 'animate-spin' : ''} />
            {status?.sync.running ? 'Синхронизируется…' : 'Синхронизировать'}
          </button>
        </div>
        <p className="text-xs text-muted mt-2 leading-relaxed">
          Вызывает <span className="font-mono">payments.getStarGifts</span> →{' '}
          <span className="font-mono">payments.getStarGiftUpgradeAttributes</span> для каждого подарка, скачивает{' '}
          <span className="font-mono">document</span> моделей в <span className="font-mono">assets/gifts/…</span> и создаёт WebP-превью.
          FLOOD_WAIT обрабатывается автоматически с ожиданием и повтором.
          {!token && ' Сначала укажите ADMIN_TOKEN.'}
        </p>

        {status && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4">
            {[
              { label: 'Моделей в каталоге', value: status.catalog.count },
              { label: 'С изображениями', value: status.catalog.withImage },
              { label: 'С анимацией', value: status.catalog.withAnimation },
              { label: 'Ошибок ассетов', value: status.catalog.assetErrors },
              { label: 'Коллекций', value: status.catalog.collections.length },
            ].map((c) => (
              <div key={c.label} className="bg-panel2 border border-line rounded-2xl p-3 text-center">
                <div className="text-xl font-black">{fmt(c.value)}</div>
                <div className="text-[10px] font-bold text-muted uppercase tracking-wide mt-0.5">{c.label}</div>
              </div>
            ))}
          </div>
        )}
        {status?.catalog.lastSyncAt != null && (
          <p className="text-xs text-soft mt-2.5">
            Последняя синхронизация: {new Date(status.catalog.lastSyncAt).toLocaleString('ru-RU')}
          </p>
        )}
        {status?.sync.error && (
          <p className="text-xs text-rose-300 font-semibold mt-2">Ошибка фонового sync: {status.sync.error}</p>
        )}

        {/* Ручное добавление по ссылке */}
        <div className="flex flex-col sm:flex-row gap-2 mt-4 pt-4 border-t border-line">
          <div className="relative flex-1">
            <Link2 size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-soft" />
            <input
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void doManual()}
              placeholder="https://t.me/nft/PlushPepe-123"
              className="w-full h-11 rounded-2xl bg-[var(--input-bg)] border border-line pl-10 pr-3.5 font-semibold outline-none focus:border-accent"
            />
          </div>
          <button
            onClick={() => void doManual()}
            disabled={busy === 'manual' || !token || !manualUrl.trim()}
            className="bg-panel2 border border-line font-bold px-4 h-11 rounded-2xl hover:border-accent/50 active:scale-95 transition disabled:opacity-40 shrink-0"
          >
            {busy === 'manual' ? 'Добавляю…' : 'Добавить по ссылке'}
          </button>
        </div>
        <p className="text-[11px] text-soft mt-1.5">
          Через <span className="font-mono">payments.getUniqueStarGift</span> — конкретного подарка по slug из ссылки.
        </p>
      </section>

      {/* Коллекции в кейсах */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <h3 className="font-extrabold flex items-center gap-2 mb-1">
          <Images size={18} className="text-accent2" /> Коллекции в кейсах
        </h3>
        <p className="text-xs text-muted mb-3">
          Отметьте, модели каких коллекций подмешиваются в пул каждого кейса поверх базовых предметов GramLOOT.
        </p>
        <div className="flex flex-col gap-3">
          {CASES.map((c) => {
            const selectedCols = caseCfg[c.id] ?? c.nftCollections;
            return (
              <div key={c.id} className="bg-panel2 border border-line rounded-2xl p-3.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-sm flex-1">{c.name}</span>
                  <span className="text-[11px] font-bold text-muted">{fmt(c.price)} монет</span>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {knownCollections.map((col) => {
                    const on = selectedCols.includes(col);
                    return (
                      <button
                        key={col}
                        onClick={() => toggleCaseCollection(c.id, col)}
                        disabled={!token}
                        className={`px-2.5 h-8 rounded-full text-xs font-bold transition active:scale-95 disabled:opacity-40 ${on ? 'pill-active text-white' : 'bg-panel3 border border-line text-muted hover:text-white'}`}
                      >
                        {on ? '✓ ' : ''}{col}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <button
          onClick={() => void saveCaseCfg()}
          disabled={busy === 'cases' || !token}
          className="btn-primary text-white font-bold px-5 h-11 rounded-2xl mt-4 active:scale-95 disabled:opacity-40"
        >
          {busy === 'cases' ? 'Сохраняю…' : 'Сохранить коллекции кейсов'}
        </button>
        {!token && <span className="text-xs text-muted ml-3">Нужен ADMIN_TOKEN выше</span>}
      </section>

      {/* Fragment Importer: публичный импорт без MTProto, только после подтверждения */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <h3 className="font-extrabold flex items-center gap-2 mb-1">
          <Eye size={18} className="text-accent2" /> Fragment Importer
        </h3>
        <p className="text-xs text-muted leading-relaxed mb-1">
          Отдельный безопасный модуль: Telegram API ID/Hash и MTProto-сессии <b>не используются</b>. Принимаются только
          ссылки <span className="font-mono">fragment.com/gift/…</span> и <span className="font-mono">t.me/nft/…</span>;
          картинки грузятся только с <span className="font-mono">nft.fragment.com</span>, редиректы на чужие домены запрещены,
          формат, размер и прозрачность проверяются по фактическому содержимому.
        </p>
        <p className="text-[11px] text-soft leading-relaxed mb-4">
          Приоритет источников: ① оригинальная прозрачная модель → ② слой модели из доступной анимации → ③ ручная загрузка PNG/WebP администратором.
          Фон не вырезается по цвету и не выдаётся за прозрачность; если автоматически достать модель нельзя — смотрите предупреждение на предпросмотре.
        </p>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Link2 size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-soft" />
            <input
              value={fragUrl}
              onChange={(e) => setFragUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void doFragPreview()}
              placeholder="https://fragment.com/gift/PlushPepe-1234 или https://t.me/nft/PlushPepe-1234"
              className="w-full h-11 rounded-2xl bg-[var(--input-bg)] border border-line pl-10 pr-3.5 font-semibold outline-none focus:border-accent"
            />
          </div>
          <button
            onClick={() => void doFragPreview()}
            disabled={busy === 'frag-preview' || !token || !fragUrl.trim()}
            className="btn-primary text-white font-bold px-4 h-11 rounded-2xl inline-flex items-center gap-2 disabled:opacity-40 active:scale-95 shrink-0"
          >
            <Eye size={16} /> {busy === 'frag-preview' ? 'Загружаю…' : 'Предпросмотр с Fragment'}
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-2 mt-3 pt-3 border-t border-line">
          <label className="flex-1 min-w-[160px]">
            <span className="block text-[11px] font-bold text-muted mb-1">Коллекция для ручной загрузки</span>
            <input value={uploadCollection} onChange={(e) => setUploadCollection(e.target.value)} placeholder="PlushPepe или Plush Pepe" className="w-full h-11 rounded-2xl bg-[var(--input-bg)] border border-line px-3.5 font-semibold outline-none focus:border-accent" />
          </label>
          <label className="w-[130px]">
            <span className="block text-[11px] font-bold text-muted mb-1">Номер (необязательно)</span>
            <input value={uploadEdition} onChange={(e) => setUploadEdition(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" placeholder="1234" className="w-full h-11 rounded-2xl bg-[var(--input-bg)] border border-line px-3.5 font-semibold outline-none focus:border-accent" />
          </label>
          <label className="w-[150px]">
            <span className="block text-[11px] font-bold text-muted mb-1">Редкость</span>
            <select value={uploadRarity} onChange={(e) => setUploadRarity(e.target.value)} className="w-full h-11 rounded-2xl bg-[var(--input-bg)] border border-line px-3 font-semibold outline-none focus:border-accent">
              {FRAG_RARITIES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
          <label className={`h-11 rounded-2xl inline-flex items-center gap-2 px-4 font-bold bg-panel2 border border-line hover:border-accent/50 active:scale-95 transition shrink-0 ${!token || busy === 'frag-upload' ? 'opacity-40 pointer-events-none' : 'cursor-pointer'}`}>
            <Upload size={16} /> {busy === 'frag-upload' ? 'Проверяю…' : 'Загрузить PNG / WebP'}
            <input
              type="file"
              accept=".png,.webp,image/png,image/webp"
              className="hidden"
              disabled={!token || busy === 'frag-upload'}
              onChange={(e) => { void doFragUpload(e.target.files?.[0] ?? null); e.target.value = ''; }}
            />
          </label>
        </div>
        <p className="text-[11px] text-soft mt-1.5">Под картинкой в игре показывается только название коллекции; номер экземпляра хранится лишь в метаданных.</p>

        <div className="mt-4 pt-4 border-t border-line">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-sm flex-1 min-w-[200px]">Авто-поиск моделей на Fragment</span>
            <button
              onClick={() => void doFragAutoSync(false)}
              disabled={busy === 'frag-auto' || !token}
              className="bg-panel2 border border-line font-bold px-4 h-11 rounded-2xl inline-flex items-center gap-2 hover:border-accent/50 active:scale-95 transition disabled:opacity-40"
            >
              <RefreshCw size={15} className={busy === 'frag-auto' ? 'animate-spin' : ''} />
              {busy === 'frag-auto' ? 'Ищу на Fragment…' : 'Найти модели без добавления'}
            </button>
            <button
              onClick={() => void doFragAutoSync(true)}
              disabled={busy === 'frag-auto' || !token}
              className="btn-primary text-white font-bold px-4 h-11 rounded-2xl inline-flex items-center gap-2 disabled:opacity-40 active:scale-95"
            >
              <Check size={15} />
              Найти и добавить прозрачные
            </button>
          </div>
          <p className="text-[11px] text-soft mt-1.5 leading-relaxed">
            Программа сама обойдёт коллекции GramLOOT, найдёт публичные страницы подарков на Fragment, скачает и проверит модели тем же безопасным пайплайном.
            Кнопка «добавить» сразу добавляет только прозрачные модели и анимации; картинки с фоном останутся предпросмотрами ниже для ручного решения.
            Коллекции с уже готовой моделью пропускаются. На сервере можно включить расписание: <span className="font-mono">FRAGMENT_AUTO_SYNC=startup</span>, <span className="font-mono">FRAGMENT_AUTO_SYNC_CONFIRM=true</span>, <span className="font-mono">FRAGMENT_AUTO_SYNC_INTERVAL_HOURS=24</span>.
          </p>
          {fragAutoResult && (
            <div className="rounded-2xl bg-panel2 border border-line p-3.5 mt-3">
              <div className="text-xs font-extrabold text-muted uppercase tracking-wide mb-2">
                Результат: добавлено {fragAutoResult.added} · предпросмотров {fragAutoResult.previews} · пропущено {fragAutoResult.skipped} · не найдено {fragAutoResult.notFound} · ошибок {fragAutoResult.errors}
              </div>
              <div className="flex flex-col gap-1.5 max-h-[260px] overflow-y-auto pr-1">
                {fragAutoResult.results.map((r, i) => (
                  <div key={i} className="flex items-center gap-2 flex-wrap text-xs">
                    <span className={`text-[10px] font-extrabold uppercase tracking-wide border rounded-full px-2 py-0.5 ${
                      r.status === 'added' ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-300'
                      : r.status === 'preview' ? 'bg-sky-500/12 border-sky-400/35 text-sky-300'
                      : r.status === 'error' ? 'bg-rose-500/12 border-rose-400/35 text-rose-300'
                      : 'bg-panel3 border-line text-muted'
                    }`}>
                      {r.status === 'added' ? 'добавлено' : r.status === 'preview' ? 'предпросмотр' : r.status === 'skipped-existing' ? 'уже есть модель' : r.status === 'duplicate' ? 'дубликат' : r.status === 'not-found' ? 'не найдено' : 'ошибка'}
                    </span>
                    <span className="font-bold">{r.collection}</span>
                    {r.slug && <span className="text-muted">{r.slug}</span>}
                    {r.message && <span className="text-soft">{r.message}</span>}
                  </div>
                ))}
                {fragAutoResult.results.length === 0 && <p className="text-xs text-muted">Ничего не найдено. Fragment мог быть недоступен — ранее сохранённые модели не затронуты, попробуйте позже.</p>}
              </div>
            </div>
          )}
        </div>
        {!token && <p className="text-xs text-muted mt-2">Укажите ADMIN_TOKEN выше — импорт доступен только администратору (проверяется на сервере).</p>}

        {fragDrafts.length > 0 && (
          <div className="flex flex-col gap-3 mt-4">
            {fragDrafts.map((d) => {
              const pending = d.status === 'pending';
              const badge =
                d.analysis.transparency === 'transparent'
                  ? { text: 'Прозрачная модель', cls: 'bg-emerald-500/12 border-emerald-400/35 text-emerald-300' }
                  : d.analysis.transparency === 'background'
                    ? { text: 'Только изображение с фоном', cls: 'bg-amber-500/12 border-amber-400/35 text-amber-300' }
                    : { text: 'Анимация — прозрачность не подтверждена', cls: 'bg-sky-500/12 border-sky-400/35 text-sky-300' };
              return (
                <div key={d.id} className="bg-panel2 border border-line rounded-2xl p-3.5 flex flex-col sm:flex-row gap-3.5">
                  <div className="shrink-0 mx-auto sm:mx-0">
                    <div
                      className="w-36 h-36 rounded-2xl border border-line overflow-hidden flex items-center justify-center"
                      style={{ backgroundImage: 'conic-gradient(#2b3a52 25%, #17233a 0 50%, #2b3a52 0 75%, #17233a 0)', backgroundSize: '18px 18px' }}
                      title="Шахматка показывает прозрачность"
                    >
                      {d.analysis.assetKind === 'animation' ? (
                        <video src={nftAssetUrl(d.previewUrl) ?? undefined} autoPlay muted loop playsInline className="w-full h-full object-contain" />
                      ) : (
                        <img src={nftAssetUrl(d.previewUrl) ?? undefined} alt={d.collectionName} className="w-full h-full object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                      )}
                    </div>
                    <div className="text-[10px] text-soft text-center mt-1.5">шахматка = прозрачность</div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold">{d.collectionName}</span>
                      <span className={`text-[10px] font-extrabold uppercase tracking-wide border rounded-full px-2 py-0.5 ${badge.cls}`}>{badge.text}</span>
                      <span className="text-[10px] font-bold text-muted uppercase tracking-wide bg-panel3 border border-line rounded-full px-2 py-0.5">
                        {d.sourceType === 'manual' ? 'загрузка админа' : d.sourceType === 'telegram' ? 't.me/nft' : 'Fragment'}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted mt-1.5 leading-relaxed">
                      {d.modelName && <>Модель: <b className="text-white">{d.modelName}</b> · </>}
                      {d.backdropName && <>Фон: {d.backdropName} · </>}
                      {d.pattern && <>Узор: {d.pattern} · </>}
                      {d.rarityPermille != null ? <>Редкость источника: {d.rarityPermille}‰ · </> : d.rarity ? <>Редкость: {(RARITY_META as any)[d.rarity]?.label || d.rarity} · </> : <>Редкость источника неизвестна · </>}
                      Экземпляр #{d.edition > 0 ? d.edition : '—'} хранится только в метаданных.
                    </div>
                    <div className="text-[11px] text-soft mt-1 break-all">
                      Источник: <a href={d.sourceUrl} target="_blank" rel="noreferrer" className="font-bold text-accent2 hover:text-white">{d.sourceUrl}</a>
                    </div>
                    <div className="text-[11px] text-soft mt-1">
                      Файл: {d.analysis.mimeType} · {d.analysis.format.toUpperCase()}
                      {d.analysis.width ? ` · ${d.analysis.width}×${d.analysis.height}` : ''}
                      {' · '}{Math.max(1, Math.round(d.analysis.fileSize / 1024))} КБ
                      {d.analysis.animated ? ' · анимированный' : ''}
                      {d.analysis.cornerTransparentRatio != null ? ` · прозрачных углов ${Math.round(d.analysis.cornerTransparentRatio * 100)}%` : ''}
                    </div>
                    {d.warning && (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-3 py-2 text-[11px] leading-relaxed text-amber-200 mt-2" style={{ color: 'var(--text)' }}>
                        {d.warning}
                      </div>
                    )}
                    {pending ? (
                      <div className="flex flex-wrap items-end gap-2 mt-3">
                        <label>
                          <span className="block text-[11px] font-bold text-muted mb-1">Редкость в каталоге</span>
                          <select
                            value={fragRarity[d.id] || d.rarity || 'common'}
                            onChange={(e) => setFragRarity((prev) => ({ ...prev, [d.id]: e.target.value }))}
                            className="h-10 rounded-xl bg-[var(--input-bg)] border border-line px-3 text-sm font-semibold outline-none focus:border-accent"
                          >
                            {FRAG_RARITIES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                          </select>
                        </label>
                        <button onClick={() => void doFragConfirm(d)} disabled={busy === `frag-confirm-${d.id}`} className="btn-primary text-white font-bold px-4 h-10 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-40 active:scale-95">
                          <Check size={15} /> {busy === `frag-confirm-${d.id}` ? 'Добавляю…' : d.analysis.transparency === 'background' ? 'Добавить с фоном' : 'Добавить в каталог'}
                        </button>
                        <button onClick={() => void doFragReject(d)} disabled={busy === `frag-reject-${d.id}`} className="bg-panel3 border border-line font-bold px-3.5 h-10 rounded-xl inline-flex items-center gap-1.5 hover:border-rose-400/40 active:scale-95 transition disabled:opacity-40">
                          <X size={15} /> Отклонить
                        </button>
                      </div>
                    ) : (
                      <p className={`text-[11px] font-bold mt-2 ${d.status === 'confirmed' ? 'text-emerald-300' : 'text-muted'}`}>
                        {d.status === 'confirmed' ? `Добавлено в каталог: ${d.confirmedSlug || d.slug}` : 'Отклонено администратором'}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Каталог моделей */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <h3 className="font-extrabold mb-1">Модели каталога</h3>
        <p className="text-xs text-muted mb-3">
          {catalog.length > 0
            ? 'Оригиналы с сервера (assets/gifts/…). Кнопка «Перезагрузить» перекачивает документ модели из Telegram.'
            : 'Серверный каталог пуст или недоступен — ниже ранее сохранённая витрина GramLOOT (виртуальные копии; оригиналы появятся после синхронизации).'}
        </p>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по каталогу сервера…"
          className="w-full h-11 rounded-2xl bg-[var(--input-bg)] border border-line px-3.5 text-sm font-semibold outline-none focus:border-accent mb-3"
        />

        {catalog.length > 0 ? (
          <div className="flex flex-col gap-2 max-h-[560px] overflow-y-auto pr-1">
            {filteredCatalog.map((rec) => (
              <div key={rec.id} className="flex items-center gap-3 bg-panel2 border border-line rounded-2xl p-2.5">
                {rec.imageUrl ? (
                  <img src={nftAssetUrl(rec.imageUrl) ?? undefined} alt={rec.modelName || rec.name} className="w-12 h-12 rounded-xl object-contain bg-black/25 border border-line shrink-0" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                ) : (
                  <span className="w-12 h-12 rounded-xl bg-panel3 border border-line flex items-center justify-center text-soft shrink-0">
                    <Images size={18} />
                  </span>
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm truncate">
                    {rec.name}{rec.modelName && rec.modelName !== rec.name ? ` · ${rec.modelName}` : ''}
                    {rec.edition != null && <span className="text-muted font-semibold"> #{rec.edition}</span>}
                  </div>
                  <div className="text-[11px] text-muted truncate">
                    {rec.collection} · {rec.slug}
                    {rec.rarityPermille != null && ` · редкость ${rec.rarityPermille}‰`}
                    {rec.pattern && ` · узор ${rec.pattern}`}
                  </div>
                  {rec.assetError && <div className="text-[11px] text-rose-300 truncate">{rec.assetError}</div>}
                </div>
                <RarityBadge rarity={(RARITY_META as any)[rec.rarity] ? (rec.rarity as any) : 'common'} small />
                <button
                  onClick={() => void doRetry(rec)}
                  disabled={busy === `retry-${rec.id}` || !token}
                  className="shrink-0 inline-flex items-center gap-1.5 bg-panel3 border border-line text-xs font-bold px-3 h-9 rounded-xl hover:border-accent/50 active:scale-95 transition disabled:opacity-40"
                >
                  <RefreshCw size={13} className={busy === `retry-${rec.id}` ? 'animate-spin' : ''} />
                  {busy === `retry-${rec.id}` ? '…' : 'Перезагрузить'}
                </button>
                <button
                  onClick={() => void doDeleteGift(rec)}
                  disabled={busy === `delete-${rec.id}` || !token}
                  title="Удалить из каталога (только администратор)"
                  className="shrink-0 inline-flex items-center justify-center bg-panel3 border border-line text-rose-300 w-9 h-9 rounded-xl hover:border-rose-400/50 active:scale-95 transition disabled:opacity-40"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            {filteredCatalog.length === 0 && <p className="text-sm text-muted text-center py-5">По запросу ничего не найдено</p>}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {savedCatalogItems.map((item) => (
              <div key={item.id} className="bg-panel2 border border-line rounded-2xl p-3 flex flex-col items-center text-center gap-2">
                <span className="text-2xl leading-none">{item.emoji}</span>
                <div className="font-bold text-sm leading-tight">{item.name}</div>
                <div className="text-[11px] text-muted">{item.nft?.collection} · оригинал не синхронизирован</div>
                <RarityBadge rarity={item.rarity} small />
                <a href={item.nft?.sourceUrl} target="_blank" rel="noreferrer" className="text-[11px] font-bold text-accent2 hover:text-white">
                  t.me/nft/{item.nft?.slug}
                </a>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Ошибки загрузки */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <h3 className="font-extrabold flex items-center gap-2 mb-2">
          <AlertTriangle size={18} className="text-amber-300" /> Ошибки загрузки
        </h3>
        {!token ? (
          <p className="text-sm text-muted">Укажите ADMIN_TOKEN, чтобы видеть журнал ошибок синхронизации.</p>
        ) : status && status.errors.length > 0 ? (
          <div className="flex flex-col gap-1.5 max-h-[320px] overflow-y-auto pr-1">
            {status.errors.map((e) => (
              <div key={e.id} className="bg-panel2 border border-line rounded-xl px-3.5 py-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-extrabold uppercase tracking-wide bg-rose-500/15 text-rose-300 border border-rose-400/30 rounded-full px-2 py-0.5">{e.scope}</span>
                  <span className="text-[11px] text-soft">{new Date(e.at).toLocaleString('ru-RU')}</span>
                  {e.slug && <span className="text-[11px] font-bold text-muted">{e.slug}</span>}
                </div>
                <p className="text-xs text-muted mt-1 break-words">{e.message}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-300" /> Ошибок пока нет
            {statusError ? ` (статус: ${statusError})` : ''}.
          </p>
        )}
        <motion.span className="hidden">{Object.keys(RARITY_META).length}</motion.span>
      </section>

      {/* Аудит административных действий */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <h3 className="font-extrabold flex items-center gap-2 mb-2">
          <ShieldCheck size={18} className="text-accent2" /> Журнал аудита
        </h3>
        {!token ? (
          <p className="text-sm text-muted">Укажите ADMIN_TOKEN, чтобы видеть журнал административных действий.</p>
        ) : audit.length > 0 ? (
          <div className="flex flex-col gap-1.5 max-h-[320px] overflow-y-auto pr-1">
            {audit.map((a) => (
              <div key={a.id} className="bg-panel2 border border-line rounded-xl px-3.5 py-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-extrabold uppercase tracking-wide bg-sky-500/15 text-sky-300 border border-sky-400/30 rounded-full px-2 py-0.5">{a.action}</span>
                  <span className="text-[11px] text-soft">{new Date(a.at).toLocaleString('ru-RU')}</span>
                  <span className="text-[11px] font-bold text-muted">{a.actor}</span>
                  {a.target && <span className="text-[11px] font-bold text-muted">{a.target}</span>}
                </div>
                {a.details && <p className="text-xs text-muted mt-1 break-words">{a.details}</p>}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-300" /> Действий пока не записано
          </p>
        )}
      </section>

      <p className="text-[11px] text-soft leading-relaxed">
        Все предметы GramLOOT — виртуальные копии для игровой симуляции за монеты. Настоящие коллекционные подарки
        не продаются, не выводятся и не передаются. Ключи Telegram API и сессия MTProto хранятся только на сервере.
      </p>
    </div>
  );
}
