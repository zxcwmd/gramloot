import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverDir = path.join(rootDir, 'server');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const isWindows = process.platform === 'win32';

function ensureReady() {
  const serverModules = path.join(serverDir, 'node_modules');
  const rootModules = path.join(rootDir, 'node_modules');
  if (!fs.existsSync(rootModules) || !fs.existsSync(serverModules)) {
    console.error('[dev] Нет node_modules. Сначала выполните: npm run setup');
    process.exit(1);
  }

  const envPath = path.join(serverDir, '.env');
  const content = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
  const tokenMatch = content.match(/^\s*ADMIN_TOKEN\s*=(.*)$/m);
  const token = tokenMatch?.[1]?.trim();
  if (!token || token === 'change-me-to-a-long-random-secret' || token === 'change-me') {
    console.log('[dev] Создаю server/.env автоматически…');
    const result = spawnSync(process.execPath, [path.join(rootDir, 'scripts', 'setup.mjs'), '--no-install'], {
      cwd: rootDir,
      stdio: 'inherit',
    });
    if (result.status !== 0) process.exit(result.status || 1);
  }
}

const children = new Set();
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    try {
      child.kill('SIGTERM');
    } catch {
      // child already finished
    }
  }
  // Windows не всегда завершает npm-скрипты по SIGTERM дереву — второй сигнал через небольшую паузу.
  setTimeout(() => {
    for (const child of children) {
      try {
        child.kill('SIGKILL');
      } catch {
        // noop
      }
    }
    process.exit(code);
  }, 800).unref?.();
  if (code !== 0) process.exitCode = code;
}

function start(label, args) {
  console.log(`[dev] Запускаю ${label}…`);
  const child = spawn(npm, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWindows,
  });
  children.add(child);
  child.on('error', (error) => {
    console.error(`[dev] ${label}: ${error.message}`);
    shutdown(1);
  });
  child.on('exit', (code, signal) => {
    children.delete(child);
    if (!shuttingDown) {
      console.log(`[dev] ${label} завершился (${signal || code}). Останавливаю остальные процессы.`);
      shutdown(code || 0);
    }
  });
  return child;
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

ensureReady();
console.log('[dev] Backend:  http://localhost:8787');
console.log('[dev] Frontend: http://localhost:5173');
console.log('[dev] Остановка: Ctrl+C\n');

start('backend', ['--prefix', 'server', 'run', 'dev']);
start('frontend', ['run', 'dev']);
