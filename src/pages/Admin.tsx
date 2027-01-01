import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ShieldCheck, RefreshCw, AlertTriangle, CheckCircle2, Link2, Images,
 KeyRound,
} from 'lucide-react';
import { useGame } from '../store/GameContext';
import { CASES, ITEMS, RARITY_META } from '../lib/data';
import { fmt } from '../lib/format';
import { PageHeader } from '../components/UI';
import { API_BASE, nftAssetUrl, type NftGiftRecord } from '../lib/nft';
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

      <p className="text-[11px] text-soft leading-relaxed">
        Все предметы GramLOOT — виртуальные копии для игровой симуляции за монеты. Настоящие коллекционные подарки
        не продаются, не выводятся и не передаются. Ключи Telegram API и сессия MTProto хранятся только на сервере.
      </p>
    </div>
  );
}
