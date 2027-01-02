# GramLOOT — Telegram Mini App

Коллекционные подарки, виртуальные монеты и мини-игры внутри Telegram. Полностью самостоятельный проект:
React + TypeScript + Vite + Tailwind + Framer Motion на клиенте и Express + SQLite (`node:sqlite`) на сервере.
Сервер — единственный источник истины: балансы, инвентарь, раунды, платежи и импорт предметов проводятся только
через транзакции backend-а.

```
┌──────────────────────┐        HTTPS / initData        ┌───────────────────────┐
│ React Mini App       │ ─────────────────────────────► │ Express API           │
│ (Vite, Tailwind)     │ ◄───────────────────────────── │ SQLite + game engines │
└──────────────────────┘        JSON + SSE              └───────────────────────┘
          │                                                        ▲
          │ Telegram WebApp SDK                                    │ webhook
          ▼                                                        │
   Telegram Desktop / iOS / Android                        @BotFather bot + Stars
```

---

## 1. Быстрый старт

### Windows (одно нажатие)

Двойной клик по **`start.bat`**. Скрипт проверит Node.js, установит зависимости, создаст `.env` из `.env.example`,
инициализирует базу с начальными данными, запустит API и Vite и откроет `http://localhost:5173`.

### Любая ОС

```bash
npm install
cp .env.example .env     # Windows: copy .env.example .env
npm run seed             # создаёт backend/storage/gramloot.db и сид-данные
npm run dev              # API :3001 + Vite :5173
```

Открыть `http://localhost:5173`. На экране авторизации доступны кнопки демо-входа:
**игрок** (250 000 Gram-монет, 2 500 Gram) и **администратор** (владелец).

Требования: **Node.js ≥ 22.5** (используется встроенный модуль `node:sqlite`) и npm ≥ 10.

### Продакшн-сборка

```bash
npm run build            # dist/ (фронтенд) + backend/dist (API)
NODE_ENV=production npm start
```

В продакшн-режиме Express раздаёт собранный фронтенд с `dist/`, поэтому всё приложение живёт на одном порту.
Мини-приложение Telegram требует **HTTPS-домен**, поставьте перед ним nginx/Caddy с TLS.

---

## 2. Скрипты

| Команда | Что делает |
| --- | --- |
| `npm run dev` | API (tsx watch) + Vite одновременно |
| `npm run dev:api` / `npm run dev:web` | по отдельности |
| `npm run seed` | пересоздаёт `backend/storage/gramloot.db` и наполняет каталог/кейсы/конфиги |
| `npm run build` | сборка фронтенда и компиляция backend |
| `npm start` | запуск собранного сервера |
| `npm run typecheck` | `tsc --noEmit` для фронтенда и backend |
| `npm test` | vitest: математика игр, идемпотентность платежей и кейсов, валидация ставок (14 тестов) |
| `npm run test:ui` | UI-e2e в jsdom против запущенного `npm run dev` (3 сценария) |
| `node scripts/smoke-test.mjs` | 56 сквозных HTTP-проверок против запущенного API |
| `npm run art` | перегенерация SVG-арта предметов и кейсов в `public/art` |

Смоук-тест запускается при работающем API:

```bash
npm run dev:api
node scripts/smoke-test.mjs            # по умолчанию http://127.0.0.1:3001
node scripts/smoke-test.mjs http://127.0.0.1:3001
```

---

## 3. Конфигурация (`.env`)

Полный список — в [`.env.example`](./.env.example). Ключевые переменные:

