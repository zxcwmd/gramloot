import { STARTER_BALANCE } from './data';
import type { GameKind, SaveData } from './types';
import { dateKey } from './format';

const KEY = 'gramloot-save-v1';

function emptyStats(): SaveData['stats'] {
  const zero = () => ({ plays: 0, wins: 0, totalBet: 0, totalWon: 0, biggestWin: 0 });
  const kinds: GameKind[] = ['slots', 'cases', 'upgrade', 'rocket'];
  return Object.fromEntries(kinds.map((k) => [k, zero()])) as SaveData['stats'];
}

export function defaultSave(): SaveData {
  return {
    version: 1,
    balance: STARTER_BALANCE,
    inventory: [],
    history: [],
    stats: emptyStats(),
    achievementsClaimed: [],
    claimedTasks: [],
    claimedPromos: [],
    daily: { lastClaimDate: null, streak: 0, lastClaimAt: 0 },
    claimedReferralMilestones: [],
    referralShares: 0,
    settings: { sound: true, haptics: true, theme: 'auto' },
    starterGranted: false,
    createdAt: Date.now(),
    lastSeenAt: Date.now(),
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = defaultSave();
    const merged: SaveData = {
      ...base,
      ...parsed,
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
      daily: { ...base.daily, ...(parsed.daily ?? {}) },
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      achievementsClaimed: Array.isArray(parsed.achievementsClaimed) ? parsed.achievementsClaimed : [],
      claimedTasks: Array.isArray(parsed.claimedTasks) ? parsed.claimedTasks : [],
      claimedPromos: Array.isArray(parsed.claimedPromos) ? parsed.claimedPromos : [],
      claimedReferralMilestones: Array.isArray(parsed.claimedReferralMilestones) ? parsed.claimedReferralMilestones : [],
    };
    // серия ежедневного бонуса сгорает, если пропустили день
    if (merged.daily.lastClaimDate && merged.daily.lastClaimDate !== dateKey()) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      if (merged.daily.lastClaimDate !== dateKey(yesterday)) {
        merged.daily = { ...merged.daily, streak: 0 };
      }
    }
    return merged;
  } catch {
    return defaultSave();
  }
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // хранилище недоступно — игра продолжит работу в памяти
  }
}
