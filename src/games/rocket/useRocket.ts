import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../services/api';
import { getStoredToken } from '../../services/session';
import { useApp } from '../../state/AppContext';
import { newIdempotencyKey } from '../../lib/cn';
import type { RocketHistoryEntry, RocketSnapshot } from '../../types';

export interface RocketViewState {
  snapshot: RocketSnapshot | null;
  multiplier: number;
  loading: boolean;
  error: string | null;
  connected: boolean;
  placing: boolean;
  cashingOut: boolean;
}

export function useRocket() {
  const { applyWallet, refresh, toast } = useApp();
  const [snapshot, setSnapshot] = useState<RocketSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [cashingOut, setCashingOut] = useState(false);
  const [multiplier, setMultiplier] = useState(1);

  const offsetRef = useRef(0);
  const snapshotRef = useRef<RocketSnapshot | null>(null);
  const lastServerSync = useRef(0);

  snapshotRef.current = snapshot;

  const syncOffset = useCallback((serverTime?: number) => {
    if (typeof serverTime === 'number' && Number.isFinite(serverTime)) {
      offsetRef.current = serverTime - Date.now();
      lastServerSync.current = Date.now();
    }
  }, []);

  const loadSnapshot = useCallback(async () => {
    try {
      const data = await api.rocketState();
      setSnapshot(data);
      syncOffset(data.serverTime);
      setError(null);
      return data;
    } catch (caught) {
      const message = caught instanceof ApiError ? caught.message : 'Не удалось загрузить состояние ракетки';
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncOffset]);

  /* Первичная загрузка + резервный polling (если SSE недоступен). */
  useEffect(() => {
    let active = true;
    void loadSnapshot();
    const interval = window.setInterval(() => {
      if (!active) return;
      void loadSnapshot();
    }, 6000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [loadSnapshot]);

  /* SSE-поток состояния раундов. */
  useEffect(() => {
    const token = getStoredToken();
    const base = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
    let source: EventSource | null = null;
    let retryTimer: number | null = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      try {
        source = new EventSource(`${base}/api/games/rocket/stream${token ? `?token=${encodeURIComponent(token)}` : ''}`);

        source.addEventListener('open', () => setConnected(true));
        source.addEventListener('snapshot', (event) => {
          try {
            setSnapshot(JSON.parse((event as MessageEvent).data));
            setConnected(true);
            syncOffset(JSON.parse((event as MessageEvent).data).serverTime);
            setLoading(false);
          } catch {
            /* ignore malformed */
          }
        });
        source.addEventListener('waiting', () => {
          void loadSnapshot();
        });
        source.addEventListener('running', (event) => {
          const payload = JSON.parse((event as MessageEvent).data) as { startedAt: number; serverTime: number };
          syncOffset(payload.serverTime);
          setSnapshot((current) =>
            current ? { ...current, status: 'running', startedAt: payload.startedAt, waitingEndsAt: null } : current,
          );
        });
        source.addEventListener('crashed', (event) => {
          const payload = JSON.parse((event as MessageEvent).data) as { crashPoint: number };
          setSnapshot((current) => (current ? { ...current, status: 'crashed', multiplier: payload.crashPoint } : current));
          void loadSnapshot();
        });
        source.addEventListener('heartbeat', (event) => {
          try {
            syncOffset(JSON.parse((event as MessageEvent).data).serverTime);
          } catch {
            /* ignore */
          }
        });
        source.addEventListener('ping', (event) => {
          try {
            syncOffset(JSON.parse((event as MessageEvent).data).serverTime);
          } catch {
            /* ignore */
          }
        });
        source.addEventListener('error', () => {
          setConnected(false);
          source?.close();
          source = null;
          if (!closed) retryTimer = window.setTimeout(connect, 4000);
        });
      } catch {
        setConnected(false);
        retryTimer = window.setTimeout(connect, 6000);
      }
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      source?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadSnapshot, syncOffset]);

  /* Локальный плавный множитель, привязанный к серверному времени. */
  useEffect(() => {
    let raf = 0;
    let lastPaint = 0;
    const tick = (now: number) => {
      const current = snapshotRef.current;
      if (current) {
        if (current.status === 'running' && current.startedAt) {
          const growth = current.config.growthPerSecond;
          const serverNow = now + offsetRef.current;
          const elapsed = Math.max(0, serverNow - current.startedAt);
          const value = Math.min(current.config.maxMultiplier, Math.exp((growth * elapsed) / 1000));
          if (now - lastPaint > 45) {
            lastPaint = now;
            setMultiplier(value);
          }
        } else if (current.status === 'waiting') {
          setMultiplier(1);
        } else if (current.status === 'crashed') {
          setMultiplier(current.multiplier);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const placeBet = useCallback(
    async (amount: number, autoCashout: number | null) => {
      setPlacing(true);
      try {
        const result = await api.rocketBet(amount, autoCashout, newIdempotencyKey('rocket'));
        applyWallet({ coins: result.balance });
        await loadSnapshot();
        toast({ title: 'Ставка принята', description: `Раунд ${result.roundId.slice(-6)} · ${amount} G`, variant: 'success' });
        return true;
      } catch (caught) {
        toast({
          title: 'Ставка не принята',
          description: caught instanceof ApiError ? caught.message : 'Попробуйте ещё раз',
          variant: 'error',
        });
        return false;
      } finally {
        setPlacing(false);
      }
    },
    [applyWallet, loadSnapshot, toast],
  );

  const cashOut = useCallback(async () => {
    setCashingOut(true);
    try {
      const result = await api.rocketCashout();
      applyWallet({ coins: result.balance });
      toast({
        title: `Забрано на ×${result.multiplier.toFixed(2)}`,
        description: `+${result.payout} Gram-монет зачислено`,
        variant: 'success',
      });
      await loadSnapshot();
      void refresh();
      return result;
    } catch (caught) {
      toast({
        title: 'Не удалось забрать',
        description: caught instanceof ApiError ? caught.message : 'Попробуйте ещё раз',
        variant: 'warning',
      });
      return null;
    } finally {
      setCashingOut(false);
    }
  }, [applyWallet, loadSnapshot, refresh, toast]);

  const history: RocketHistoryEntry[] = snapshot?.history ?? [];
  const serverNow = Date.now() + offsetRef.current;

  return {
    snapshot,
    multiplier,
    loading,
    error,
    connected,
    placing,
    cashingOut,
    placeBet,
    cashOut,
    reload: loadSnapshot,
    history,
    serverNow,
  };
}