| Переменная | Назначение |
| --- | --- |
| `PORT` | порт API (по умолчанию 3001) |
| `BOT_TOKEN` | токен бота из @BotFather; без него работает демо-авторизация и демо-платежи |
| `PUBLIC_URL` | публичный HTTPS-адрес Mini App (кнопка «Открыть GramLOOT» в ответе на `/start`) |
| `WEBHOOK_SECRET` | `secret_token` для `setWebhook`, проверяется по заголовку `X-Telegram-Bot-Api-Secret-Token` |
| `TELEGRAM_OWNER_ID` | Telegram ID владельца — полный доступ к админке |
| `ADMIN_TELEGRAM_IDS` | дополнительные админы через запятую |
| `ALLOW_DEV_AUTH` | локальный вход без Telegram; **выключите в продакшене** |
| `PAYMENTS_MODE` | `auto` / `stars` / `demo`; `auto` включает Stars только при наличии `BOT_TOKEN` |
| `GRAM_PER_STAR` | курс витрины: 100 Gram за 1 Star |
| `FRAGMENT_FEED_URL` | собственный JSON-фид импорта (см. раздел 7) |
| `FRAGMENT_ALLOWED_HOSTS`, `IMPORT_ALLOWED_HOSTS` | белые списки хостов для изображений и фида |
| `MAX_IMPORT_IMAGE_BYTES`, `MAX_IMPORT_ITEMS` | лимиты импорта (2 МБ, 200 строк) |
| `DB_PATH`, `UPLOADS_DIR` | пути к файлу базы и каталогу загруженных изображений |

Значения по умолчанию безопасны для локального запуска: демо-авторизация включена, платежи в демо-режиме,
внешний импорт выключен.

---

## 4. Структура проекта

```
backend/
  src/
    app.ts, index.ts, config.ts        bootstrap, CORS, статика, health
    http/
      routes-public.ts                 /api/auth, /api/me, игры, магазин, webhook
      routes-admin.ts                  /api/admin/* (проверка прав на сервере)
      rate-limit.ts                    простой in-memory лимитер по ключу
    modules/
      auth.ts, mappers.ts              initData → сессия, DTO
      economy.ts, inventory.ts         журнал транзакций, выдача предметов
      cases.ts, slots.ts, upgrades.ts, rocket.ts
      games/config.ts + defaults.ts    конфиги и вероятности, RTP
      payments.ts, shop.ts, catalog.ts касса XTR, идемпотентная выдача, каталог
      import.ts, admin.ts, audit.ts    импорт подарков, админ-операции, журнал
    db/
      database.ts, schema.ts           обёртка node:sqlite, схема
      seed.ts, seed-data.ts            начальные данные
    lib/
      telegram.ts                      Bot API: invoice link, pre_checkout, refund, /start
      crypto.ts, errors.ts
  tests/                               vitest: математика и идемпотентность
src/
  components/, pages/, games/{cases,slots,upgrades,rocket}/,
  inventory/, admin/, telegram/, services/, hooks/, state/, types/
public/art/{items,cases}/              SVG-арт предметов и кейсов
scripts/{generate-art.mjs,smoke-test.mjs}
start.bat                              запуск проекта на Windows
```

---

## 5. Экономика и математика

### Две валюты, никакого смешения

| | Gram-монеты (`coins`) | Gram (`gram`, покупка за Stars) |
| --- | --- | --- |
| Источник | стартовый бонус, ежедневный бонус, выигрыши | покупка пакета за Telegram Stars (XTR) |
| Трата | ставки, кейсы, апгрейды | **только косметика** (рамки, титулы, темы) |
| Вывод | невозможен | невозможен |
| Ставки/кейсы/апгрейды | да | **нет, запрещено архитектурно** |

Платный Gram никогда не участвует в случайных наградах: игровые движки работают исключительно с `coins`
(`changeBalance({ currency: 'coins' })`), а покупка Gram не увеличивает `coins` — это закреплено тестом
`backend/tests/idempotency.test.ts`. Реальные деньги не выводятся и не обмениваются на криптовалюту; TON и
крипто-платежи в проекте отсутствуют.

### Слоты

8 символов с весами; сервер выбирает три барабана независимо, три одинаковых — полная выплата, два — частичная.

| Символ | Вес | Шанс | ×3 | ×2 |
| --- | --- | --- | --- | --- |
| 7 | 2 | 2 % | 1900 | 15 |
| Diamond | 4 | 4 % | 490 | 9.5 |
| Crown | 7 | 7 % | 138 | 3.6 |
| Rocket | 10 | 10 % | 69 | 2.3 |
| Star | 13 | 13 % | 34 | 1.4 |
| Coin | 16 | 16 % | 18 | 0.9 |
| Clover | 20 | 20 % | 11 | 0.55 |
| Cherry | 28 | 28 % | 5.5 | 0.32 |

