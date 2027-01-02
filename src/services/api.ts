import type {
  AdminOverview,
  AdminUserDetail,
  AdminUserRow,
  AuditEntry,
  AuthResponse,
  CaseOpenResult,
  ImportBatch,
  ImportBatchSummary,
  ImportRow,
  InventoryEntry,
  InventoryStats,
  Item,
  LedgerEntry,
  LootCase,
  MeResponse,
  Payment,
  RocketConfig,
  RocketHistoryEntry,
  RocketSnapshot,
  ShopOverview,
  SlotsConfig,
  SpinResult,
  UpgradeAttemptResult,
  UpgradeConfig,
  UpgradePreview,
  User,
} from '../types';
import { clearStoredToken, getStoredToken, setStoredToken } from './session';

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(message: string, code = 'unknown', status = 0, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  auth?: boolean;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = new URL(`${BASE_URL}${path}`, window.location.origin);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.pathname + url.search;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.auth !== false && token) headers.Authorization = `Bearer ${token}`;
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch {
    throw new ApiError('Нет соединения с сервером. Проверьте интернет и повторите.', 'network', 0);
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const errorPayload = payload as { error?: { code?: string; message?: string; details?: unknown } } | null;
    if (response.status === 401 && options.auth !== false) {
      clearStoredToken();
    }
    throw new ApiError(
      errorPayload?.error?.message ?? `Ошибка запроса (${response.status})`,
      errorPayload?.error?.code ?? 'http_error',
      response.status,
      errorPayload?.error?.details,
    );
  }

  return payload as T;
}

export type { InventoryEntry, InventoryStats };

export interface LoginResponse extends AuthResponse {}

