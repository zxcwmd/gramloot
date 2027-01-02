import { defineConfig } from 'vitest/config';

/**
 * UI-тесты запускаются против уже работающего приложения:
 *   npm run dev   (API :3001 + Vite :5173)
 *   npm run test:ui
 */
export default defineConfig({
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://127.0.0.1:5173' } },
    include: ['tests-ui/**/*.test.tsx'],
    setupFiles: ['tests-ui/setup.ts'],
    testTimeout: 120_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
