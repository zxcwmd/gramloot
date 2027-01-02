import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['backend/tests/**/*.test.ts'],
    fileParallelism: false,
    setupFiles: ['backend/tests/setup.ts'],
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      PAYMENTS_MODE: 'demo',
      ALLOW_DEV_AUTH: 'true',
      TELEGRAM_OWNER_ID: '900000001',
      DB_PATH: 'backend/storage/test/vitest.db',
      DATA_DIR: 'backend/storage/test',
      UPLOADS_DIR: 'backend/storage/test/images',
      FRONTEND_DIST: 'backend/storage/test/dist',
    },
  },
});
