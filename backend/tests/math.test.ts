import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROCKET,
  DEFAULT_SLOTS,
  DEFAULT_UPGRADES,
  rocketMultiplierAt,
  withChances,
} from '../src/modules/games/defaults.js';
import { chancePercent } from '../src/modules/upgrades.js';

/** Independent RTP model used only by the test, matching the slot engine rules. */
function slotsRtp() {
  const symbols = DEFAULT_SLOTS.symbols;
  const total = symbols.reduce((sum, symbol) => sum + symbol.weight, 0);
  return symbols.reduce((rtp, symbol) => {
    const p = symbol.weight / total;
    return rtp + p ** 3 * symbol.payoutThree + 3 * p ** 2 * (1 - p) * symbol.payoutTwo;
  }, 0);
}

describe('слоты', () => {
  it('держит RTP в коридоре 88–95%', () => {
    const rtp = slotsRtp() * 100;
    expect(rtp).toBeGreaterThan(88);
    expect(rtp).toBeLessThan(95);
    expect(rtp).toBeCloseTo(91.96, 1);
  });

  it('частоты из утилиты withChances совпадают с долями весов и дают 100%', () => {
    const symbols = withChances(DEFAULT_SLOTS.symbols);
    const total = symbols.reduce((sum, symbol) => sum + symbol.chance, 0);
    expect(total).toBeCloseTo(100, 6);
    const weightSum = DEFAULT_SLOTS.symbols.reduce((sum, symbol) => sum + symbol.weight, 0);
    for (const symbol of symbols) {
      const declared = DEFAULT_SLOTS.symbols.find((entry) => entry.id === symbol.id)!;
      expect(symbol.chance).toBeCloseTo((declared.weight / weightSum) * 100, 6);
    }
  });

  it('чем реже символ, тем выше выплата за три в ряд', () => {
    const ordered = [...DEFAULT_SLOTS.symbols].sort((a, b) => a.weight - b.weight);
    for (let index = 1; index < ordered.length; index += 1) {
      expect(ordered[index].payoutThree).toBeLessThan(ordered[index - 1].payoutThree);
    }
  });
});

describe('апгрейды', () => {
  it('считает шанс по формуле (source / target) × (1 − комиссия)', () => {
    expect(chancePercent(1000, 1000, DEFAULT_UPGRADES)).toBeCloseTo(94, 2);
    expect(chancePercent(5000, 10000, DEFAULT_UPGRADES)).toBeCloseTo(47, 2);
  });

  it('ограничивает шанс диапазоном конфигурации', () => {
    expect(chancePercent(1, 1_000_000, DEFAULT_UPGRADES)).toBe(DEFAULT_UPGRADES.minChancePercent);
    expect(chancePercent(1_000_000, 1, DEFAULT_UPGRADES)).toBe(DEFAULT_UPGRADES.maxChancePercent);
  });

  it('не делит на ноль и не даёт шанс вне 0..100', () => {
    expect(chancePercent(0, 1000, DEFAULT_UPGRADES)).toBe(0);
    expect(chancePercent(1000, 0, DEFAULT_UPGRADES)).toBe(0);
    const chance = chancePercent(3000, 4000, DEFAULT_UPGRADES);
    expect(chance).toBeGreaterThan(0);
    expect(chance).toBeLessThanOrEqual(DEFAULT_UPGRADES.maxChancePercent);
  });
});

describe('ракетка', () => {
  it('начинается с множителя 1 и растёт монотонно', () => {
    expect(rocketMultiplierAt(DEFAULT_ROCKET, 0)).toBe(1);
    let previous = 0;
    for (let ms = 0; ms < 20_000; ms += 500) {
      const value = rocketMultiplierAt(DEFAULT_ROCKET, ms);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it('не превышает maxMultiplier', () => {
    expect(rocketMultiplierAt(DEFAULT_ROCKET, 60 * 60 * 1000)).toBeLessThanOrEqual(DEFAULT_ROCKET.maxMultiplier);
  });
});