RTP = **91.96 %**, проверяется тестом `backend/tests/math.test.ts`. Веса и множители меняются в админке;
изменения применяются к новым раундам, уже начатые раунды используют зафиксированные правила.

### Кейсы

5 кейсов: starter 700, spark 2 600, neon 9 500, royal 32 000, cosmic 85 000 Gram-монет. Содержимое — предметы
с весами, шанс = вес / сумма весов, сумма всегда 100 %. Лента рулетки строит сервер (44 позиции), победитель
также выбирается на сервере.

### Апгрейды

```
chance = (стоимость исходного / стоимость целевого) × (100 % − комиссия 6 %), ограничение 1–95 %
```

Шанс пересчитывает и проверяет backend; клиент показывает те же значения из `/api/games/upgrades/preview`.
Неудача забирает исходный предмет, успех выдаёт целевой — обе операции в одной транзакции.

### Ракетка

Множитель растёт по `e^(k·t)` (`growthPerSecond`, по умолчанию 0.06), игра идёт волнами:
`waiting` (окно ставок) → `running` (живой график, кнопка «Забрать») → `crashed`. Точка краша определяется
сервером один раз на раунд с преимуществом заведения; клиент получает состояние по SSE `/api/games/rocket/stream`
и рисует собственную плавно растущую кривую с ракетой на конце линии. График не использует сторонние библиотеки.

### Ежедневный бонус

2 500 Gram-монет раз в 24 часа, начисление идемпотентно (уникальный ключ в журнале).

---

## 6. Telegram: авторизация, Mini App, платежи

### Авторизация

Клиент отправляет `initData` в заголовке `Authorization: tma <initData>`. Сервер:

1. убирает `hash`, собирает `key=value` пары и сортирует их;
2. считает `secret = HMAC_SHA256(key="WebAppData", msg=bot_token)`,
   `signature = HMAC_SHA256(key=secret, msg=data_check_string)`;
3. сравнивает подпись с `hash` за постоянное время, проверяет свежесть `auth_date`
   (`AUTH_MAX_AGE_SECONDS`, по умолчанию 24 ч) и парсит `user`;
4. создаёт серверную сессию (`sessions`, TTL `SESSION_TTL_DAYS`) и возвращает токен.

