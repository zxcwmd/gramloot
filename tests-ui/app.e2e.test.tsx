// UI e2e: требует запущенных `npm run dev` (API :3001 + Vite :5173).
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import App from '../src/App';

const text = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');

function link(href: string): HTMLElement {
  const nodes = Array.from(document.querySelectorAll(`a[href="${href}"]`)) as HTMLElement[];
  expect(nodes.length, `ссылка ${href} не найдена`).toBeGreaterThan(0);
  return nodes[0];
}

async function go(href: string) {
  const target = document.querySelector(`a[href="${href}"]`) as HTMLElement | null;
  if (target) {
    fireEvent.click(target);
    return;
  }
  // глубокие маршруты (например /games/slots) не всегда есть в навигации
  window.history.pushState({}, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
  await new Promise((resolve) => setTimeout(resolve, 250));
}

const heading = (name: RegExp) => screen.getByRole('heading', { level: 1, name });

describe('GramLOOT: живое приложение против dev API', () => {
  beforeEach(() => {
    cleanup();
    window.localStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('игрок проходит все экраны, открывает кейс и сохраняет сессию', async () => {
    render(<BrowserRouter><App /></BrowserRouter>);
    // в dev-режиме приложение само входит демо-игроком
    await waitFor(() => expect(text()).toMatch(/Быстрый|GramLOOT/), { timeout: 20000 });
    await waitFor(() => expect(window.localStorage.getItem('gramloot.session.v1')).toBeTruthy(), { timeout: 20000 });

    await go('/cases');
    await waitFor(() => expect(heading(/Кейсы/)).toBeTruthy());
    const cards = await screen.findAllByText(/Открыть кейс/i, undefined, { timeout: 15000 });
    fireEvent.click(cards[0]);
    fireEvent.click((await screen.findAllByText(/Открыть ·/i, undefined, { timeout: 15000 }))[0]);
    await waitFor(() => expect(text()).toMatch(/Открыть ещё|Получен/i), { timeout: 25000 });

    await go('/games');
    await waitFor(() => expect(heading(/Игры/)).toBeTruthy());

    await go('/games/slots');
    await waitFor(() => expect(text()).toMatch(/Lucky Reels/), { timeout: 15000 });
    expect(text()).toMatch(/RTP/);

    await go('/upgrades');
    await waitFor(() => expect(text()).toMatch(/Шаг 1 · Исходный предмет/), { timeout: 15000 });

    await go('/inventory');
    await waitFor(() => expect(heading(/Инвентарь/)).toBeTruthy());
    await screen.findByPlaceholderText(/Поиск по названию/i);

    await go('/shop');
    await waitFor(() => expect(heading(/Магазин Gram/)).toBeTruthy());

    await go('/profile');
    await waitFor(() => expect(heading(/Профиль/)).toBeTruthy());
    expect(text()).toMatch(/Ежедневный бонус/);

    await go('/admin');
    await waitFor(() => expect(text()).toMatch(/только для администраторов/), { timeout: 15000 });

    await go('/');
    await waitFor(() => expect(text()).toMatch(/Последние дропы/), { timeout: 15000 });

    expect(window.localStorage.getItem('gramloot.session.v1')).toBeTruthy();
  }, 180000);

  it('админ входит и проходит все разделы админки', async () => {
    render(<BrowserRouter><App /></BrowserRouter>);
    await waitFor(() => expect(text()).toMatch(/GramLOOT/), { timeout: 20000 });
    await go('/profile');
    fireEvent.click(await screen.findByText(/^Администратор$/, undefined, { timeout: 15000 }));
    await waitFor(() => expect(text()).toMatch(/Вход администратора|Админ/), { timeout: 15000 });

    await go('/admin');
    await waitFor(() => expect(text()).toMatch(/Обзор|Пользователи/), { timeout: 20000 });

    const tabs: Array<[string, RegExp]> = [
      ['/admin/items', /Каталог предметов/],
      ['/admin/cases', /Содержимое|Кейсы/],
      ['/admin/games', /RTP|Слоты/],
      ['/admin/users', /Пользователи/],
      ['/admin/import', /Ручной импорт/],
      ['/admin/audit', /Журнал административных действий/],
      ['/admin', /Обзор/],
    ];
    for (const [href, pattern] of tabs) {
      await go(href);
      await waitFor(() => expect(text()).toMatch(pattern), { timeout: 20000 });
    }
  }, 180000);

  it('магазин: демо-оплата Stars начисляет Gram', async () => {
    render(<BrowserRouter><App /></BrowserRouter>);
    await waitFor(() => expect(text()).toMatch(/GramLOOT/), { timeout: 20000 });
    await go('/shop');
    await waitFor(() => expect(heading(/Магазин Gram/)).toBeTruthy(), { timeout: 15000 });
    fireEvent.click((await screen.findAllByText(/^Купить$/))[0]);
    await waitFor(() => expect(text()).toMatch(/Тестовый платёж/), { timeout: 15000 });
    fireEvent.click(screen.getByText(/Подтвердить тест/));
    await waitFor(() => expect(text()).toMatch(/Gram зачислен/), { timeout: 20000 });
  }, 120000);

});
