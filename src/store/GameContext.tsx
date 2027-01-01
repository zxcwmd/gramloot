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
import { loadSave, persistSave, defaultSave } from '../lib/storage';
import { ITEM_BY_ID } from '../lib/data';
import { uid } from '../lib/format';
import { haptic } from '../lib/telegram';
import { sfx } from '../lib/sound';
import type { ItemTemplate, OwnedItem, RoundRecord, SaveData, Settings } from '../lib/types';

export type Page =
  | 'home'
  | 'slots'
  | 'cases'
  | 'upgrades'
  | 'rocket'
  | 'bonuses'
  | 'referrals'
  | 'profile'
  | 'settings'
  | 'admin';

export interface Toast {
  id: string;
  title: string;
  text?: string;
  kind: 'win' | 'lose' | 'info' | 'coin';
}

interface GameApi {
  save: SaveData;
  page: Page;
  go: (p: Page) => void;
  toasts: Toast[];
  pushToast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;

  balance: number;
  addBalance: (amount: number, reason?: string) => void;
  /** списать, если хватает; возвращает false если не хватает */
  spend: (amount: number) => boolean;
  canAfford: (amount: number) => boolean;

  inventory: OwnedItem[];
  addItem: (itemId: string, source: string, template?: ItemTemplate) => OwnedItem;
  removeItem: (uidItem: string) => void;
  sellItem: (uidItem: string) => void;
  grantStarterItem: () => void;

  recordRound: (r: Omit<RoundRecord, 'id' | 'at'>) => void;

  claimDaily: () => number | null;
  claimPromo: (code: string, amount: number) => boolean;
  claimTask: (taskId: string) => boolean;
  claimReferralMilestone: (count: number) => boolean;
  addReferralShare: () => void;

  updateSettings: (patch: Partial<Settings>) => void;
  resetProgress: () => void;
  exportSave: () => string;
}

const Ctx = createContext<GameApi | null>(null);

