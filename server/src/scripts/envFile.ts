import fs from 'node:fs';
import path from 'node:path';

/** Аккуратно устанавливает/обновляет одну переменную в .env без затирания остальных. */
export function setEnvValue(file: string, key: string, value: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const pattern = new RegExp(`^\\s*${key}\\s*=.*$`, 'm');
  const line = `${key}=${value}`;
  const next = pattern.test(current)
    ? current.replace(pattern, line)
    : `${current.replace(/\n?$/, '\n')}${line}\n`;
  fs.writeFileSync(file, next.endsWith('\n') ? next : `${next}\n`, { mode: 0o600 });
}

/**
 * После успешного логина автоматически направляет backend на файл сессии,
 * чтобы пользователю не приходилось вручную править server/.env.
 */
export function ensureSessionFileConfigured(serverRoot: string): void {
  const envFile = path.join(serverRoot, '.env');
  setEnvValue(envFile, 'TELEGRAM_SESSION_FILE', '.telegram-session');
  // Файл сессии имеет приоритет в config только если TELEGRAM_SESSION пустой.
  setEnvValue(envFile, 'TELEGRAM_SESSION', '');
}
