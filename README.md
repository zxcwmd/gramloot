# GramLOOT — Telegram Mini App

Развлекательная игровая платформа с виртуальными монетами: слоты, кейсы, апгрейды и ракетка.
Только виртуальная валюта — без реальных денег, ставок, вывода средств и обмена.

## Возможности

- **Главная** — баннер GramLOOT, ежедневный бонус, карточки четырёх игр, история крупных выигрышей
- **Слоты** — анимированные барабаны (3 барабана, 8 символов), выбор ставки, таблица выплат (×100 за три семёрки, ×2 за пару), история раундов
- **Кейсы** — каталог из 6 кейсов разных уровней редкости, просмотр содержимого, анимированная рулетка открытия, инвентарь предметов, продажа предметов за монеты
- **Апгрейды** — предмет из инвентаря → целевой предмет, отображаемая вероятность успеха, круговая SVG-анимация результата, история
- **Ракетка** — анимированная ракета на canvas-графике, растущий множитель ×, автовывод, лента игроков раунда, история крашей и ваших результатов
- **Бонусы** — ежедневный бонус с серией до 7 дней, промокоды (`WELCOME1000`, `LOOT500`, `GRAM777`, `ROCKET250`), задания за монеты
- **Рефералы** — персональная ссылка, копирование/шаринг в Telegram, награды за приглашения, топ рефереров
- **Профиль** — аватар и username из Telegram, баланс, инвентарь с фильтром по редкости, статистика по каждой игре, 8 достижений
- **Настройки** — звук (WebAudio), тактильная отдача Telegram HapticFeedback, тема (как в Telegram / тёмная / светлая), экспорт и сброс прогресса

Прогресс сохраняется в localStorage и переживает перезагрузку. Снаружи Telegram приложение работает в демо-режиме с профилем `@zxcuser`; внутри Telegram автоматически подхватывает пользователя, фото, тему и haptics через Telegram Mini Apps SDK (`@telegram-apps/sdk-react`) и WebApp API.

## Дизайн

- Фон `#0B111B`, панели `#141D2B`, акценты `#229ED9` / `#2AABEE`
- Объёмные градиентные иконки предметов с редкостью (common → mythic), голубое свечение, звёздный фон
- Боковое меню на десктопе, нижняя навигация на телефоне
- Плавные переходы страниц и анимации на Framer Motion
- Поддержка светлой и тёмной темы Telegram через CSS-переменные

## Технологии

React 18 + TypeScript, Vite 5, Tailwind CSS 3, Framer Motion, Lucide, Telegram Mini Apps SDK.

