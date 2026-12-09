# GRAMLOOT — Telegram Mini App prototype

Telegram-inspired collectible gift case arcade interface. Responsive Mini App shell uses the official Telegram Web Apps SDK for `ready()`, `expand()`, theme colors and Telegram username display.

## Run locally

```bash
npm install
npm run dev
```

## Telegram bot setup

Deploy the built app (`npm run build`) to an HTTPS host and configure its URL as a Telegram bot's Mini App / menu button URL with BotFather or the Bot API. Open it from the bot's `web_app` button. Telegram's Web Apps SDK is included in `index.html`.

## Important prototype limitations

- Case openings, balances, odds and inventory are frontend demo state only. No Stars or TON payments are made.
- Do not trust `initDataUnsafe` for authentication or financial actions. A production backend must validate Telegram `initData` server-side.
- Withdrawals are intentionally not implemented.
- No server-side loot randomness, inventory persistence, payment verification, bot backend, or real prize transfers are included.

Gift visuals in `public/gifts/` are sourced Telegram gift/NFT imagery. This project is an entertainment prototype, not a real-money gambling service.
