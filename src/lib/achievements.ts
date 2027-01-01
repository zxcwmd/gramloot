import type { SaveData } from './types';

export interface Achievement {
  id: string;
  title: string;
  desc: string;
  emoji: string;
  /** 0..1 прогресс */
  progress: (s: SaveData) => number;
  doneText: (s: SaveData) => string;
}

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first-spin',
    title: 'Первая удача',
    desc: 'Сыграть первый раунд в любой игре',
    emoji: '🎰',
    progress: (s) => Math.min(1, totalPlays(s) / 1),
    doneText: () => '1 раунд сыграно',
  },
  {
    id: 'rich-10k',
    title: 'Капитал 10 000',
    desc: 'Накопить баланс 10 000 монет',
    emoji: '💰',
    progress: (s) => Math.min(1, s.balance / 10000),
    doneText: (s) => `${Math.round(s.balance)} / 10 000`,
  },
  {
    id: 'cases-10',
    title: 'Охотник за кейсами',
    desc: 'Открыть 10 кейсов',
    emoji: '🎁',
    progress: (s) => Math.min(1, s.stats.cases.plays / 10),
    doneText: (s) => `${s.stats.cases.plays} / 10`,
  },
  {
    id: 'big-win',
    title: 'Крупный выигрыш',
    desc: 'Выиграть 10 000 монет за один раунд',
    emoji: '🏆',
    progress: (s) => Math.min(1, biggest(s) / 10000),
    doneText: (s) => `${Math.round(biggest(s))} / 10 000`,
  },
  {
    id: 'upgrade-3',
    title: 'Мастер апгрейда',
    desc: 'Сделать 3 успешных апгрейда',
    emoji: '⬆️',
    progress: (s) => Math.min(1, s.stats.upgrade.wins / 3),
    doneText: (s) => `${s.stats.upgrade.wins} / 3`,
  },
  {
    id: 'rocket-x5',
    title: 'Ас ракетки',
    desc: 'Забрать выигрыш с множителем ×5 и выше',
    emoji: '🚀',
    progress: (s) => Math.min(1, (s.stats.rocket.biggestWin > 0 ? 1 : 0) * (s.stats.rocket.biggestWin >= 1000 ? 1 : 0.4)),
    doneText: (s) => (s.stats.rocket.biggestWin > 0 ? `Макс. выигрыш ${Math.round(s.stats.rocket.biggestWin)}` : '0 / 1 раз'),
  },
  {
    id: 'collector-10',
    title: 'Коллекционер',
    desc: 'Собрать 10 предметов в инвентаре',
    emoji: '🎒',
    progress: (s) => Math.min(1, s.inventory.length / 10),
    doneText: (s) => `${s.inventory.length} / 10`,
  },
  {
    id: 'plays-100',
    title: 'Марафонец',
    desc: 'Сыграть 100 раундов во всех играх',
    emoji: '🔥',
    progress: (s) => Math.min(1, totalPlays(s) / 100),
    doneText: (s) => `${totalPlays(s)} / 100`,
  },
];

function totalPlays(s: SaveData): number {
  return s.stats.slots.plays + s.stats.cases.plays + s.stats.upgrade.plays + s.stats.rocket.plays;
}
function biggest(s: SaveData): number {
  return Math.max(s.stats.slots.biggestWin, s.stats.cases.biggestWin, s.stats.upgrade.biggestWin, s.stats.rocket.biggestWin);
}