Источник: [Telegram Mini Apps — валидация init data](https://docs.telegram-mini-apps.com/platform/init-data).
Официальный `core.telegram.org` в момент разработки был недоступен из окружения (HTTP 403), поэтому алгоритм
сверялся по указанной документации и Bot API-справочникам; ничего не додумано «по памяти».

### Mini App в Telegram

1. Создайте бота у [@BotFather](https://t.me/BotFather), получите токен → `BOT_TOKEN`.
2. Разместите приложение на HTTPS-домене (`PUBLIC_URL`) и добавьте домен в
   *BotFather → Bot Settings → Menu Button / Configure Mini App*.
3. Установите вебхук:

```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -d "url=https://<ваш-домен>/api/telegram/webhook" \
  -d "secret_token=<WEBHOOK_SECRET>"
```

Вебхук обрабатывает `pre_checkout_query` (ответ в пределах 10 секунд), `successful_payment`,
`/start` (отвечает кнопкой `web_app`, открывающей приложение) и `/paysupport` (текст поддержки платежей).

Клиент использует `BackButton`, `MainButton`, `HapticFeedback`, `themeParams`, `viewportStableHeight` и
`expand()`; цвета темы берутся из Telegram с фолбэком на палитру GramLOOT. Есть режим уменьшенной анимации
(переключатель в профиле + учёт `prefers-reduced-motion`).

### Telegram Stars — покупка Gram

* Только Stars: `currency: "XTR"`, пустой `provider_token`, ровно один `LabeledPrice`, целые звёзды.
* Поток: сервер создаёт invoice link (`createInvoiceLink`) → клиент открывает `webApp.openInvoice(url)` →
  бот подтверждает `pre_checkout_query` → Gram начисляется **после** `successful_payment`.
* Идемпотентность: уникальный индекс по `telegram_payment_charge_id`; повторная доставка того же апдейта
  возвращает `alreadyProcessed: true` и не начисляет Gram второй раз.
* Возвраты: `refundStarPayment(user_id, telegram_payment_charge_id)`, доступны в админке
  (`POST /api/admin/payments/:id/refund`); факт возврата и списание Gram попадают в журнал.
* История покупок — вкладка «История» в магазине и в профиле.
* Ограничения Telegram: цифровые товары продаются только за Stars (не за фиат), цены целые,
  `invoice_payload` ≤ 128 байт, домен Mini App обязателен. `/paysupport` обязателен для бота с цифровыми товарами.
* Демо-режим: при отсутствии `BOT_TOKEN` доступен `POST /api/shop/payments/:id/demo-complete`, который
  проходит тот же путь идемпотентного начисления — удобно для проверки без реальных звёзд.

---

## 7. Импорт коллекционных подарков (Fragment)

**Честное ограничение:** у Fragment нет официального публичного API. Все «Fragment API» — это сторонняя
автоматизация под вашим аккаунтом (cookies/seed), что нарушает ToS. GramLOOT **не** парсит fragment.com,
не использует MTProto-сессии, seed-фразы и не обходит защиты.

Что реализовано:

1. **Разрешённый JSON-фид** (`FRAGMENT_FEED_URL`, `FRAGMENT_FEED_TOKEN`, `FRAGMENT_ALLOWED_HOSTS`,
   `IMPORT_ALLOWED_HOSTS`). Кнопка «Запросить фид» в админке создаёт **предпросмотр**, ничего не публикуя.
   Если фид не настроен — приходит понятное сообщение, приложение продолжает работать.
2. **Ручной импорт**: изображение + метаданные (название без серийного номера, коллекция, редкость,
   стоимость). Проверки на сервере: сигнатура PNG/WebP/JPEG, размер ≤ 2 МБ (`MAX_IMPORT_IMAGE_BYTES`),
   дедупликация по `externalId` и по имени+коллекции+стоимости, лимит строк `MAX_IMPORT_ITEMS`.
3. **Предпросмотр с подтверждением**: партия получает статус `preview`, администратор видит каждую строку
   (`valid` / `duplicate` / `invalid` с причиной) и нажимает «Подтвердить импорт» или «Отменить».
   Только подтверждение создаёт предметы в каталоге; повторное подтверждение невозможно.
4. Изображения кэшируются локально в `backend/storage/images` и раздаются с `/uploads`.

Партии импорта и все действия администратора записываются в `import_batches`, `import_items`, `admin_audit`.

---

## 8. Публичное API (кратко)

Все защищённые запросы — с `Authorization: Bearer <token>` (или `tma <initData>` в бою).

| Метод | Путь | Назначение |
| --- | --- | --- |
| POST | `/api/auth/session` | вход по initData |
| POST | `/api/auth/dev` | локальный вход (`player` / `admin`), только при `ALLOW_DEV_AUTH` |
| GET | `/api/me` | профиль, балансы, косметика |
| GET | `/api/me/ledger` | журнал операций (фильтр по валюте) |
| GET | `/api/me/inventory` | инвентарь (`search`, `rarity`, `sort`) |
| POST | `/api/me/daily-bonus` | ежедневный бонус |
| GET | `/api/me/rounds` | история раундов |
| GET | `/api/cases`, `/api/cases/:id` | кейсы и содержимое |
| POST | `/api/cases/:id/open` | открытие (`idempotencyKey` в теле) |
| GET | `/api/games/slots` | конфиг + вероятности |
| POST | `/api/games/slots/spin` | вращение |
| GET | `/api/games/upgrades/preview?inventoryId=` | цели и шансы |
| POST | `/api/games/upgrades/attempt` | попытка апгрейда |
| GET | `/api/games/rocket/state`, `/stream` (SSE) | состояние раунда |
| POST | `/api/games/rocket/bet`, `/cashout` | ставка и вывод |
| GET | `/api/shop` | пакеты Gram и косметика |
| POST | `/api/shop/payments` | создать счёт Stars |
| POST | `/api/shop/payments/:id/demo-complete` | демо-оплата |
| POST | `/api/shop/cosmetics/:id/buy` | покупка косметики за Gram |
| POST | `/api/telegram/webhook` | вебхук бота |

Админские маршруты `/api/admin/**`: обзор, предметы (`/upload`), кейсы и содержимое, конфиги игр,
пользователи (баланс только с причиной, роли, бан), платежи и возвраты, журнал, импорт (`preview`, `feed`,
`batches/:id/confirm|cancel`), интеграции. Права проверяются на каждом запросе (`role` из базы или
`TELEGRAM_OWNER_ID`), а не в интерфейсе.

---

## 9. Данные и схема

SQLite (`node:sqlite`, WAL, внешние ключи) — `backend/storage/gramloot.db`:

`users`, `sessions`, `items`, `user_items`, `cases`, `case_items`, `game_configs`, `rounds`, `ledger`,
`cosmetics`, `user_cosmetics`, `payments`, `import_batches`, `import_items`, `admin_audit`,
`rocket_rounds`, `rocket_bets`, `settings`.

Финансовые операции идут через `ledger` с уникальными индексами по `(user_id, type, ref_id)` и
`telegram_charge_id`, поэтому повторный запрос не может списать или начислить дважды.

Сиды: владелец `tg 900000001`, демо-игрок `tg 900000002` (`usr_demo`), 28 предметов, 5 кейсов,
конфиги всех четырёх режимов, пакеты Gram и косметика.

---

## 10. Что нужно настроить снаружи

| Возможность | Что требуется |
| --- | --- |
| Вход в Telegram | `BOT_TOKEN`, HTTPS-домен, домен Mini App в BotFather |
| Платежи Stars | `BOT_TOKEN`, `PAYMENTS_MODE=stars`, вебхук с `secret_token`, `/paysupport`, проверка цен |
| Кнопка в `/start` | `PUBLIC_URL` (иначе бот пришлёт только текст) |
| Реквизиты владельца | `TELEGRAM_OWNER_ID` = ваш numeric ID |
| Автоматический импорт | собственный JSON-фид (`FRAGMENT_FEED_URL` + токен); официального API Fragment нет |
| Деплой | Node 22.5+, HTTPS-прокси (nginx/Caddy), постоянный диск для `backend/storage` |

---

## 11. Проверки

* `npm run typecheck` — фронтенд и backend без ошибок.
* `npm run build` — прод-сборка (Vite + tsc).
* `npm test` — 14 тестов: RTP слотов, нормировка шансов, формула апгрейдов, рост ракеты,
  идемпотентность кейсов и платежей, изоляция платной валюты, отказ от недопустимых ставок.
* `npm run test:ui` — 3 UI-сценария в jsdom против живого API (`npm run dev` должен быть запущен):
  демо-вход, обход всех экранов, открытие кейса, все разделы админки, демо-оплата Stars.
  Отдельно проверено вручную в браузере: вращение слотов, апгрейд предмета, режим «Ракетка».
* `node scripts/smoke-test.mjs` — 56 HTTP-проверок: авторизация, балансы, инвентарь, все режимы,
  админ-панель, импорт, платежи, права, ошибки валидации.

---

## 12. Безопасность и ограничения

* Сервер считает результат игр, цены, шансы и балансы; клиент лишь отображает.
* Ставки ограничены `minBet`/`maxBet`, idempotency-ключи обязательны для игр и платежей.
* `ALLOW_DEV_AUTH=false` в продакшене — иначе доступен вход без Telegram.
* Токены бота и `WEBHOOK_SECRET` хранятся только на сервере; в репозиторий они не попадают.
* Проект — развлекательное приложение с виртуальной валютой: без вывода средств, без обмена на деньги и
  криптовалюту, без ставок на реальные деньги.