## Запуск

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # продакшн-сборка в dist/
npm run preview
```

## Интеграция Telegram NFT API (коллекционные подарки)

GramLOOT умеет автоматически получать из официального MTProto API Telegram каталог
коллекционных подарков, скачивать **оригинальные документы моделей** (поле `document`
атрибута `starGiftAttributeModel`), создавать из них статические WebP-превью и
использовать их в кейсах и апгрейдере. Случайные или чужие картинки не используются:
если модель не скачана, предмет показывается фирменной градиентной карточкой GramLOOT,
а интерфейс честно помечает каталог как «ранее сохранённый».

### Что умеет backend (`server/`)

- **MTProto-клиент** на TeleProto (поддерживаемый форк GramJS, слой Telegram 239):
  `payments.getStarGifts` (каталог базовых подарков) →
  `payments.getStarGiftUpgradeAttributes` (модели, фоны, узоры и их редкость в permille) →
  скачивание документов; `payments.getUniqueStarGift` — конкретный подарок по ссылке `t.me/nft/<slug>`.
- **Gift Asset Loader**: определяет формат по сигнатуре (WebP/PNG/JPEG/GIF/WebM/MP4/TGS),
  сохраняет прозрачность, делает статичные WebP-превью через sharp (первый кадр для
  анимированного WebP), анимированные модели — как `animation.webm/mp4`, TGS (Lottie)
  сохраняет оригиналом + распакованным JSON с честной пометкой о необходимости рендера.
  Уже скачанные файлы повторно не загружаются; каталог обновляется при ре-синке.
- **База каталога**: поля `id, giftId` (строкой, без потери точности long), `slug, name,
  modelName, imageUrl, animationUrl, rarity, rarityPermille, background, pattern,
  sourceUrl, edition, updatedAt`. SQLite для разработки (встроенный `node:sqlite`),
  PostgreSQL для production (`DATABASE_URL`) — один и тот же слой репозитория.
- **Структура ассетов**:
  `assets/gifts/<collection>/<slug>/model.webp`, `animation.webm`, `metadata.json`.
  Раньше сохранённый каталог лежит в `assets/catalog.json` и подмешивается в пустую базу.
- **Безопасность**: все MTProto-вызовы — только на сервере; ключи и сессия не попадают
  во frontend. Проверка `initData` — `POST /api/auth/verify-init-data` (HMAC по схеме
  Telegram). Rate limiting на ручках, обработка `FLOOD_WAIT` с ожиданием и повтором,
  временные ошибки — с экспоненциальным бэкоффом. Журнал ошибок синхронизации.
- **Админ-панель** (страница «Админка NFT» в приложении, доступ по `ADMIN_TOKEN`):
  синхронизация каталога, статистика и ошибки загрузки, перезагрузка ассетов,
  ручное добавление по ссылке `t.me/nft/…`, настройка коллекций каждого кейса.

Предметы GramLOOT остаются **виртуальными копиями** для игровой симуляции за монеты:
настоящие NFT не продаются, не выводятся и не передаются.

### Настройка (пошагово)

1. Получите `api_id` и `api_hash`: https://my.telegram.org → «API development tools».
2. Подготовьте окружение сервера:

   ```bash
   cp server/.env.example server/.env   # или .env.example в корне
   ```

   И заполните как минимум: `ADMIN_TOKEN=<длинный секрет>`,
   `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, `TELEGRAM_BOT_TOKEN` (токен бота от
   @BotFather — только для проверки initData).
3. Авторизуйте MTProto-сессию (интерактивный логин: телефон → код → 2FA):

   ```bash
   npm --prefix server run telegram:login
   ```

   Команда запишет сессию в `server/.telegram-session` (файл уже в `.gitignore`).
   В `server/.env` укажите `TELEGRAM_SESSION_FILE=.telegram-session`
   (или вставьте строку из файла в `TELEGRAM_SESSION=`).
4. Установите зависимости и запустите backend:

   ```bash
   npm install --prefix server
   npm run server:build   # или сразу dev-режим:
   npm run server:dev     # API на http://localhost:8787, SQLite в assets/gramloot.sqlite
   ```

   Для production-сборки: `npm run server:build && npm run server:start`;
   для PostgreSQL задайте `DATABASE_URL=postgres://...` в `server/.env`.
5. Запустите frontend (в dev-режиме Vite проксирует `/api` и `/assets` на порт 8787):

   ```bash
   npm run dev            # http://localhost:5173
   ```

6. Откройте в приложении «Админка NFT», введите `ADMIN_TOKEN`, нажмите
   «Синхронизировать». Модели скачаются в `assets/gifts/…`, и кейсы/апгрейдер
   начнут показывать оригинальные изображения без фона на карточках GramLOOT.
   Если API недоступно, интерфейс покажет понятную ошибку и продолжит работать
   на ранее сохранённом каталоге.

Эндпоинты: `GET /api/health`, `GET /api/catalog` (поиск/фильтры/сортировка),
`GET /api/catalog/:slug`, `GET /api/cases/config`,
админские — `POST /api/admin/sync`, `GET /api/admin/status`,
`GET /api/admin/errors`, `POST /api/admin/gifts/manual`,
`POST /api/admin/gifts/:id/retry-assets`, `PUT /api/admin/cases/config`.

## Подключение к Telegram

1. Задеплойте собранное приложение (`dist/`) на любой HTTPS-хостинг.
2. В @BotFather выполните `/newbot`, затем `/newapp` и укажите URL приложения.
3. Откройте приложение из бота — имя, аватар, тема и haptics подхватятся автоматически.
