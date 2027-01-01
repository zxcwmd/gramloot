import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverDir = path.join(rootDir, 'server');
const serverEnvPath = path.join(serverDir, '.env');
const rootEnvPath = path.join(rootDir, '.env');
const args = new Set(process.argv.slice(2));

function warn(message) {
  console.warn(`[setup] ${message}`);
}

function npmCommand() {
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}

function runNpm(cwd, label) {
  console.log(`[setup] Устанавливаю зависимости (${label})…`);
  const result = spawnSync(npmCommand(), ['install', '--no-audit', '--no-fund'], {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    throw new Error(`Не удалось установить зависимости: ${label}`);
  }
}

function parseEnv(content) {
  const values = new Map();
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/);
    if (match) values.set(match[1], match[2].trim());
  }
  return values;
}

function setEnvLine(content, key, value) {
  const pattern = new RegExp(`^\\s*${key}\\s*=.*$`, 'm');
  const line = `${key}=${value}`;
  if (pattern.test(content)) return content.replace(pattern, line);
  return `${content.replace(/\n?$/, '\n')}${line}\n`;
}

function writeFilePrivate(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, { mode: 0o600 });
}

function ensureServerEnv() {
  const existed = fs.existsSync(serverEnvPath);
  let content = existed
    ? fs.readFileSync(serverEnvPath, 'utf8')
    : `# GramLOOT backend — автоматически создано scripts/setup.mjs\n# Секреты не коммитить.\n`;
  const values = parseEnv(content);
  const token = values.get('ADMIN_TOKEN') || '';
  const generatedToken = !token || token === 'change-me-to-a-long-random-secret' || token === 'change-me';
  const telegramSession = values.get('TELEGRAM_SESSION') || '';

  if (generatedToken) {
    content = setEnvLine(content, 'ADMIN_TOKEN', crypto.randomBytes(32).toString('hex'));
  }

  const defaults = {
    PORT: '8787',
    HOST: '0.0.0.0',
    FRONTEND_ORIGIN: 'http://localhost:5173',
    TELEGRAM_API_ID: '',
    TELEGRAM_API_HASH: '',
    TELEGRAM_BOT_TOKEN: '',
    TELEGRAM_SESSION: '',
    DATABASE_URL: '',
    AUTO_SYNC_ON_START: 'false',
  };

  for (const [key, value] of Object.entries(defaults)) {
    if (!values.has(key)) content = setEnvLine(content, key, value);
  }
  if (!telegramSession && !values.get('TELEGRAM_SESSION_FILE')) {
    content = setEnvLine(content, 'TELEGRAM_SESSION_FILE', '.telegram-session');
  }

  writeFilePrivate(serverEnvPath, content.endsWith('\n') ? content : `${content}\n`);
  const updated = parseEnv(fs.readFileSync(serverEnvPath, 'utf8'));
  return {
    existed,
    generatedToken,
    telegramConfigured: Boolean(updated.get('TELEGRAM_API_ID') && updated.get('TELEGRAM_API_HASH')),
  };
}

function ensureRootEnv() {
  if (fs.existsSync(rootEnvPath)) return false;
  writeFilePrivate(
    rootEnvPath,
    '# Frontend (создано scripts/setup.mjs)\nVITE_API_URL=\nVITE_TELEGRAM_BOT_USERNAME=GramLOOTBot\n',
  );
  return true;
}

function main() {
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  if (nodeMajor < 18) {
    throw new Error(`Нужен Node.js >= 18, текущий: ${process.version}`);
  }
  if (nodeMajor < 22) {
    warn(`Рекомендуется Node.js 22+: текущий ${process.version}; SQLite может переключиться на JSON fallback.`);
  }

  const rootModules = path.join(rootDir, 'node_modules');
  const serverModules = path.join(serverDir, 'node_modules');
  const forceInstall = args.has('--install');
  const noInstall = args.has('--no-install');

  if (!noInstall) {
    if (forceInstall || !fs.existsSync(rootModules)) runNpm(rootDir, 'frontend');
    if (forceInstall || !fs.existsSync(serverModules)) runNpm(serverDir, 'backend');
  }

  const serverEnv = ensureServerEnv();
  const rootEnvCreated = ensureRootEnv();
  fs.mkdirSync(path.join(rootDir, 'assets', 'gifts'), { recursive: true });

  console.log('\n[setup] Готово.');
  console.log(`[setup] server/.env: ${serverEnv.existed ? 'обновлён' : 'создан'}; ADMIN_TOKEN ${serverEnv.generatedToken ? 'сгенерирован автоматически' : 'уже был задан'} (значение не печатается).`);
  if (rootEnvCreated) console.log('[setup] Корневой .env создан с локальными дефолтами frontend.');
  if (serverEnv.telegramConfigured) {
    console.log('[setup] Telegram API keys найдены. Дальше: npm run telegram:login:qr  (один раз отсканировать QR)');
  } else {
    console.log('[setup] Telegram API keys пока пустые — приложение работает в демо-режиме на сохранённом каталоге.');
    console.log('[setup] Для настоящей синхронизации NFT нужен только ваш api_id/api_hash с https://my.telegram.org — впишите 2 строки в server/.env и выполните: npm run telegram:login:qr');
  }
  console.log('[setup] Запуск одной командой: npm run dev:full');
}

try {
  main();
} catch (error) {
  console.error(`[setup] Ошибка: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
