#!/usr/bin/env node
/**
 * Сквозной smoke-тест API GramLOOT.
 * Запускает сценарии пользователя и администратора против работающего сервера.
 *
 *   node scripts/smoke-test.mjs [baseUrl]
 */
const BASE = process.argv[2] || process.env.SMOKE_BASE || 'http://127.0.0.1:3001';

let failures = 0;
let checks = 0;

function ok(name, condition, details) {
  checks += 1;
  if (condition) {
    console.log(`  ✓ ${name}`);
  } else {
    failures += 1;
    console.error(`  ✗ ${name}`, details ? JSON.stringify(details).slice(0, 400) : '');
  }
}

async function call(path, { method = 'GET', token, body, headers = {} } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: response.status, json, headers: response.headers };
}

const uuid = () => `smoke-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;

async function main() {
  console.log(`\nGramLOOT smoke test → ${BASE}\n`);

  const health = await call('/api/health');
  ok('health отвечает ok', health.status === 200 && health.json?.status === 'ok', health.json);

  const meta = await call('/api/meta');
  ok('meta доступен без авторизации', meta.status === 200 && meta.json?.app === 'GramLOOT');

  const auth = await call('/api/auth/dev', { method: 'POST', body: { kind: 'player' } });
  ok('dev-авторизация игрока', auth.status === 200 && Boolean(auth.json?.token), auth.json);
  const token = auth.json?.token;
  if (!token) throw new Error('Нет токена игрока');

  const adminAuth = await call('/api/auth/dev', { method: 'POST', body: { kind: 'admin' } });
  ok('dev-авторизация администратора', adminAuth.status === 200 && Boolean(adminAuth.json?.token), adminAuth.json);
  const adminToken = adminAuth.json?.token;

  const me = await call('/api/me', { token });
  ok('профиль игрока', me.status === 200 && typeof me.json?.wallet?.coins === 'number', me.json);
  ok('isAdmin=false у игрока', me.json?.user?.isAdmin === false);

  const forbidden = await call('/api/admin/overview', { token });
  ok('админ-панель закрыта для игрока (403)', forbidden.status === 403, forbidden.json);

  const overview = await call('/api/admin/overview', { token: adminToken });
  ok('админ-панель доступна администратору', overview.status === 200 && Boolean(overview.json?.overview), overview.json);

  const cases = await call('/api/cases');
  ok('список кейсов', cases.status === 200 && cases.json?.cases?.length > 0, cases.json);
  const caseId = cases.json?.cases?.[0]?.id;

  const caseDetail = await call(`/api/cases/${caseId}`);
  ok('содержимое кейса с вероятностями', caseDetail.status === 200 && caseDetail.json?.case?.contents?.length > 0);
  const chanceSum = caseDetail.json?.case?.contents?.reduce((sum, entry) => sum + entry.chance, 0) ?? 0;
  ok('сумма шансов кейса ≈ 100%', Math.abs(chanceSum - 100) < 0.5, { chanceSum });

  const balancesBefore = (await call('/api/me', { token })).json?.wallet;
  const openKey = uuid();
  const opened = await call(`/api/cases/${caseId}/open`, { method: 'POST', token, body: { idempotencyKey: openKey } });
  ok('открытие кейса', opened.status === 200 && Boolean(opened.json?.item), opened.json);
  ok('рулетка содержит 44 предмета', opened.json?.strip?.length === 44);
  ok('цена кейса списана', opened.json?.balance === balancesBefore.coins - opened.json?.price, {
    before: balancesBefore.coins,
    after: opened.json?.balance,
    price: opened.json?.price,
  });

  const replay = await call(`/api/cases/${caseId}/open`, { method: 'POST', token, body: { idempotencyKey: openKey } });
  ok('повторный запрос идемпотентен', replay.status === 200 && replay.json?.replayed === true && replay.json?.roundId === openKey);
  const afterReplay = (await call('/api/me', { token })).json?.wallet?.coins;
  ok('повтор не списал монеты', afterReplay === opened.json?.balance, { afterReplay, expected: opened.json?.balance });

  const inventory = await call('/api/me/inventory?sort=date_desc', { token });
  ok('инвентарь содержит предмет', inventory.status === 200 && inventory.json?.entries?.length > 0);
  const ownedEntry = inventory.json?.entries?.[0];

  const slots = await call('/api/games/slots', { token });
  ok('конфигурация слотов', slots.status === 200 && slots.json?.config?.symbols?.length >= 3);
  const minBet = slots.json?.config?.minBet ?? 50;
  const spin = await call('/api/games/slots/spin', {
    method: 'POST',
    token,
    body: { bet: Math.max(minBet, 50), idempotencyKey: uuid() },
  });
  ok('вращение слотов', spin.status === 200 && spin.json?.symbols?.length === 3, spin.json);
  ok('сервер вернул множитель', typeof spin.json?.multiplier === 'number');

  const slotsReplayKey = uuid();
  const spin1 = await call('/api/games/slots/spin', { method: 'POST', token, body: { bet: minBet, idempotencyKey: slotsReplayKey } });
  const spin2 = await call('/api/games/slots/spin', { method: 'POST', token, body: { bet: minBet, idempotencyKey: slotsReplayKey } });
  ok('слоты идемпотентны', spin2.json?.replayed === true && spin2.json?.roundId === spin1.json?.roundId);

  const tooBig = await call('/api/games/slots/spin', {
    method: 'POST',
    token,
    body: { bet: 10_000_000, idempotencyKey: uuid() },
  });
  ok('ставка вне лимита отклонена', tooBig.status === 400, tooBig.json);

  const upgradePreview = await call(`/api/games/upgrades/preview?inventoryId=${ownedEntry?.id}`, { token });
  ok('предпросмотр апгрейда', upgradePreview.status === 200 && upgradePreview.json?.targets?.length > 0);
  const target = upgradePreview.json?.targets?.[0];
  ok('шанс апгрейда в допустимом диапазоне', target?.chancePercent >= 1 && target?.chancePercent <= 95, target);

  if (target) {
    const attemptKey = uuid();
    const attempt = await call('/api/games/upgrades/attempt', {
      method: 'POST',
      token,
      body: { inventoryId: ownedEntry.id, targetItemId: target.item.id, idempotencyKey: attemptKey },
    });
    ok('попытка апгрейда', attempt.status === 200 && typeof attempt.json?.success === 'boolean', attempt.json);
    const attemptReplay = await call('/api/games/upgrades/attempt', {
      method: 'POST',
      token,
      body: { inventoryId: ownedEntry.id, targetItemId: target.item.id, idempotencyKey: attemptKey },
    });
    ok('апгрейд идемпотентен', attemptReplay.json?.replayed === true);
  }

  const rocketState = await call('/api/games/rocket/state', { token });
  ok('состояние ракетки', rocketState.status === 200 && ['waiting', 'running', 'crashed'].includes(rocketState.json?.status));
  ok('история раундов возвращается', Array.isArray(rocketState.json?.history));

  const rocketBet = await call('/api/games/rocket/bet', {
    method: 'POST',
    token,
    body: { amount: rocketState.json?.config?.minBet ?? 100, idempotencyKey: uuid() },
  });
  const waiting = rocketState.json?.status === 'waiting';
  ok(waiting ? 'ставка в ракетку принята' : 'ставка вне окна ожидания отклонена', waiting ? rocketBet.status === 200 : rocketBet.status === 409, rocketBet.json);

  if (waiting && rocketBet.status === 200) {
    const earlyCashout = await call('/api/games/rocket/cashout', { method: 'POST', token });
    ok('преждевременный вывод отклонён', earlyCashout.status === 409, earlyCashout.json);
  }

  const shop = await call('/api/shop', { token });
  ok('магазин открывается', shop.status === 200 && shop.json?.packages?.length > 0 && shop.json?.cosmetics?.length > 0, shop.json);

  const payment = await call('/api/shop/payments', { method: 'POST', token, body: { packageId: shop.json.packages[0].id } });
  ok('создание платежа', payment.status === 200 && Boolean(payment.json?.payment?.id), payment.json);

  if (payment.json?.mode === 'demo') {
    const paid = await call(`/api/shop/payments/${payment.json.payment.id}/demo-complete`, { method: 'POST', token });
    ok('демо-платёж начислен', paid.status === 200 && paid.json?.alreadyProcessed === false, paid.json);
    const paidAgain = await call(`/api/shop/payments/${payment.json.payment.id}/demo-complete`, { method: 'POST', token });
    ok('повторное начисление заблокировано', paidAgain.json?.alreadyProcessed === true, paidAgain.json);
    const gramAfter = (await call('/api/me', { token })).json?.wallet?.gram;
    ok('баланс Gram увеличился', gramAfter > 0, { gramAfter });

    const cosmetic = shop.json.cosmetics.find((entry) => !entry.owned);
    if (cosmetic) {
      const bought = await call(`/api/shop/cosmetics/${cosmetic.id}/buy`, { method: 'POST', token });
      ok('покупка косметики за Gram', bought.status === 200, bought.json);
      const equipped = await call('/api/me/equip', { method: 'POST', token, body: { kind: cosmetic.kind === 'badge' ? 'badge' : 'frame', cosmeticId: cosmetic.id } });
      ok('экипировка косметики', equipped.status === 200, equipped.json);
    }
  }

  const games = await call('/api/games');
  ok('конфигурации игр публикуются', games.status === 200 && Boolean(games.json?.configs?.slots?.symbols));

  const adminItems = await call('/api/admin/items', { token: adminToken });
  ok('админ видит каталог', adminItems.status === 200 && adminItems.json?.items?.length > 0);

  const created = await call('/api/admin/items', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Smoke Test Gift #777',
      collection: 'QA Vault',
      rarity: 'rare',
      valueCoins: 12345,
      imageUrl: '/art/items/toy-bear.svg',
      description: 'Создан smoke-тестом',
    },
  });
  ok('админ создаёт предмет', created.status === 201 && Boolean(created.json?.item?.id), created.json);
  ok('серийный номер удалён из названия', created.json?.item?.name === 'Smoke Test Gift', created.json?.item);

  if (created.json?.item?.id) {
    const patched = await call(`/api/admin/items/${created.json.item.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { valueCoins: 22222 },
    });
    ok('админ редактирует предмет', patched.status === 200 && patched.json?.item?.valueCoins === 22222);
    const hidden = await call(`/api/admin/items/${created.json.item.id}`, { method: 'DELETE', token: adminToken });
    ok('удаление/скрытие предмета', hidden.status === 200);
  }

  const gamesUpdate = await call('/api/admin/games/slots', {
    method: 'PUT',
    token: adminToken,
    body: {
      ...slots.json.config,
      minBet: 60,
    },
  });
  ok('админ меняет конфигурацию игры', gamesUpdate.status === 200 && gamesUpdate.json?.config?.minBet === 60, gamesUpdate.json);

  const users = await call('/api/admin/users', { token: adminToken });
  ok('админ видит пользователей', users.status === 200 && users.json?.users?.length > 0);
  const targetUser = users.json?.users?.find((user) => user.role === 'user');
  if (targetUser) {
    const detail = await call(`/api/admin/users/${targetUser.id}`, { token: adminToken });
    ok('детали пользователя', detail.status === 200 && Array.isArray(detail.json?.ledger));
    const adjust = await call(`/api/admin/users/${targetUser.id}/balance`, {
      method: 'POST',
      token: adminToken,
      body: { currency: 'coins', delta: 1000, reason: 'Smoke test начисление' },
    });
    ok('корректировка баланса админом', adjust.status === 200, adjust.json);
    const noReason = await call(`/api/admin/users/${targetUser.id}/balance`, {
      method: 'POST',
      token: adminToken,
      body: { currency: 'coins', delta: 1000, reason: '' },
    });
    ok('корректировка без причины отклонена', noReason.status === 400);
  }

  const audit = await call('/api/admin/audit', { token: adminToken });
  ok('журнал действий ведётся', audit.status === 200 && audit.json?.entries?.length > 0);

  const batches = await call('/api/admin/import/batches', { token: adminToken });
  ok('история импорта доступна', batches.status === 200 && Array.isArray(batches.json?.batches));

  const feed = await call('/api/admin/import/feed', { method: 'POST', token: adminToken });
  ok('импорт с Fragment не ломает приложение', [200, 502].includes(feed.status), { status: feed.status, message: feed.json?.message ?? feed.json?.error?.message });

  const importPreview = await call('/api/admin/import/preview', {
    method: 'POST',
    token: adminToken,
    body: {
      note: 'smoke',
      items: [
        {
          name: `Smoke Import Gift ${Date.now().toString(36).toUpperCase()}`,
          collection: 'Smoke Collection',
          rarity: 'epic',
          valueCoins: 25000,
          imageBase64:
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
          externalId: `smoke-${Date.now()}`,
        },
        { name: '', collection: 'Broken', rarity: 'rare', valueCoins: 500, imageBase64: 'data:text/plain;base64,AAAA' },
      ],
    },
  });
  ok('предпросмотр импорта', importPreview.status === 200 && importPreview.json?.rows?.length === 2, importPreview.json);
  ok('валидация импорта отклонила плохую строку', importPreview.json?.rows?.some((row) => row.status === 'invalid'));

  if (importPreview.json?.batchId) {
    const confirm = await call(`/api/admin/import/batches/${importPreview.json.batchId}/confirm`, {
      method: 'POST',
      token: adminToken,
    });
    ok('подтверждение импорта', confirm.status === 200 && confirm.json?.imported >= 1, confirm.json);
    const batchList = await call('/api/admin/import/batches', { token: adminToken });
    const batch = batchList.json?.batches?.find((entry) => entry.id === importPreview.json.batchId);
    ok('партия импорта отмечена подтверждённой', batch?.status === 'confirmed', batch);
  }

  const paymentsAdmin = await call('/api/admin/payments', { token: adminToken });
  ok('журнал платежей', paymentsAdmin.status === 200 && Array.isArray(paymentsAdmin.json?.payments));

  const redeemNoAuth = await call('/api/me/ledger');
  ok('защищённые маршруты требуют токен', redeemNoAuth.status === 401);

  console.log(`\n${failures === 0 ? '✅' : '❌'} Проверок: ${checks}, ошибок: ${failures}\n`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('\nSmoke test crashed:', error);
  process.exit(1);
});
