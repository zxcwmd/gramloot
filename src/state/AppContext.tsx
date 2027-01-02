import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { MotionConfig } from 'framer-motion';
import { api, ApiError } from '../services/api';
import { clearStoredToken, getStoredToken } from '../services/session';
import { getInitData } from '../telegram/sdk';
import type { MeResponse, Toast, Wallet } from '../types';

type AppStatus = 'loading' | 'ready' | 'blocked';

interface AppContextValue {
  status: AppStatus;
  me: MeResponse | null;
  wallet: Wallet;
  authError: string | null;
  busy: boolean;
  reducedMotion: boolean;
  setReducedMotion: (value: boolean) => void;
  refresh: () => Promise<void>;
  applyWallet: (wallet: Partial<Wallet>) => void;
  loginAs: (kind: 'player' | 'admin') => Promise<void>;
  retryAuth: () => Promise<void>;
  logout: () => Promise<void>;
  claimDailyBonus: () => Promise<boolean>;
  toasts: Toast[];
  toast: (toast: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;
  isDemoAccount: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

const MOTION_KEY = 'gramloot.reduce-motion.v1';

function readReducedMotion(): boolean {
  try {
    const stored = localStorage.getItem(MOTION_KEY);
    if (stored !== null) return stored === '1';
  } catch {
    /* noop */
  }
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AppStatus>('loading');
  const [me, setMe] = useState<MeResponse | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reducedMotion, setReducedMotionState] = useState(readReducedMotion);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<string, number>());
  const bootstrapped = useRef(false);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  const toast = useCallback(
    (payload: Omit<Toast, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
      setToasts((current) => [...current.slice(-3), { ...payload, id }]);
      const timer = window.setTimeout(() => dismissToast(id), 4200);
      timers.current.set(id, timer);
    },
    [dismissToast],
  );

  const loadMe = useCallback(async () => {
    const data = await api.me();
    setMe(data);
    return data;
  }, []);

  const bootstrap = useCallback(async () => {
    setStatus('loading');
    setAuthError(null);
    const initData = getInitData();

    try {
      if (initData) {
        await api.loginWithTelegram(initData);
      } else if (!getStoredToken()) {
        await api.loginDev('player');
      }
      await loadMe();
      setStatus('ready');
    } catch (error) {
      const apiError = error instanceof ApiError ? error : null;

      // Битый/просроченный токен — пробуем заново через Telegram или dev-вход.
      if (!initData && apiError?.status === 401) {
        clearStoredToken();
        try {
          await api.loginDev('player');
          await loadMe();
          setStatus('ready');
          return;
        } catch {
          /* fallthrough */
        }
      }

      if (!initData && !getStoredToken()) {
        try {
          await api.loginDev('player');
          await loadMe();
          setStatus('ready');
          return;
        } catch {
          /* fallthrough */
        }
      }

      setAuthError(
        apiError?.message ??
          'Не удалось авторизоваться. Откройте приложение внутри Telegram или включите dev-режим на сервере.',
      );
      setStatus('blocked');
    }
  }, [loadMe]);

  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;
    void bootstrap();
  }, [bootstrap]);

  const refresh = useCallback(async () => {
    try {
      await loadMe();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setStatus('blocked');
        setAuthError('Сессия истекла. Переоткройте приложение.');
      }
    }
  }, [loadMe]);

  const applyWallet = useCallback((wallet: Partial<Wallet>) => {
    setMe((current) => {
      if (!current) return current;
      const coins = wallet.coins ?? current.wallet.coins;
      const gram = wallet.gram ?? current.wallet.gram;
      return {
        ...current,
        wallet: { coins, gram },
        user: { ...current.user, coins, gram },
      };
    });
  }, []);

  const loginAs = useCallback(
    async (kind: 'player' | 'admin') => {
      setBusy(true);
      try {
        await api.loginDev(kind);
        await loadMe();
        setStatus('ready');
        toast({
          title: kind === 'admin' ? 'Вход администратора' : 'Вход игрока',
          description: 'Dev-режим. В Telegram используется подписанный initData.',
          variant: 'info',
        });
      } catch (error) {
        toast({
          title: 'Не удалось войти',
          description: error instanceof Error ? error.message : 'Ошибка авторизации',
          variant: 'error',
        });
      } finally {
        setBusy(false);
      }
    },
    [loadMe, toast],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* noop */
    }
    clearStoredToken();
    setMe(null);
    setStatus('blocked');
    setAuthError('Вы вышли из аккаунта. Войдите заново, чтобы продолжить.');
  }, []);

  const claimDailyBonus = useCallback(async () => {
    try {
      const result = await api.dailyBonus();
      applyWallet(result.wallet);
      await refresh();
      toast({ title: 'Бонус получен', description: `+${result.amount} Gram-монет`, variant: 'success' });
      return true;
    } catch (error) {
      toast({
        title: 'Бонус недоступен',
        description: error instanceof Error ? error.message : 'Попробуйте позже',
        variant: 'warning',
      });
      return false;
    }
  }, [applyWallet, refresh, toast]);

  const setReducedMotion = useCallback((value: boolean) => {
    setReducedMotionState(value);
    try {
      localStorage.setItem(MOTION_KEY, value ? '1' : '0');
    } catch {
      /* noop */
    }
  }, []);

  useEffect(() => {
    const map = timers.current;
    return () => {
      for (const timer of map.values()) window.clearTimeout(timer);
      map.clear();
    };
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      status,
      me,
      wallet: me?.wallet ?? { coins: 0, gram: 0 },
      authError,
      busy,
      reducedMotion,
      setReducedMotion,
      refresh,
      applyWallet,
      loginAs,
      retryAuth: bootstrap,
      logout,
      claimDailyBonus,
      toasts,
      toast,
      dismissToast,
      isDemoAccount: status === 'ready' && !getInitData(),
    }),
    [
      status,
      me,
      authError,
      busy,
      reducedMotion,
      setReducedMotion,
      refresh,
      applyWallet,
      loginAs,
      bootstrap,
      logout,
      claimDailyBonus,
      toasts,
      toast,
      dismissToast,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>{children}</MotionConfig>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp должен использоваться внутри AppProvider');
  return context;
}
