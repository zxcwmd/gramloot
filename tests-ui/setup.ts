/**
 * jsdom + Node fetch: относительные URL приложения (/api/...) резолвим в адрес
 * запущенного Vite, который проксирует их на Express API.
 */
const ORIGIN = process.env.UI_TEST_ORIGIN ?? 'http://127.0.0.1:5173';
const nativeFetch = globalThis.fetch.bind(globalThis);

globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
  nativeFetch(new URL(typeof input === 'string' ? input : String(input), ORIGIN), init)) as typeof fetch;
