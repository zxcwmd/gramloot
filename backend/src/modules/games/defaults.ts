import type { RocketConfig, SlotsConfig, SlotsSymbol, UpgradeConfig } from '../../types.js';

export const DEFAULT_SLOTS: SlotsConfig = {
  enabled: true,
  minBet: 50,
  maxBet: 5000,
  rules:
    'Три одинаковых символа — выплата по таблице. Два одинаковых символа дают частичную выплату. Результат каждого вращения определяется сервером.',
  symbols: [
    { id: 'seven', label: '7', icon: '7️⃣', weight: 2, chance: 2, payoutThree: 1900, payoutTwo: 15 },
    { id: 'diamond', label: 'Diamond', icon: '💎', weight: 4, chance: 4, payoutThree: 490, payoutTwo: 9.5 },
    { id: 'crown', label: 'Crown', icon: '👑', weight: 7, chance: 7, payoutThree: 138, payoutTwo: 3.6 },
    { id: 'rocket', label: 'Rocket', icon: '🚀', weight: 10, chance: 10, payoutThree: 69, payoutTwo: 2.3 },
    { id: 'star', label: 'Star', icon: '⭐', weight: 13, chance: 13, payoutThree: 34, payoutTwo: 1.4 },
    { id: 'coin', label: 'Coin', icon: '🪙', weight: 16, chance: 16, payoutThree: 18, payoutTwo: 0.9 },
    { id: 'clover', label: 'Clover', icon: '🍀', weight: 20, chance: 20, payoutThree: 11, payoutTwo: 0.55 },
    { id: 'cherry', label: 'Cherry', icon: '🍒', weight: 28, chance: 28, payoutThree: 5.5, payoutTwo: 0.32 },
  ],
};

export const DEFAULT_UPGRADES: UpgradeConfig = {
  enabled: true,
  edgePercent: 6,
  minChancePercent: 1,
  maxChancePercent: 95,
  rules:
    'Шанс = (стоимость исходного предмета / стоимость целевого) × (100% − 6% комиссии). Итоговый шанс ограничен диапазоном 1%–95%, рассчитывается и проверяется на сервере.',
};

export const DEFAULT_ROCKET: RocketConfig = {
  enabled: true,
  minBet: 100,
  maxBet: 10000,
  growthPerSecond: 0.077,
  houseEdgePercent: 3,
  waitingSeconds: 8,
  cooldownSeconds: 4,
  maxMultiplier: 100,
  rules:
    'Множитель растёт по кривой e^(0.077·t). Точка падения определяется сервером в момент старта раунда. Забрать награду можно до падения: выплата = ставка × текущий множитель.',
};

export type GameConfigKey = 'slots' | 'upgrades' | 'rocket' | 'cases';

export const DEFAULT_CASES = {
  enabled: true,
  rules: 'Содержимое и шансы кейсов публикуются в интерфейсе до открытия.',
};

export const DEFAULT_CONFIGS = {
  slots: DEFAULT_SLOTS,
  upgrades: DEFAULT_UPGRADES,
  rocket: DEFAULT_ROCKET,
  cases: DEFAULT_CASES,
} as const;

export function withChances(symbols: SlotsSymbol[]): SlotsSymbol[] {
  const total = symbols.reduce((sum, symbol) => sum + Math.max(1, symbol.weight), 0);
  return symbols.map((symbol) => ({
    ...symbol,
    chance: Number(((Math.max(1, symbol.weight) / total) * 100).toFixed(2)),
  }));
}

export function rocketMultiplierAt(config: RocketConfig, elapsedMs: number): number {
  const seconds = Math.max(0, elapsedMs) / 1000;
  return Math.min(config.maxMultiplier, Math.exp(config.growthPerSecond * seconds));
}