export const api = {
  /* auth */
  loginWithTelegram: (initData: string) =>
    request<LoginResponse>('/api/auth/session', { method: 'POST', body: { initData }, auth: false }).then((data) => {
      setStoredToken(data.token);
      return data;
    }),
  loginDev: (kind: 'player' | 'admin') =>
    request<LoginResponse>('/api/auth/dev', { method: 'POST', body: { kind }, auth: false }).then((data) => {
      setStoredToken(data.token);
      return data;
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/session', { method: 'DELETE' }),

  /* profile / economy */
  me: () => request<MeResponse>('/api/me'),
  ledger: (currency?: 'coins' | 'gram', limit = 50) =>
    request<{ entries: LedgerEntry[] }>('/api/me/ledger', { query: { currency, limit } }),
  inventory: (params: { search?: string; rarity?: string; sort?: string } = {}) =>
    request<{ entries: InventoryEntry[]; stats: InventoryStats }>('/api/me/inventory', { query: params }),
  dailyBonus: () => request<{ wallet: { coins: number; gram: number }; amount: number }>('/api/me/daily-bonus', { method: 'POST' }),
  rounds: () =>
    request<{ rounds: Array<{ id: string; game: string; bet: number; payout: number; result: unknown; createdAt: string }> }>(
      '/api/me/rounds',
    ),
  equip: (kind: 'frame' | 'badge', cosmeticId: string | null) =>
    request<{ equippedFrame: string | null; equippedBadge: string | null }>('/api/me/equip', {
      method: 'POST',
      body: { kind, cosmeticId },
    }),

  /* catalog */
  meta: () =>
    request<{
      app: string;
      version: string;
      disclaimer: string;
      paymentsMode: string;
      fragment: { automatedFeedConfigured: boolean; note: string };
      currencies: Record<string, string>;
    }>('/api/meta', { auth: false }),
  items: (search?: string) => request<{ items: Item[] }>('/api/items', { query: { search } }),
  cases: () => request<{ cases: LootCase[] }>('/api/cases'),
  caseDetail: (id: string) => request<{ case: LootCase }>(`/api/cases/${id}`),
  recentDrops: () =>
    request<{ drops: Array<{ item: Item; userName: string; caseName: string; at: string }> }>('/api/cases-drops', {
      auth: false,
    }),

  /* cases */
  openCase: (caseId: string, idempotencyKey: string) =>
    request<CaseOpenResult>(`/api/cases/${caseId}/open`, { method: 'POST', body: { idempotencyKey }, idempotencyKey }),

  /* slots */
  slotsConfig: () => request<{ config: SlotsConfig }>('/api/games/slots', { auth: false }),
  spinSlots: (bet: number, idempotencyKey: string) =>
    request<SpinResult>('/api/games/slots/spin', { method: 'POST', body: { bet, idempotencyKey }, idempotencyKey }),

  /* upgrades */
  upgradeConfig: () => request<{ config: UpgradeConfig }>('/api/games/upgrades/config', { auth: false }),
  upgradePreview: (inventoryId: string) =>
    request<UpgradePreview>('/api/games/upgrades/preview', { query: { inventoryId } }),
  upgradeAttempt: (inventoryId: string, targetItemId: string, idempotencyKey: string) =>
    request<UpgradeAttemptResult>('/api/games/upgrades/attempt', {
      method: 'POST',
      body: { inventoryId, targetItemId, idempotencyKey },
      idempotencyKey,
    }),

  /* rocket */
  rocketState: () => request<RocketSnapshot>('/api/games/rocket/state'),
  rocketHistory: () => request<{ history: RocketHistoryEntry[]; config: RocketConfig }>('/api/games/rocket/history', { auth: false }),
  rocketBet: (amount: number, autoCashout: number | null, idempotencyKey: string) =>
    request<{ roundId: string; amount: number; autoCashout: number | null; balance: number }>('/api/games/rocket/bet', {
      method: 'POST',
      body: { amount, autoCashout, idempotencyKey },
      idempotencyKey,
    }),
  rocketCashout: () => request<{ roundId: string; multiplier: number; payout: number; balance: number }>('/api/games/rocket/cashout', { method: 'POST' }),

  /* shop */
  shop: () => request<ShopOverview>('/api/shop'),
  createPayment: (packageId: string) =>
    request<{ payment: Payment; invoiceUrl: string | null; mode: 'stars' | 'demo'; stars: number; gram: number }>(
      '/api/shop/payments',
      { method: 'POST', body: { packageId } },
    ),
  demoPay: (paymentId: string) =>
    request<{ payment: Payment; gram: number; balance: number; alreadyProcessed: boolean }>(
      `/api/shop/payments/${paymentId}/demo-complete`,
      { method: 'POST' },
    ),
  cancelPayment: (paymentId: string) =>
    request<{ payment: Payment }>(`/api/shop/payments/${paymentId}/cancel`, { method: 'POST' }),
  buyCosmetic: (cosmeticId: string) =>
    request<{ cosmetic: unknown; balance: number }>(`/api/shop/cosmetics/${cosmeticId}/buy`, { method: 'POST' }),

  /* admin */
  admin: {
    overview: () =>
      request<{
        overview: AdminOverview;
        audit: AuditEntry[];
        paymentsMode: string;
        fragmentFeedConfigured: boolean;
        rocket: { status: string; crashPoint: number | null; lastCrashPoint: number | null };
        games: Record<string, unknown>;
      }>('/api/admin/overview'),
    items: () => request<{ items: Item[]; cases: LootCase[] }>('/api/admin/items'),
    createItem: (body: Partial<Item> & Record<string, unknown>) =>
      request<{ item: Item }>('/api/admin/items', { method: 'POST', body }),
    updateItem: (id: string, body: Partial<Item> & Record<string, unknown>) =>
      request<{ item: Item }>(`/api/admin/items/${id}`, { method: 'PATCH', body }),
    deleteItem: (id: string) => request<{ deleted: boolean; hidden: boolean }>(`/api/admin/items/${id}`, { method: 'DELETE' }),
    upload: (imageBase64: string) => request<{ url: string }>('/api/admin/upload', { method: 'POST', body: { imageBase64 } }),
    cases: () => request<{ cases: LootCase[]; items: Item[] }>('/api/admin/cases'),
    createCase: (body: Record<string, unknown>) => request<{ case: LootCase }>('/api/admin/cases', { method: 'POST', body }),
    updateCase: (id: string, body: Record<string, unknown>) =>
      request<{ case: LootCase }>(`/api/admin/cases/${id}`, { method: 'PATCH', body }),
    deleteCase: (id: string) => request<{ ok: boolean }>(`/api/admin/cases/${id}`, { method: 'DELETE' }),
    setCaseItems: (id: string, entries: Array<{ itemId: string; weight: number }>) =>
      request<{ case: LootCase }>(`/api/admin/cases/${id}/items`, { method: 'PUT', body: { entries } }),
    previewRoulette: (id: string) => request<{ strip: Item[] }>(`/api/admin/cases/${id}/preview-roulette`, { method: 'POST' }),
    games: () => request<{ configs: Record<string, unknown> }>('/api/admin/games'),
    updateGame: (key: string, body: unknown) =>
      request<{ ok: boolean; config: unknown }>(`/api/admin/games/${key}`, { method: 'PUT', body }),
    users: (search?: string) => request<{ users: AdminUserRow[] }>('/api/admin/users', { query: { search } }),
    userDetail: (id: string) => request<AdminUserDetail>(`/api/admin/users/${id}`),
    adjustBalance: (id: string, body: { currency: 'coins' | 'gram'; delta: number; reason: string }) =>
      request<{ balance: number }>(`/api/admin/users/${id}/balance`, { method: 'POST', body }),
    setRole: (id: string, role: 'user' | 'admin') =>
      request<{ user: User }>(`/api/admin/users/${id}/role`, { method: 'POST', body: { role } }),
    setBan: (id: string, banned: boolean) =>
      request<{ user: User }>(`/api/admin/users/${id}/ban`, { method: 'POST', body: { banned } }),
    payments: () => request<{ payments: Array<Payment & { userId: string; chargeId: string | null }>; mode: string }>('/api/admin/payments'),
    refund: (id: string) => request<{ payment: Payment }>(`/api/admin/payments/${id}/refund`, { method: 'POST' }),
    audit: (limit = 100) => request<{ entries: AuditEntry[] }>('/api/admin/audit', { query: { limit } }),
    importPreview: (items: unknown[], note?: string) =>
      request<{ batchId: string; rows: ImportRow[] }>('/api/admin/import/preview', {
        method: 'POST',
        body: { items, note },
      }),
    importFeed: () =>
      request<{ configured: boolean; message: string; preview?: { batchId: string; rows: ImportRow[] } }>(
        '/api/admin/import/feed',
        { method: 'POST' },
      ),
    importBatches: () =>
      request<{ batches: ImportBatchSummary[]; feedConfigured: boolean }>('/api/admin/import/batches'),
    importBatch: (id: string) => request<{ batch: ImportBatch }>(`/api/admin/import/batches/${id}`),
    confirmImport: (id: string) => request<{ imported: number; batch: ImportBatch }>(`/api/admin/import/batches/${id}/confirm`, { method: 'POST' }),
    cancelImport: (id: string) => request<{ batch: ImportBatch }>(`/api/admin/import/batches/${id}/cancel`, { method: 'POST' }),
    integrations: () => request<Record<string, unknown>>('/api/admin/integrations'),
  },
};
