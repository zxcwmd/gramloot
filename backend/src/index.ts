import { config, ensureRuntimeDirs } from './config.js';
import { createApp } from './app.js';
import { applySchema } from './db/schema.js';
import { seedDatabase } from './db/seed.js';
import { get } from './db/database.js';
import { closeDatabase } from './db/database.js';
import { rocketService } from './modules/rocket.js';

async function bootstrap(): Promise<void> {
  ensureRuntimeDirs();
  applySchema();

  const hasUsers = get<{ count: number }>('SELECT COUNT(*) AS count FROM users');
  if (Number(hasUsers?.count ?? 0) === 0) {
    console.log('[boot] База пустая — создаю схему и начальные данные…');
    await seedDatabase();
  }

  const app = createApp();
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log('');
    console.log('  ██████╗ ██████╗  █████╗ ███╗   ███╗██╗      ██████╗  ██████╗ ████████╗');
    console.log('  ██╔════╝ ██╔══██╗██╔══██╗████╗ ████║██║     ██╔═══██╗██╔═══██╗╚══██╔══╝');
    console.log('  ██║  ███╗██████╔╝███████║██╔████╔██║██║     ██║   ██║██║   ██║   ██║   ');
    console.log('  ██║   ██║██╔══██╗██╔══██║██║╚██╔╝██║██║     ██║   ██║██║   ██║   ██║   ');
    console.log('  ╚██████╔╝██║  ██║██║  ██║██║ ╚═╝ ██║███████╗╚██████╔╝╚██████╔╝   ██║   ');
    console.log('   ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝     ╚═╝╚══════╝ ╚═════╝  ╚═════╝    ╚═╝   ');
    console.log('');
    console.log(`  GramLOOT API   → http://localhost:${config.port}/api/health`);
    console.log(`  Платежи        → ${config.paymentsMode === 'stars' ? 'Telegram Stars (XTR)' : 'демо-режим'}`);
    console.log(`  Dev-авторизация → ${config.allowDevAuth ? 'включена' : 'выключена'}`);
    console.log(`  База           → ${config.dbPath}`);
    console.log('');
  });

  const shutdown = (signal: string) => {
    console.log(`[boot] ${signal}: останавливаю сервер…`);
    rocketService.shutdown();
    server.close(() => {
      closeDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  console.error('[boot] Ошибка запуска:', error);
  process.exit(1);
});