export function useGame(): GameApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useGame вне GameProvider');
  return ctx;
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [page, setPage] = useState<Page>('home');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const saveRef = useRef(save);
  saveRef.current = save;

  // persist при каждом изменении
  useEffect(() => {
    persistSave(save);
  }, [save]);

  const pushToast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = uid();
    setToasts((prev) => [...prev.slice(-2), { ...t, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const go = useCallback(
    (p: Page) => {
      setPage(p);
      const s = saveRef.current.settings;
      haptic('click', s.haptics);
      sfx.click(s.sound);
      window.scrollTo({ top: 0 });
    },
    [],
  );

  const mutate = useCallback((fn: (draft: SaveData) => SaveData) => {
    setSave((prev) => fn(prev));
  }, []);

  const canAfford = useCallback(
    (amount: number) => saveRef.current.balance >= amount,
    [],
  );

  const spend = useCallback(
    (amount: number): boolean => {
      if (saveRef.current.balance < amount) return false;
      mutate((s) => ({ ...s, balance: Math.max(0, s.balance - amount) }));
      return true;
    },
    [mutate],
  );

  const addBalance = useCallback(
    (amount: number, _reason?: string) => {
      void _reason;
      mutate((s) => ({ ...s, balance: Math.max(0, s.balance + amount) }));
    },
    [mutate],
  );

  const addItem = useCallback(
    (itemId: string, source: string, template?: ItemTemplate): OwnedItem => {
      const owned: OwnedItem = {
        uid: uid(),
        itemId,
        obtainedAt: Date.now(),
        source,
        template: template ?? ITEM_BY_ID[itemId],
      };
      mutate((s) => ({ ...s, inventory: [owned, ...s.inventory].slice(0, 200) }));
      return owned;
    },
    [mutate],
  );

  const removeItem = useCallback(
    (uidItem: string) => {
      mutate((s) => ({ ...s, inventory: s.inventory.filter((i) => i.uid !== uidItem) }));
    },
    [mutate],
  );

  const sellItem = useCallback(
    (uidItem: string) => {
      const s = saveRef.current;
      const found = s.inventory.find((i) => i.uid === uidItem);
      if (!found) return;
      const tmpl = found.template ?? ITEM_BY_ID[found.itemId];
      if (!tmpl) return;
      mutate((prev) => ({
        ...prev,
        balance: prev.balance + tmpl.value,
        inventory: prev.inventory.filter((i) => i.uid !== uidItem),
      }));
      pushToast({ title: 'Предмет продан', text: `+${tmpl.value.toLocaleString('ru-RU')} монет за «${tmpl.name}»`, kind: 'coin' });
      sfx.coin(s.settings.sound);
      haptic('success', s.settings.haptics);
    },
    [mutate, pushToast],
  );

  const grantStarterItem = useCallback(() => {
    const s = saveRef.current;
    if (s.starterGranted) return;
    mutate((prev) => ({ ...prev, starterGranted: true }));
    addItem('mini-plane', 'Стартовый подарок');
    pushToast({ title: 'Стартовый предмет получен', text: '«Мини-самолётик» в инвентаре — попробуй апгрейд!', kind: 'info' });
  }, [addItem, mutate, pushToast]);

  const recordRound = useCallback(
    (r: Omit<RoundRecord, 'id' | 'at'>) => {
      const rec: RoundRecord = { ...r, id: uid(), at: Date.now() };
      mutate((s) => {
        const st = { ...s.stats[r.game], plays: s.stats[r.game].plays + 1 };
        if (r.win) st.wins += 1;
        st.totalBet += r.bet;
        st.totalWon += r.payout;
        if (r.payout > st.biggestWin) st.biggestWin = r.payout;
        return {
          ...s,
          stats: { ...s.stats, [r.game]: st },
          history: [rec, ...s.history].slice(0, 120),
        };
      });
    },
    [mutate],
  );

  const claimDaily = useCallback((): number | null => {
    const s = saveRef.current;
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    if (s.daily.lastClaimDate === todayKey) return null;
    // следующая серия
    const streak =
      s.daily.streak >= 7 ? 1 : Math.min(7, s.daily.streak + 1);
    const table = [500, 650, 800, 1000, 1250, 1500, 2500];
    const amount = table[streak - 1];
    mutate((prev) => ({
      ...prev,
      balance: prev.balance + amount,
      daily: { lastClaimDate: todayKey, streak, lastClaimAt: Date.now() },
    }));
    return amount;
  }, [mutate]);

  const claimPromo = useCallback(
    (code: string, amount: number): boolean => {
      const s = saveRef.current;
      if (s.claimedPromos.includes(code)) return false;
      mutate((prev) => ({
        ...prev,
        balance: prev.balance + amount,
        claimedPromos: [...prev.claimedPromos, code],
      }));
      return true;
    },
    [mutate],
  );

  const claimTask = useCallback(
    (taskId: string): boolean => {
      const s = saveRef.current;
      if (s.claimedTasks.includes(taskId)) return false;
      mutate((prev) => ({ ...prev, claimedTasks: [...prev.claimedTasks, taskId] }));
      return true;
    },
    [mutate],
  );

  const claimReferralMilestone = useCallback(
    (count: number): boolean => {
      const s = saveRef.current;
      if (s.claimedReferralMilestones.includes(count)) return false;
      mutate((prev) => ({
        ...prev,
        claimedReferralMilestones: [...prev.claimedReferralMilestones, count],
      }));
      return true;
    },
    [mutate],
  );

  const addReferralShare = useCallback(() => {
    mutate((s) => ({ ...s, referralShares: s.referralShares + 1 }));
  }, [mutate]);

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      mutate((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
    },
    [mutate],
  );

  const resetProgress = useCallback(() => {
    const fresh = defaultSave();
    fresh.settings = saveRef.current.settings;
    setSave(fresh);
    setPage('home');
  }, []);

  const exportSave = useCallback(() => JSON.stringify(saveRef.current, null, 2), []);

  const api: GameApi = useMemo(
    () => ({
      save,
      page,
      go,
      toasts,
      pushToast,
      dismissToast,
      balance: save.balance,
      addBalance,
      spend,
      canAfford,
      inventory: save.inventory,
      addItem,
      removeItem,
      sellItem,
      grantStarterItem,
      recordRound,
      claimDaily,
      claimPromo,
      claimTask,
      claimReferralMilestone,
      addReferralShare,
      updateSettings,
      resetProgress,
      exportSave,
    }),
    [
      save, page, go, toasts, pushToast, dismissToast, addBalance, spend, canAfford,
      addItem, removeItem, sellItem, grantStarterItem, recordRound, claimDaily,
      claimPromo, claimTask, claimReferralMilestone, addReferralShare,
      updateSettings, resetProgress, exportSave,
    ],
  );

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
