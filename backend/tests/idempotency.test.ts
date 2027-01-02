import { beforeAll, describe, expect, it } from 'vitest';

const DEMO_USER = 'usr_demo';

beforeAll(async () => {
  const { applySchema } = await import('../src/db/schema.js');
  const { seedDatabase } = await import('../src/db/seed.js');
  applySchema();
  await seedDatabase();
});

describe('кейсы: идемпотентность', () => {
  it('повторный запрос с тем же ключом не списывает монеты и не выдаёт второй предмет', async () => {
    const { openCase } = await import('../src/modules/cases.js');
    const { getBalance } = await import('../src/modules/economy.js');
    const { get } = await import('../src/db/database.js');

    const before = getBalance(DEMO_USER);
    const key = `test-case-${Date.now()}`;

    const first = openCase(DEMO_USER, 'starter', key);
    const afterFirst = getBalance(DEMO_USER);
    const inventoryAfterFirst = Number(
      get<{ count: number }>('SELECT COUNT(*) AS count FROM user_items WHERE user_id = ?', DEMO_USER)!.count,
    );

    const second = openCase(DEMO_USER, 'starter', key);
    const afterSecond = getBalance(DEMO_USER);
    const inventoryAfterSecond = Number(
      get<{ count: number }>('SELECT COUNT(*) AS count FROM user_items WHERE user_id = ?', DEMO_USER)!.count,
    );

    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(second.roundId).toBe(first.roundId);
    expect(first.item.id).toBe(second.item.id);
    expect(afterFirst.coins).toBeLessThan(before.coins);
    expect(afterSecond.coins).toBe(afterFirst.coins);
    expect(inventoryAfterSecond).toBe(inventoryAfterFirst);
  });

  it('вероятности кейса нормированы в 100%', async () => {
    const { getCaseContents } = await import('../src/modules/cases.js');
    const contents = getCaseContents('case_starter');
    expect(contents.length).toBeGreaterThan(0);
    const total = contents.reduce((sum, entry) => sum + entry.chance, 0);
    expect(total).toBeCloseTo(100, 1);
  });
});

describe('платежи: идемпотентное начисление', () => {
  it('повторный demo-complete не дублирует Gram', async () => {
    const { createPayment, demoCompletePayment } = await import('../src/modules/payments.js');
    const { getBalance } = await import('../src/modules/economy.js');

    const { payment } = await createPayment(DEMO_USER, 'gram-1000');
    const before = getBalance(DEMO_USER).gram;

    const first = demoCompletePayment(DEMO_USER, payment.id);
    const second = demoCompletePayment(DEMO_USER, payment.id);
    const after = getBalance(DEMO_USER).gram;

    expect(first.alreadyProcessed).toBe(false);
    expect(second.alreadyProcessed).toBe(true);
    expect(after).toBe(before + first.gram);
    expect(second.balance).toBe(first.balance);
  });

  it('покупка Gram не увеличивает игровые монеты', async () => {
    const { createPayment, demoCompletePayment } = await import('../src/modules/payments.js');
    const { getBalance } = await import('../src/modules/economy.js');

    const { payment } = await createPayment(DEMO_USER, 'gram-5000');
    const before = getBalance(DEMO_USER).coins;
    demoCompletePayment(DEMO_USER, payment.id);
    expect(getBalance(DEMO_USER).coins).toBe(before);
  });
});

describe('игры: серверная валидация ставок', () => {
  it('отклоняет ставку выше максимальной', async () => {
    const { spinSlots } = await import('../src/modules/slots.js');
    const { DEFAULT_SLOTS } = await import('../src/modules/games/defaults.js');
    expect(() => spinSlots(DEMO_USER, DEFAULT_SLOTS.maxBet + 1, `test-bet-${Date.now()}`)).toThrowError();
  });

  it('не списывает монеты при отклонённой ставке', async () => {
    const { spinSlots } = await import('../src/modules/slots.js');
    const { getBalance } = await import('../src/modules/economy.js');
    const { DEFAULT_SLOTS } = await import('../src/modules/games/defaults.js');
    const before = getBalance(DEMO_USER).coins;
    try {
      spinSlots(DEMO_USER, DEFAULT_SLOTS.maxBet + 500, `test-bet-b-${Date.now()}`);
    } catch {
      // ожидаемо
    }
    expect(getBalance(DEMO_USER).coins).toBe(before);
  });
});
