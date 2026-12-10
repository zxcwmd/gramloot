# Запуск GramLoot как Telegram Mini App

Клиентская часть подготовлена к запуску внутри Telegram Web App:

- подключает официальный `telegram-web-app.js`;
- вызывает `ready()` и `expand()`, задаёт тёмные цвета заголовка и фона;
- использует Telegram BackButton на внутренних экранах и скрывает имитацию верхней панели в Telegram;
- использует HapticFeedback, если API доступен;
- показывает имя пользователя из `initDataUnsafe` только для приветствия. Это поле **не считается проверенной авторизацией**;
- учитывает safe-area и работает как обычная веб-страница, если Telegram API отсутствует.

## Как открыть в Telegram для проверки

1. Один раз включи GitHub Pages в репозитории: **Settings → Pages → Build and deployment → Source: GitHub Actions**. Затем открой **Actions** и перезапусти последний запуск `Deploy GramLoot to GitHub Pages` (первый запуск до включения Pages завершился ошибкой). Успешный workflow опубликует сайт на `https://zxcwmd.github.io/gramloot/`; дальнейшие push в `main` или `arena/**` запускают публикацию автоматически.
2. Создай своего тестового бота в `@BotFather` либо выбери уже существующего. В настройках бота подключи `https://zxcwmd.github.io/gramloot/` как **Main App** или **Menu Button Web App**. Telegram предлагает настроить это через `/setmenubutton` или **Bot Settings → Menu Button**; для основной кнопки профиля используй настройку Main Mini App.
3. Открой карточку бота и запусти Mini App через настроенную кнопку. Проверь главную страницу и переходы между четырьмя играми; Telegram BackButton должен возвращать на главный экран.

Для локальной разработки:

```bash
npm install
npm run dev -- --host 0.0.0.0
```

`localhost` недоступен Telegram на телефоне. Для локального теста нужен публичный HTTPS tunnel/preview URL; не вставляй в BotFather URL `localhost` или `127.0.0.1`.

## Граница этой версии

Это демо Mini App без сервера. `initDataUnsafe` используется только для отображаемого имени; перед авторизацией нужно отправлять `Telegram.WebApp.initData` на сервер и валидировать подпись там. Балансы и лут остаются клиентскими. Реальные Telegram Stars, TonConnect/GRAM и вывод не подключены; не используй демо для настоящих средств.
