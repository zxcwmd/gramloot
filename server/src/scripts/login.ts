import readline from 'node:readline/promises';
import fs from 'node:fs';
import path from 'node:path';
import { TelegramClient } from 'teleproto';
import { StringSession } from 'teleproto/sessions';
import { config, serverRoot } from '../config.js';
import { ensureSessionFileConfigured } from './envFile.js';

/**
 * Интерактивный логин MTProto-аккаунта для GramLOOT NFT backend.
 *
 *   npm --prefix server run telegram:login
 *
 * Спросит номер телефона, код из Telegram и (если включён) пароль 2FA,
 * затем запишет сессию в server/.telegram-session. Укажите этот файл
 * автоматически (TELEGRAM_SESSION_FILE=.telegram-session в server/.env).
 * Файл сессии — секрет: не коммитьте его (он уже в .gitignore).
 * Альтернатива без телефона/кода: npm run telegram:login:qr
 */
async function main() {
  if (!config.telegramApiId || !config.telegramApiHash) {
    console.error('Сначала задайте TELEGRAM_API_ID и TELEGRAM_API_HASH в server/.env (my.telegram.org → API development tools).');
    process.exit(1);
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = async (q: string) => (await rl.question(q)).trim();

  const session = new StringSession('');
  const client = new TelegramClient(session, config.telegramApiId, config.telegramApiHash, {
    connectionRetries: 5,
  });

  try {
    await client.connect();
    if (await client.checkAuthorization()) {
      console.log('Сессия уже авторизована.');
    } else {
      await client.signInUser(
        { apiId: config.telegramApiId, apiHash: config.telegramApiHash },
        {
          phoneNumber: async () => ask('Номер телефона в международном формате (например +49...): '),
          phoneCode: async () => ask('Код из Telegram: '),
          password: async () => ask('Пароль двухфакторной аутентификации (если есть): '),
          onError: (err) => console.log('[login] ошибка:', err instanceof Error ? err.message : err),
        },
      );
      console.log('Вход выполнен.');
    }

    const saved = session.save();
    const outFile = path.resolve(serverRoot, '.telegram-session');
    fs.writeFileSync(outFile, saved, { mode: 0o600 });
    ensureSessionFileConfigured(serverRoot);
    console.log(`\nСессия сохранена в ${outFile}`);
    console.log('TELEGRAM_SESSION_FILE в server/.env выставлен автоматически. Перезапустите backend. Файл не коммитить!');
  } finally {
    rl.close();
    try {
      await client.disconnect();
    } catch {
      /* noop */
    }
  }
}

main().catch((err) => {
  console.error('Ошибка логина:', err instanceof Error ? err.message : err);
  process.exit(1);
});
