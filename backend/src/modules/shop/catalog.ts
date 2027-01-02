import type { ShopPackage } from '../../types.js';

/**
 * Пакеты премиальной валюты Gram. Цена в Stars (XTR) — целое число звёзд.
 * Валюта тратится только на заранее известные косметические товары,
 * она не может быть использована в играх, кейсах или ставках.
 */
export const SHOP_PACKAGES: ShopPackage[] = [
  {
    id: 'gram-1000',
    title: 'Стартовый Gram',
    gram: 1000,
    stars: 10,
    bonusPercent: 0,
    accent: '#229ED9',
    tagline: 'Попробовать премиум-косметику',
    isActive: true,
  },
  {
    id: 'gram-5000',
    title: 'Gram 5000',
    gram: 5000,
    stars: 45,
    bonusPercent: 10,
    accent: '#38BDF8',
    tagline: 'Популярный выбор коллекционера',
    isActive: true,
  },
  {
    id: 'gram-15000',
    title: 'Gram 15000',
    gram: 15000,
    stars: 120,
    bonusPercent: 18,
    accent: '#A855F7',
    tagline: 'Лучшая цена за Gram',
    isActive: true,
  },
  {
    id: 'gram-50000',
    title: 'Gram 50000',
    gram: 50000,
    stars: 350,
    bonusPercent: 30,
    accent: '#F5B544',
    tagline: 'Полный набор косметики и значков',
    isActive: true,
  },
];

export function findPackage(id: string): ShopPackage | undefined {
  return SHOP_PACKAGES.find((pkg) => pkg.id === id && pkg.isActive);
}
