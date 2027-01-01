import readline from 'node:readline/promises';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { TelegramClient } from 'teleproto';
import { StringSession } from 'teleproto/sessions';
import QRCode from 'qrcode';
import { config, serverRoot } from '../config.js';
import { ensureSessionFileConfigured } from './envFile.js';

/**
 * Самый простой логин MTProto: вместо телефона/кода/2FA показывается QR-код.
 * Откройте Telegram на телефоне: Настройки → Устройства → Подключить устройство
 * и отсканируйте QR. Если на аккаунте включён 2FA, скрипт попросит его пароль.
 *
 *   npm run telegram:login:qr
 *
 * Сессия пишется в server/.telegram-session, а TELEGRAM_SESSION_FILE
 * в server/.env выставляется автоматически. Файлы сессии/логина — секреты.
 */

function openBrowser(file: string): void {
  try {
    const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
    const args = process.platform === 'win32' ? [file] : [file];
    const child = spawn(command, args, {
      detached: true,
      stdio: 'ignore',
      shell: process.platform === 'win32',
    });
    child.unref();
  } catch {
    // QR всё равно напечатан в терминал; браузер — только удобство.
  }
}

async function main() {
  if (!config.telegramApiId || !config.telegramApiHash) {
    console.error('Не заполнены TELEGRAM_API_ID / TELEGRAM_API_HASH в server/.env.');
    console.error('Получите ключи на https://my.telegram.org → API development tools, впишите 2 строки —');
    console.error('остальное (ADMIN_TOKEN, порты, файл сессии) уже настроит npm run setup / этот логин.');
    process.exit(1);
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = async (q: string) => (await rl.question(q)).trim();

  const session = new StringSession(config.telegramSession || '');
  const client = new TelegramClient(session, config.telegramApiId, config.telegramApiHash, {
    connectionRetries: 5,
  });

  let browserOpened = false;
  const htmlQr = path.resolve(serverRoot, '.telegram-login.html');

  try {
    await client.connect();
    if (await client.checkAuthorization()) {
      console.log('Сессия уже авторизована — обновляю файл сессии.');
    } else {
      console.log('Отсканируйте QR в Telegram: Настройки → Устройства → Подключить устройство.');
      console.log('(QR также открыт/сохранён рядом: server/.telegram-login.html)\n');
      await client.signInUserWithQrCode(
        { apiId: config.telegramApiId, apiHash: config.telegramApiHash },
        {
          qrCode: async ({ url, expires }) => {
            const terminal = await QRCode.toString(url, { type: 'terminal', small: true }).catch(() => '');
            if (terminal) console.log(terminal);
            console.log(`QR действует до ${new Date(expires * 1000).toLocaleTimeString('ru-RU')}. Ссылка (если терминал нечитаем): ${url}\n`);
            try {
              const dataUrl = await QRCode.toDataURL(url, { margin: 1, width: 420 });
              fs.writeFileSync(
                htmlQr,
                `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>GramLOOT — вход в Telegram</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b111b;color:#fff;font-family:system-ui"><main style="text-align:center;padding:24px"><h1>Отсканируйте QR в Telegram</h1><p>Настройки → Устройства → Подключить устройство</p><img src="${dataUrl}" alt="QR для входа в Telegram" style="width:min(80vw,420px);height:auto;background:#fff;border-radius:16px;padding:12px"></main></body></html>`,
              );
              if (!browserOpened) {
                browserOpened = true;
                openBrowser(htmlQr);
              }
            } catch {
              // ignore — terminal QR уже показан
            }
          },
          password: async (hint) => ask(`Пароль двухфакторной аутентификации${hint ? ` (подсказка: ${hint})` : ''}: `),
          onError: async (err) => {
            console.log('[login-qr] ошибка:', err instanceof Error ? err.message : err);
            return false; // остановить цикл вместо бесконечных повторов
          },
        },
      );
      console.log('Вход выполнен.');
    }

    const saved = session.save();
    const outFile = path.resolve(serverRoot, '.telegram-session');
    fs.writeFileSync(outFile, saved, { mode: 0o600 });
    ensureSessionFileConfigured(serverRoot);
    console.log(`\nГотово: сессия в ${outFile}, TELEGRAM_SESSION_FILE в server/.env выставлен автоматически.`);
    console.log('Перезапустите backend (npm run server:dev), чтобы он подхватил сессию.');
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
  console.error('Ошибка QR-логина:', err instanceof Error ? err.message : err);
  process.exit(1);
});
