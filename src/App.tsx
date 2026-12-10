import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronRight,
  CircleHelp,
  DoorOpen,
  Gem,
  Gift,
  Home,
  Info,
  LoaderCircle,
  LockKeyhole,
  MoreHorizontal,
  Package,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  UserRound,
  WalletCards,
  X,
  Zap,
} from 'lucide-react';
import {
  CASES,
  GIFTS,
  STARTING_INVENTORY,
  STARTING_WALLET,
  currencyName,
  currencySymbol,
  formatAmount,
  getGift,
  makeOwnedGift,
} from './data';
import type { CaseDrop, Currency, Gift as GiftItem, LootCase, OwnedGift, Wallet } from './data';
import { publicAsset } from './lib/assets';

type Page = 'home' | 'upgrade' | 'cases' | 'mansion' | 'plinko' | 'collection' | 'profile';
type UpgradeOutcome = 'won' | 'lost' | 'insufficient';
type MansionStatus = 'idle' | 'active' | 'lost' | 'won';

type MansionState = {
  status: MansionStatus;
  floor: number;
  trapDoors: number[];
  choices: number[];
  reward: OwnedGift | null;
};

type CaseReveal = {
  lootCase: LootCase;
  status: 'rolling' | 'revealed';
  reward: OwnedGift | null;
};

type TelegramWebAppLike = {
  ready?: () => void;
  expand?: () => void;
  close?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  BackButton?: {
    show?: () => void;
    hide?: () => void;
    onClick?: (callback: () => void) => void;
    offClick?: (callback: () => void) => void;
  };
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged?: () => void;
  };
  initDataUnsafe?: {
    user?: {
      first_name?: string;
      username?: string;
    };
  };
};

const MANSION_ENTRY: Record<Currency, number> = { stars: 35, gram: 0.7 };
const UPGRADE_FEE: Record<Currency, number> = { stars: 12, gram: 0.24 };
const PLINKO_MULTIPLIERS: Record<'low' | 'medium' | 'high', number[]> = {
  low: [4.2, 2.4, 1.7, 1.25, 0.8, 1.25, 1.7, 2.4, 4.2],
  medium: [8, 3, 1.8, 1.2, 0.45, 1.2, 1.8, 3, 8],
  high: [18, 5, 2, 0.9, 0.2, 0.9, 2, 5, 18],
};

const gameCards: {
  page: Page;
  title: string;
  subtitle: string;
  badge: string;
  image: string;
  className: string;
  icon: typeof Sparkles;
}[] = [
  {
    page: 'upgrade',
    title: 'Апгрейдер',
    subtitle: 'Поменяй обычный лут на редкий',
    badge: 'ШАНС ДО 87%',
    image: publicAsset('gifts/durovs-cap.webp'),
    className: 'tile-upgrade',
    icon: Sparkles,
  },
  {
    page: 'cases',
    title: 'Кейсы',
    subtitle: 'Открывай коробки с подарками',
    badge: 'ОТ 45 ⭐',
    image: publicAsset('gifts/star-notepad.png'),
    className: 'tile-cases',
    icon: Package,
  },
  {
    page: 'mansion',
    title: 'Особняк',
    subtitle: 'Поднимайся этаж за этажом',
    badge: '5 ЭТАЖЕЙ',
    image: publicAsset('gifts/toy-bear.jpg'),
    className: 'tile-mansion',
    icon: DoorOpen,
  },
  {
    page: 'plinko',
    title: 'Плинко',
    subtitle: 'Поймай множитель на поле',
    badge: 'ДО X18',
    image: publicAsset('gifts/heart-locket.png'),
    className: 'tile-plinko',
    icon: Target,
  },
];

function getTelegramWebApp(): TelegramWebAppLike | undefined {
  return (window as Window & { Telegram?: { WebApp?: TelegramWebAppLike } }).Telegram?.WebApp;
}

function telegramImpact(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft' = 'light') {
  getTelegramWebApp()?.HapticFeedback?.impactOccurred?.(style);
}

function telegramFeedback(type: 'error' | 'success' | 'warning') {
  getTelegramWebApp()?.HapticFeedback?.notificationOccurred?.(type);
}

function readWallet(): Wallet {
  try {
    const saved = window.localStorage.getItem('gramloot-demo-wallet');
    if (!saved) return STARTING_WALLET;
    const parsed = JSON.parse(saved) as Partial<Wallet>;
    if (typeof parsed.stars === 'number' && typeof parsed.gram === 'number') {
      return { stars: parsed.stars, gram: parsed.gram };
    }
  } catch {
    // Local storage can be unavailable in private or embedded browsers.
  }
  return STARTING_WALLET;
}

function readInventory(): OwnedGift[] {
  try {
    const saved = window.localStorage.getItem('gramloot-demo-inventory');
    if (!saved) return STARTING_INVENTORY;
    const parsed = JSON.parse(saved) as OwnedGift[];
    if (Array.isArray(parsed) && parsed.every((item) => typeof item?.ownedId === 'string')) {
      return parsed;
    }
  } catch {
    // Use the starter demo items if storage is malformed or disabled.
  }
  return STARTING_INVENTORY;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function pickWeightedGift(drops: CaseDrop[]): GiftItem {
  const total = drops.reduce((sum, drop) => sum + drop.weight, 0);
  let roll = Math.random() * total;
  for (const drop of drops) {
    roll -= drop.weight;
    if (roll <= 0) return getGift(drop.giftId);
  }
  return getGift(drops[drops.length - 1]?.giftId ?? GIFTS[0].id);
}

function rarityLabel(rarity: GiftItem['rarity']): string {
  const labels: Record<GiftItem['rarity'], string> = {
    common: 'Обычный',
    rare: 'Редкий',
    epic: 'Эпический',
    legendary: 'Легендарный',
    mythic: 'Мифический',
  };
  return labels[rarity];
}

function CurrencyMark({ currency, size = 15 }: { currency: Currency; size?: number }) {
  return currency === 'stars' ? (
    <Star size={size} fill="currentColor" strokeWidth={1.8} aria-hidden="true" />
  ) : (
    <Gem size={size} strokeWidth={2.15} aria-hidden="true" />
  );
}

function CurrencyText({ amount, currency }: { amount: number; currency: Currency }) {
  return (
    <span className={`currency-text ${currency}`}>
      <CurrencyMark currency={currency} size={14} />
      <b>{formatAmount(amount, currency)}</b>
      {currency === 'gram' && <small>GRAM</small>}
    </span>
  );
}

function CurrencySwitch({
  value,
  onChange,
}: {
  value: Currency;
  onChange: (currency: Currency) => void;
}) {
  return (
    <div className="currency-switch" role="group" aria-label="Валюта демо-игры">
      <button
        type="button"
        className={value === 'stars' ? 'selected' : ''}
        onClick={() => onChange('stars')}
      >
        <Star size={14} fill="currentColor" />
        <span>Stars</span>
      </button>
      <button
        type="button"
        className={value === 'gram' ? 'selected' : ''}
        onClick={() => onChange('gram')}
      >
        <Gem size={14} />
        <span>GRAM</span>
      </button>
    </div>
  );
}

function DemoNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`demo-notice ${compact ? 'compact' : ''}`}>
      <span className="demo-notice-icon"><ShieldCheck size={14} /></span>
      <span><b>ДЕМО</b> · реальные платежи и вывод отключены</span>
      {!compact && <Info size={14} className="demo-notice-info" />}
    </div>
  );
}

function PageHeader({
  eyebrow,
  title,
  subtitle,
  onBack,
  icon,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  onBack: () => void;
  icon?: ReactNode;
}) {
  return (
    <div className="page-header">
      <button className="back-button" type="button" onClick={onBack} aria-label="Назад к играм">
        <ArrowLeft size={18} />
      </button>
      <div className="page-header-copy">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {icon && <span className="page-header-icon">{icon}</span>}
    </div>
  );
}

function TopBar({
  wallet,
  activeCurrency,
  onCurrencyChange,
  onDeposit,
  onProfile,
  onHelp,
  onClose,
}: {
  wallet: Wallet;
  activeCurrency: Currency;
  onCurrencyChange: (currency: Currency) => void;
  onDeposit: () => void;
  onProfile: () => void;
  onHelp: () => void;
  onClose: () => void;
}) {
  return (
    <header className="app-header">
      <div className="telegram-chrome">
        <button type="button" className="telegram-close" onClick={onClose}>
          <X size={15} strokeWidth={2.7} />
          <span>Закрыть</span>
        </button>
        <button type="button" className="chrome-menu" onClick={onHelp} aria-label="О приложении">
          <MoreHorizontal size={21} />
        </button>
      </div>
      <div className="topbar-main">
        <button className="brand" type="button" onClick={onProfile} aria-label="GramLoot">
          <span className="brand-glyph"><Sparkles size={16} fill="currentColor" /></span>
          <span className="brand-word"><b>GRAM</b><em>LOOT</em></span>
        </button>
        <div className="topbar-wallet">
          <button
            type="button"
            className={`top-balance ${activeCurrency === 'stars' ? 'active' : ''}`}
            onClick={() => onCurrencyChange('stars')}
            aria-label={`Демо-баланс Telegram Stars: ${formatAmount(wallet.stars, 'stars')}`}
            title="Telegram Stars · демо"
          >
            <span className="top-coin star-coin"><Star size={13} fill="currentColor" /></span>
            <b>{formatAmount(wallet.stars, 'stars')}</b>
          </button>
          <button
            type="button"
            className={`top-balance gram-balance ${activeCurrency === 'gram' ? 'active' : ''}`}
            onClick={() => onCurrencyChange('gram')}
            aria-label={`Демо-баланс GRAM: ${formatAmount(wallet.gram, 'gram')}`}
            title="GRAM на TON · демо"
          >
            <span className="top-coin gram-coin"><Gem size={13} /></span>
            <b>{formatAmount(wallet.gram, 'gram')}</b>
          </button>
        </div>
        <button type="button" className="deposit-button" onClick={onDeposit}>
          <Plus size={14} strokeWidth={3} />
          <span>Пополнить</span>
        </button>
        <button type="button" className="avatar-button" onClick={onProfile} aria-label="Профиль">
          <UserRound size={18} />
        </button>
      </div>
    </header>
  );
}

function BottomNav({
  page,
  onNavigate,
}: {
  page: Page;
  onNavigate: (page: Page) => void;
}) {
  const activePage: Page = ['upgrade', 'mansion', 'plinko'].includes(page) ? 'home' : page;
  const items: { page: Page; label: string; icon: typeof Home }[] = [
    { page: 'home', label: 'Игры', icon: Home },
    { page: 'cases', label: 'Кейсы', icon: Package },
    { page: 'collection', label: 'Коллекция', icon: Gift },
    { page: 'profile', label: 'Профиль', icon: UserRound },
  ];
  return (
    <nav className="bottom-nav" aria-label="Основная навигация">
      {items.map(({ page: itemPage, label, icon: Icon }) => (
        <button
          key={itemPage}
          type="button"
          className={`nav-item ${activePage === itemPage ? 'active' : ''} ${itemPage === 'home' ? 'nav-home' : ''}`}
          onClick={() => onNavigate(itemPage)}
          aria-current={activePage === itemPage ? 'page' : undefined}
        >
          <span className="nav-icon"><Icon size={19} strokeWidth={activePage === itemPage ? 2.5 : 1.9} /></span>
          <span>{label}</span>
        </button>
      ))}
      <span className="home-indicator" aria-hidden="true" />
    </nav>
  );
}

function GameTile({
  page,
  title,
  subtitle,
  badge,
  image,
  className,
  icon: Icon,
  onClick,
}: (typeof gameCards)[number] & { onClick: () => void }) {
  return (
    <button type="button" className={`game-tile ${className}`} onClick={onClick}>
      <span className="game-tile-top">
        <span className="game-tile-icon"><Icon size={15} /></span>
        <span className="game-tile-badge">{badge}</span>
      </span>
      <img className="game-tile-art" src={image} alt="" loading="lazy" />
      <span className="game-tile-copy">
        <span className="game-tile-subtitle">{subtitle}</span>
        <strong>{title}</strong>
      </span>
      <span className="game-tile-footer">
        <span>{page === 'upgrade' ? 'Выбрать предмет' : page === 'cases' ? 'Найти дроп' : page === 'mansion' ? 'Войти в особняк' : 'Запустить шар'}</span>
        <span className="tile-arrow"><ArrowRight size={15} /></span>
      </span>
    </button>
  );
}

function HomePage({
  displayName,
  inventory,
  onOpenGame,
}: {
  displayName: string;
  inventory: OwnedGift[];
  onOpenGame: (page: Page) => void;
}) {
  return (
    <div className="home-page page-enter">
      <div className="home-intro">
        <div>
          <span className="eyebrow">ПРИВЕТ, КОЛЛЕКЦИОНЕР</span>
          <h1>{displayName}</h1>
        </div>
        <div className="online-pill demo-online"><span /> DEMO DROP</div>
      </div>
      <DemoNotice compact />
      <button className="featured-banner" type="button" onClick={() => onOpenGame('cases')}>
        <span className="banner-shine" />
        <span className="banner-copy">
          <span className="banner-kicker"><Sparkles size={12} /> КОЛЛЕКЦИОННЫЕ ПОДАРКИ</span>
          <strong>Лови свой<br /><em>легендарный</em> дроп</strong>
          <span className="banner-action">Открыть кейсы <ArrowRight size={14} /></span>
        </span>
        <span className="banner-art-wrap">
          <span className="banner-orbit orbit-one" />
          <span className="banner-orbit orbit-two" />
          <img src={publicAsset('gifts/durovs-cap.webp')} alt="Коллекционный подарок Durov's Cap" />
        </span>
        <span className="banner-caption">TON<br />COLLECTIBLES</span>
      </button>

      <div className="section-heading">
        <div>
          <span className="eyebrow">ЧЕТЫРЕ СПОСОБА ИГРАТЬ</span>
          <h2>Выбери игру</h2>
        </div>
        <span className="section-count">04 <span>режима</span></span>
      </div>
      <div className="game-grid">
        {gameCards.map((game) => (
          <GameTile key={game.page} {...game} onClick={() => onOpenGame(game.page)} />
        ))}
      </div>

      <section className="recent-section">
        <div className="section-heading compact-heading">
          <div>
            <span className="eyebrow">ИЗ ТВОЕЙ КОЛЛЕКЦИИ</span>
            <h2>Последний лут</h2>
          </div>
          <button type="button" className="text-link" onClick={() => onOpenGame('collection')}>
            Все <ChevronRight size={15} />
          </button>
        </div>
        <div className="recent-row">
          {inventory.slice(0, 4).map((item) => (
            <div className="recent-gift" key={item.ownedId}>
              <span className={`recent-gift-art rarity-${item.rarity}`}>
                <img src={item.image} alt={item.name} loading="lazy" />
              </span>
              <span className="recent-gift-name">{item.name}</span>
              <span className="recent-gift-value"><Star size={10} fill="currentColor" /> {item.stars}</span>
            </div>
          ))}
        </div>
      </section>
      <p className="page-footnote">Коллекция и балансы сохраняются только в этом браузере.</p>
    </div>
  );
}

function GiftArtwork({ gift, className = '' }: { gift: GiftItem; className?: string }) {
  return (
    <span className={`gift-artwork rarity-${gift.rarity} ${className}`}>
      <img src={gift.image} alt={gift.name} loading="lazy" />
      <span className="gift-artwork-shine" />
    </span>
  );
}

function CasesPage({
  currency,
  wallet,
  onCurrencyChange,
  onOpenCase,
}: {
  currency: Currency;
  wallet: Wallet;
  onCurrencyChange: (currency: Currency) => void;
  onOpenCase: (lootCase: LootCase) => void;
}) {
  return (
    <div className="game-page page-enter">
      <PageHeader
        eyebrow="СЕРИЯ 01 · СЛУЧАЙНЫЙ ЛУТ"
        title="Кейсы"
        subtitle="Открывай коробки и собирай подарки Telegram"
        onBack={() => window.dispatchEvent(new CustomEvent('gramloot:navigate-home'))}
        icon={<Package size={20} />}
      />
      <DemoNotice />
      <div className="balance-line">
        <div><span className="eyebrow">ВАЛЮТА ОТКРЫТИЯ</span><p>Твой демо-баланс: <b><CurrencyText amount={wallet[currency]} currency={currency} /></b></p></div>
        <CurrencySwitch value={currency} onChange={onCurrencyChange} />
      </div>
      <div className="case-list">
        {CASES.map((lootCase, index) => (
          <article className={`case-card case-${lootCase.accent}`} key={lootCase.id}>
            <div className="case-card-art">
              <span className="case-art-glow" />
              <img src={lootCase.image} alt="" loading="lazy" />
              <span className="case-index">0{index + 1}</span>
              <span className="case-drop-count"><Gift size={12} /> {lootCase.drops.length} предметов</span>
            </div>
            <div className="case-card-main">
              <span className="eyebrow">GRAMLOOT CASE</span>
              <h2>{lootCase.name}</h2>
              <p>{lootCase.subtitle}</p>
              <div className="case-drops-preview">
                {lootCase.drops.slice(0, 4).map((drop) => {
                  const gift = getGift(drop.giftId);
                  return <span key={drop.giftId} title={gift.name}><img src={gift.image} alt={gift.name} /></span>;
                })}
                {lootCase.drops.length > 4 && <small>+{lootCase.drops.length - 4}</small>}
              </div>
              <details className="case-odds">
                <summary>Шансы выпадения <ChevronRight size={12} /></summary>
                <div className="case-odds-list">
                  {lootCase.drops.map((drop) => {
                    const gift = getGift(drop.giftId);
                    return <div key={drop.giftId}><span>{gift.name}</span><b>{drop.weight}%</b></div>;
                  })}
                </div>
              </details>
              <div className="case-card-bottom">
                <span className="case-price-label">Цена открытия</span>
                <button type="button" className="button-gold case-open-button" onClick={() => onOpenCase(lootCase)}>
                  <span>Открыть</span>
                  <span className="button-price">
                    {currency === 'stars' ? <Star size={12} fill="currentColor" /> : <Gem size={12} />}
                    {formatAmount(lootCase[currency], currency)}
                  </span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      <div className="odds-note"><Info size={15} /><span>Вероятности указаны в таблице лута каждого кейса. Результаты этого прототипа генерируются локально.</span></div>
    </div>
  );
}

function UpgradePage({
  inventory,
  currency,
  onCurrencyChange,
  onUpgrade,
  onOpenCases,
}: {
  inventory: OwnedGift[];
  currency: Currency;
  onCurrencyChange: (currency: Currency) => void;
  onUpgrade: (source: OwnedGift, target: GiftItem, chance: number) => UpgradeOutcome;
  onOpenCases: () => void;
}) {
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('heart-locket');
  const [outcome, setOutcome] = useState<UpgradeOutcome | null>(null);
  const source = inventory.find((item) => item.ownedId === sourceId) ?? inventory[0];
  const targetOptions = GIFTS.filter((gift) => gift.id !== source?.id && gift.stars > (source?.stars ?? 0));
  const target = targetOptions.find((gift) => gift.id === targetId) ?? targetOptions[0];
  const chance = source && target ? Math.max(9, Math.min(87, Math.round((source.stars / target.stars) * 86))) : 0;
  const fee = UPGRADE_FEE[currency];

  const runUpgrade = () => {
    if (!source || !target) return;
    const result = onUpgrade(source, target, chance);
    setOutcome(result);
  };

  return (
    <div className="game-page page-enter">
      <PageHeader
        eyebrow="СОБЕРИ ЛУЧШУЮ КОЛЛЕКЦИЮ"
        title="Апгрейдер"
        subtitle="Рискни предметом ради более редкого подарка"
        onBack={() => window.dispatchEvent(new CustomEvent('gramloot:navigate-home'))}
        icon={<Sparkles size={20} />}
      />
      <DemoNotice />
      <div className="balance-line">
        <span className="eyebrow">КОМИССИЯ ЗА ПОПЫТКУ</span>
        <CurrencySwitch value={currency} onChange={onCurrencyChange} />
      </div>
      {inventory.length === 0 ? (
        <div className="empty-card">
          <span className="empty-icon"><Gift size={24} /></span>
          <h2>Нечего улучшать</h2>
          <p>Открой кейс, чтобы получить первый предмет в демо-коллекцию.</p>
          <button type="button" className="button-gold" onClick={onOpenCases}>К кейсам <ArrowRight size={16} /></button>
        </div>
      ) : (
        <>
          <section className="upgrade-machine">
            <span className="machine-orbit" />
            <div className="upgrade-items">
              <div className="upgrade-slot source-slot">
                {source ? <GiftArtwork gift={source} /> : <span className="slot-empty"><Gift size={24} /></span>}
                <span className="slot-label">ТВОЙ ПРЕДМЕТ</span>
                <strong>{source?.name ?? 'Выбери предмет'}</strong>
                {source && <CurrencyText amount={source.stars} currency="stars" />}
              </div>
              <div className="upgrade-arrow"><ArrowRight size={21} /><span>UP</span></div>
              <div className="upgrade-slot target-slot">
                {target ? <GiftArtwork gift={target} /> : <span className="slot-empty"><Target size={24} /></span>}
                <span className="slot-label">ЦЕЛЬ</span>
                <strong>{target?.name ?? 'Выбери цель'}</strong>
                {target && <CurrencyText amount={target.stars} currency="stars" />}
              </div>
            </div>
            <div className="chance-wrap">
              <span className="chance-dial" style={{ '--chance': `${chance}%` } as CSSProperties}>
                <span>{chance}<small>%</small></span>
              </span>
              <div><span className="eyebrow">ШАНС УСПЕХА</span><strong>Чем ценнее цель — тем ниже шанс</strong></div>
            </div>
            <button type="button" className="button-gold upgrade-button" onClick={runUpgrade} disabled={!source || !target}>
              <Zap size={16} fill="currentColor" />
              <span>Прокачать</span>
              <span className="button-price"><CurrencyMark currency={currency} size={13} /> {formatAmount(fee, currency)}</span>
            </button>
            <p className="machine-footnote">При неудаче исходный предмет сгорает · демо-режим</p>
          </section>

          <section className="selection-section">
            <div className="section-heading compact-heading">
              <div><span className="eyebrow">ШАГ 01</span><h2>Выбери предмет</h2></div>
              <span className="selection-count">{inventory.length} шт.</span>
            </div>
            <div className="selectable-gifts horizontal-scroll">
              {inventory.map((item) => (
                <button
                  type="button"
                  key={item.ownedId}
                  className={`selectable-gift ${source?.ownedId === item.ownedId ? 'selected' : ''}`}
                  onClick={() => { setSourceId(item.ownedId); setOutcome(null); }}
                >
                  <GiftArtwork gift={item} />
                  <strong>{item.name}</strong>
                  <span><Star size={11} fill="currentColor" /> {item.stars}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="selection-section target-section">
            <div className="section-heading compact-heading">
              <div><span className="eyebrow">ШАГ 02</span><h2>Цель апгрейда</h2></div>
              <span className="selection-count">{targetOptions.length} цели</span>
            </div>
            <div className="selectable-gifts target-grid">
              {targetOptions.slice(0, 6).map((gift) => (
                <button
                  type="button"
                  key={gift.id}
                  className={`selectable-gift ${target?.id === gift.id ? 'selected' : ''}`}
                  onClick={() => { setTargetId(gift.id); setOutcome(null); }}
                >
                  <GiftArtwork gift={gift} />
                  <strong>{gift.name}</strong>
                  <span><Star size={11} fill="currentColor" /> {gift.stars}</span>
                </button>
              ))}
            </div>
          </section>
          {outcome && (
            <div className={`result-banner ${outcome}`}>
              <span className="result-banner-icon">{outcome === 'won' ? <Check size={18} /> : outcome === 'lost' ? <X size={18} /> : <Info size={18} />}</span>
              <div>
                <strong>{outcome === 'won' ? 'Апгрейд удался!' : outcome === 'lost' ? 'Не повезло в этот раз' : 'Недостаточно демо-баланса'}</strong>
                <p>{outcome === 'won' ? `Новый предмет ${target?.name ?? ''} уже в коллекции.` : outcome === 'lost' ? 'Исходный предмет удалён из демо-коллекции.' : 'Попробуй пополнить демонстрационный баланс.'}</p>
              </div>
            </div>
          )}
        </>
      )}
      <p className="page-footnote">Шансы в прототипе заданы клиентской логикой и не являются механикой реального сервиса.</p>
    </div>
  );
}

function CollectionPage({ inventory, onPlay }: { inventory: OwnedGift[]; onPlay: () => void }) {
  return (
    <div className="game-page page-enter">
      <PageHeader
        eyebrow="ТВОИ ПРЕДМЕТЫ"
        title="Коллекция"
        subtitle={`${inventory.length} ${inventory.length === 1 ? 'подарок' : 'подарка'} в демо-инвентаре`}
        onBack={onPlay}
        icon={<Gift size={20} />}
      />
      <DemoNotice />
      {inventory.length > 0 ? (
        <>
          <div className="collection-stats">
            <div><span>ПРЕДМЕТОВ</span><strong>{inventory.length.toString().padStart(2, '0')}</strong></div>
            <div><span>ОЦЕНКА ЛУТА</span><strong><Star size={15} fill="currentColor" /> {inventory.reduce((total, item) => total + item.stars, 0).toLocaleString('ru-RU')}</strong></div>
            <div><span>СЕТЬ</span><strong><Gem size={14} /> TON</strong></div>
          </div>
          <div className="collection-grid">
            {inventory.map((item) => (
              <article className={`collection-card rarity-${item.rarity}`} key={item.ownedId}>
                <GiftArtwork gift={item} />
                <div className="collection-card-copy">
                  <span className={`rarity-label ${item.rarity}`}>{rarityLabel(item.rarity)}</span>
                  <h2>{item.name}</h2>
                  <p>{item.collection} <span>·</span> {item.serial}</p>
                  <div className="collection-card-value"><CurrencyText amount={item.stars} currency="stars" /><span className="chain-tag"><Gem size={11} /> TON</span></div>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <div className="empty-card collection-empty">
          <span className="empty-icon"><Gift size={24} /></span>
          <h2>Коллекция пока пуста</h2>
          <p>Открой кейс, чтобы получить первый коллекционный предмет.</p>
          <button type="button" className="button-gold" onClick={onPlay}>К играм <ArrowRight size={16} /></button>
        </div>
      )}
      <div className="collection-note"><Info size={15} /><span>Это локальная демо-коллекция. Предметы не находятся на вашем Telegram-аккаунте или TON-кошельке.</span></div>
    </div>
  );
}

function MansionPage({
  state,
  currency,
  wallet,
  onCurrencyChange,
  onStart,
  onChooseDoor,
}: {
  state: MansionState;
  currency: Currency;
  wallet: Wallet;
  onCurrencyChange: (currency: Currency) => void;
  onStart: () => void;
  onChooseDoor: (door: number) => void;
}) {
  const entry = MANSION_ENTRY[currency];
  const multiplier = ['x1.00', 'x1.35', 'x1.9', 'x2.8', 'x4.4', 'x7.5'][Math.min(state.floor, 5)];
  const canPlay = state.status !== 'active';

  return (
    <div className="game-page page-enter">
      <PageHeader
        eyebrow="ВЫБЕРИ ДВЕРЬ · ПОДНИМАЙСЯ ВЫШЕ"
        title="Особняк"
        subtitle="На каждом этаже одна ловушка — найди безопасный путь"
        onBack={() => window.dispatchEvent(new CustomEvent('gramloot:navigate-home'))}
        icon={<DoorOpen size={20} />}
      />
      <DemoNotice />
      <div className="mansion-hero">
        <div className="mansion-moon" />
        <div className="mansion-stars">✦　·　✧　·　✦</div>
        <div className="mansion-building">
          <div className="mansion-roof"><span /></div>
          {[0, 1, 2].map((row) => (
            <div className="mansion-window-row" key={row}>
              <span /><span /><span />
            </div>
          ))}
          <div className="mansion-door"><DoorOpen size={24} /></div>
        </div>
        <div className="mansion-hero-caption"><span>THE GRAMLOOT</span><strong>MANOR</strong><small>5 этажей · 1 ложная дверь</small></div>
      </div>
      <div className="mansion-status-card">
        <div><span className="eyebrow">ПРОГРЕСС ЗАБЕГА</span><strong>{state.status === 'won' ? 'Особняк пройден!' : state.status === 'lost' ? 'Забег завершён' : `${state.floor} / 5 этажей`}</strong></div>
        <span className="mansion-multiplier">{multiplier}</span>
      </div>
      <div className="balance-line mansion-currency-line">
        <p>Вход: <b><CurrencyText amount={entry} currency={currency} /></b><span className="available-balance"> · баланс {formatAmount(wallet[currency], currency)} {currencySymbol(currency)}</span></p>
        <CurrencySwitch value={currency} onChange={onCurrencyChange} />
      </div>
      <div className="mansion-floors">
        {Array.from({ length: 5 }, (_, floor) => {
          const passed = floor < state.floor;
          const current = state.status === 'active' && floor === state.floor;
          const revealed = passed || (floor === state.floor && state.status === 'lost') || state.status === 'won';
          return (
            <div className={`mansion-floor ${current ? 'current' : ''} ${passed ? 'passed' : ''}`} key={floor}>
              <span className="floor-number">{String(5 - floor).padStart(2, '0')}<small>ЭТАЖ</small></span>
              <div className="floor-doors">
                {[0, 1, 2].map((door) => {
                  const isTrap = state.trapDoors[floor] === door;
                  const chosen = state.choices[floor] === door;
                  const className = revealed ? (isTrap ? 'trap' : 'safe') : current ? 'available' : 'locked';
                  return (
                    <button
                      type="button"
                      key={door}
                      className={`floor-door ${className} ${chosen ? 'chosen' : ''}`}
                      disabled={!current}
                      onClick={() => onChooseDoor(door)}
                      aria-label={`Этаж ${5 - floor}, дверь ${door + 1}`}
                    >
                      {revealed ? (isTrap ? <X size={16} /> : <Check size={16} />) : current ? <DoorOpen size={17} /> : <LockKeyhole size={14} />}
                    </button>
                  );
                })}
              </div>
              <span className={`floor-state ${passed ? 'complete' : current ? 'choose' : ''}`}>{passed ? 'ПРОЙДЕН' : current ? 'ТВОЙ ХОД' : 'ЗАКРЫТО'}</span>
            </div>
          );
        })}
      </div>
      {state.status === 'won' && state.reward && (
        <div className="mansion-reward">
          <GiftArtwork gift={state.reward} />
          <div><span className="eyebrow">ПЯТЫЙ ЭТАЖ ПРОЙДЕН</span><strong>{state.reward.name}</strong><p>Награда добавлена в демо-коллекцию</p></div>
          <BadgeCheck size={20} />
        </div>
      )}
      {state.status === 'lost' && (
        <div className="result-banner lost"><span className="result-banner-icon"><X size={18} /></span><div><strong>Ловушка сработала</strong><p>Предметов за этот заход не начислено. Попробуй снова в демо-режиме.</p></div></div>
      )}
      <div className="mansion-controls">
        {canPlay ? (
          <button type="button" className="button-gold mansion-start" onClick={onStart}>
            {state.status === 'won' ? <Sparkles size={16} /> : <DoorOpen size={16} />}
            <span>{state.status === 'idle' ? 'Начать забег' : 'Новый забег'}</span>
            <span className="button-price"><CurrencyMark currency={currency} size={13} /> {formatAmount(entry, currency)}</span>
          </button>
        ) : (
          <div className="choose-door-prompt"><DoorOpen size={17} /><span>Выбери одну из трёх дверей на {5 - state.floor}-м этаже</span></div>
        )}
        <p>На каждом этаже безопасны 2 двери из 3. Правила одинаковы для всех попыток.</p>
      </div>
    </div>
  );
}

function PlinkoPage({
  currency,
  wallet,
  onCurrencyChange,
  onCharge,
  onPayout,
  onInsufficient,
}: {
  currency: Currency;
  wallet: Wallet;
  onCurrencyChange: (currency: Currency) => void;
  onCharge: (currency: Currency, amount: number) => boolean;
  onPayout: (currency: Currency, amount: number) => void;
  onInsufficient: () => void;
}) {
  const [risk, setRisk] = useState<'low' | 'medium' | 'high'>('medium');
  const [betStars, setBetStars] = useState(10);
  const [betGram, setBetGram] = useState(0.25);
  const [ballPosition, setBallPosition] = useState(4);
  const [ballRow, setBallRow] = useState(0);
  const [dropping, setDropping] = useState(false);
  const [result, setResult] = useState<{ multiplier: number; payout: number } | null>(null);
  const bet = currency === 'stars' ? betStars : betGram;
  const setBet = currency === 'stars' ? setBetStars : setBetGram;
  const multipliers = PLINKO_MULTIPLIERS[risk];

  const dropBall = async () => {
    if (dropping) return;
    if (!onCharge(currency, bet)) {
      onInsufficient();
      return;
    }
    telegramImpact('light');
    setDropping(true);
    setResult(null);
    setBallPosition(0);
    setBallRow(0);
    let slot = 0;
    for (let row = 1; row <= 8; row += 1) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 115));
      const move = Math.random() < 0.5 ? 0 : 1;
      slot += move;
      setBallPosition(slot);
      setBallRow(row);
    }
    const multiplierValue = multipliers[slot];
    const payout = roundMoney(bet * multiplierValue);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 320));
    onPayout(currency, payout);
    telegramFeedback(multiplierValue > 1 ? 'success' : 'warning');
    setResult({ multiplier: multiplierValue, payout });
    setDropping(false);
  };

  return (
    <div className="game-page page-enter">
      <PageHeader
        eyebrow="БРОСЬ ШАР · ЛОВИ МНОЖИТЕЛЬ"
        title="Плинко"
        subtitle="Один шар, восемь рядов и девять ячеек награды"
        onBack={() => window.dispatchEvent(new CustomEvent('gramloot:navigate-home'))}
        icon={<Target size={20} />}
      />
      <DemoNotice />
      <div className="plinko-toolbar">
        <CurrencySwitch value={currency} onChange={onCurrencyChange} />
        <span className="plinko-wallet"><span>БАЛАНС</span><CurrencyText amount={wallet[currency]} currency={currency} /></span>
      </div>
      <div className="risk-switch">
        {(['low', 'medium', 'high'] as const).map((level) => (
          <button type="button" key={level} className={risk === level ? 'active' : ''} onClick={() => { if (!dropping) setRisk(level); }}>
            {level === 'low' ? 'НИЗКИЙ РИСК' : level === 'medium' ? 'СРЕДНИЙ' : 'ВЫСОКИЙ РИСК'}
          </button>
        ))}
      </div>
      <div className={`plinko-board risk-${risk} ${dropping ? 'is-dropping' : ''}`}>
        <span className="board-label board-label-left">TON<br />DROP</span>
        <span className="board-label board-label-right">LUCK<br />ZONE</span>
        <div
          className="plinko-ball"
          style={{ left: `${50 + (ballPosition - ballRow / 2) * 10}%`, top: `${6 + ballRow * 9.2}%` }}
        ><Gem size={16} fill="currentColor" /></div>
        <div className="plinko-pins">
          {Array.from({ length: 8 }, (_, row) => (
            <div className="pin-row" key={row} style={{ width: `${46 + row * 6.3}%` }}>
              {Array.from({ length: row + 3 }, (_, pin) => <span className="plinko-pin" key={pin} />)}
            </div>
          ))}
        </div>
        <div className="plinko-slots">
          {multipliers.map((value, index) => (
            <span className={`${value >= 5 ? 'hot' : value <= 0.5 ? 'cold' : ''} ${result && index === ballPosition ? 'landed' : ''}`} key={`${index}-${value}`}>
              x{value}
            </span>
          ))}
        </div>
      </div>
      <div className="plinko-result-row" aria-live="polite">
        {dropping ? (
          <span className="rolling-text"><LoaderCircle size={15} /> Шар в полёте…</span>
        ) : result ? (
          <span className={`rolling-text ${result.multiplier > 1 ? 'win' : 'neutral'}`}>
            <Sparkles size={15} /> x{result.multiplier} · начислено {formatAmount(result.payout, currency)} {currencySymbol(currency)}
          </span>
        ) : (
          <span className="rolling-text muted"><Info size={15} /> Все ставки и начисления — только демо</span>
        )}
      </div>
      <div className="bet-panel">
        <div className="section-heading compact-heading">
          <div><span className="eyebrow">РАЗМЕР СТАВКИ</span><h2>Выбери сумму</h2></div>
          <span className="bet-value"><CurrencyText amount={bet} currency={currency} /></span>
        </div>
        <div className="bet-presets">
          {(currency === 'stars' ? [5, 10, 25, 50] : [0.1, 0.25, 0.5, 1]).map((value) => (
            <button type="button" key={value} className={bet === value ? 'active' : ''} onClick={() => setBet(value)}>
              {currency === 'stars' ? <Star size={12} fill="currentColor" /> : <Gem size={12} />}
              {formatAmount(value, currency)}
            </button>
          ))}
        </div>
        <button type="button" className="button-gold plinko-drop-button" onClick={dropBall} disabled={dropping}>
          {dropping ? <LoaderCircle size={16} className="spin" /> : <ArrowDownRight size={17} />}
          <span>{dropping ? 'Шар падает' : 'Уронить шар'}</span>
          <span className="button-price">{formatAmount(bet, currency)} {currency === 'stars' ? '⭐' : 'GRAM'}</span>
        </button>
      </div>
      <p className="page-footnote">Множители показывают тестовую механику. Баланс не является платёжным средством.</p>
    </div>
  );
}

function ProfilePage({
  wallet,
  inventory,
  displayName,
  onDeposit,
  onReset,
}: {
  wallet: Wallet;
  inventory: OwnedGift[];
  displayName: string;
  onDeposit: () => void;
  onReset: () => void;
}) {
  return (
    <div className="game-page page-enter">
      <PageHeader
        eyebrow="ТВОЙ АККАУНТ"
        title="Профиль"
        subtitle="Собирай подарки и пробуй режимы"
        onBack={() => window.dispatchEvent(new CustomEvent('gramloot:navigate-home'))}
        icon={<UserRound size={20} />}
      />
      <DemoNotice />
      <section className="profile-card">
        <div className="profile-avatar"><UserRound size={27} /></div>
        <div><span className="eyebrow">GRAMLOOT PLAYER</span><h2>{displayName}</h2><p>Демо-профиль · Telegram Mini App</p></div>
        <span className="profile-level"><Sparkles size={13} /> LVL 01</span>
      </section>
      <section className="profile-wallet-card">
        <div className="section-heading compact-heading">
          <div><span className="eyebrow">ТВОЙ БАЛАНС</span><h2>Кошелёк</h2></div>
          <button type="button" className="tiny-help" title="Демо-кошелёк"><CircleHelp size={16} /></button>
        </div>
        <div className="profile-currencies">
          <div className="profile-currency stars"><span><Star size={15} fill="currentColor" /> Telegram Stars</span><strong>{formatAmount(wallet.stars, 'stars')}</strong></div>
          <div className="profile-currency gram"><span><Gem size={15} /> GRAM · TON</span><strong>{formatAmount(wallet.gram, 'gram')}</strong></div>
        </div>
        <button type="button" className="button-gold profile-deposit" onClick={onDeposit}><Plus size={16} /> Пополнить демо-баланс</button>
        <p className="profile-wallet-note">Реальные оплаты через Telegram Stars и TonConnect здесь пока не отправляются.</p>
      </section>
      <section className="profile-stat-grid">
        <div><span className="eyebrow">ПОДАРКИ</span><strong>{inventory.length}</strong><small>в коллекции</small></div>
        <div><span className="eyebrow">ИГРЫ</span><strong>04</strong><small>доступно</small></div>
        <div><span className="eyebrow">СЕТЬ</span><strong>TON</strong><small>GRAM · preview</small></div>
      </section>
      <button type="button" className="reset-demo-button" onClick={onReset}><span><WalletCards size={17} /> Сбросить демо-прогресс</span><ArrowRight size={16} /></button>
      <div className="profile-responsible"><ShieldCheck size={16} /><span>Здесь нет подключения реального кошелька, пополнения или вывода средств.</span></div>
    </div>
  );
}

function ModalFrame({
  title,
  kicker,
  onClose,
  children,
  className = '',
}: {
  title: string;
  kicker: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`modal-card ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-grabber" />
        <button type="button" className="modal-close" onClick={onClose} aria-label="Закрыть окно"><X size={18} /></button>
        <span className="eyebrow">{kicker}</span>
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  );
}

function DepositModal({
  initialCurrency,
  wallet,
  onClose,
  onDemoTopUp,
}: {
  initialCurrency: Currency;
  wallet: Wallet;
  onClose: () => void;
  onDemoTopUp: (currency: Currency) => void;
}) {
  const [selected, setSelected] = useState<Currency>(initialCurrency);
  return (
    <ModalFrame title="Пополнить баланс" kicker="ТОЛЬКО ДЕМО-РЕЖИМ" onClose={onClose} className="deposit-modal">
      <p className="modal-lead">Выбери валюту, с которой хочешь играть. Сейчас все операции остаются внутри этого браузера.</p>
      <div className="deposit-balance-row">
        <div><span>Telegram Stars</span><strong><Star size={15} fill="currentColor" /> {formatAmount(wallet.stars, 'stars')}</strong></div>
        <div><span>GRAM · TON</span><strong><Gem size={15} /> {formatAmount(wallet.gram, 'gram')}</strong></div>
      </div>
      <div className="deposit-choice-grid">
        <button type="button" className={selected === 'stars' ? 'active' : ''} onClick={() => setSelected('stars')}>
          <span className="deposit-choice-icon star-choice"><Star size={19} fill="currentColor" /></span>
          <span><strong>Telegram Stars</strong><small>Внутриигровая валюта</small></span>
          {selected === 'stars' && <Check size={16} />}
        </button>
        <button type="button" className={selected === 'gram' ? 'active' : ''} onClick={() => setSelected('gram')}>
          <span className="deposit-choice-icon gram-choice"><Gem size={19} /></span>
          <span><strong>GRAM · TON</strong><small>Jetton в сети TON</small></span>
          {selected === 'gram' && <Check size={16} />}
        </button>
      </div>
      <div className="integration-callout">
        <Info size={17} />
        <p>{selected === 'stars' ? 'Реальные Stars подключаются через invoice-link Telegram-бота и серверную проверку платежа.' : 'Реальный GRAM подключается через TonConnect и проверку jetton-транзакции на сервере.'}</p>
      </div>
      <button type="button" className="button-gold modal-primary" onClick={() => onDemoTopUp(selected)}>
        <Plus size={17} /> Добавить {selected === 'stars' ? '+100 ⭐' : '+2 GRAM'} в демо
      </button>
      <p className="modal-footnote">Пробное пополнение не списывает деньги и не создаёт транзакцию.</p>
    </ModalFrame>
  );
}

function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalFrame title="Как работает GramLoot" kicker="МИНИ-ПРИЛОЖЕНИЕ · PREVIEW" onClose={onClose}>
      <div className="help-icon"><CircleHelp size={22} /></div>
      <p className="modal-lead">Это интерактивный прототип четырёх режимов: апгрейдер, кейсы, особняк и плинко.</p>
      <div className="help-list">
        <div><span>01</span><p>Все балансы и результаты — тестовые, они сохраняются локально.</p></div>
        <div><span>02</span><p>Для настоящих Stars нужен сервер Telegram-бота; для GRAM — проверенная jetton-интеграция TON.</p></div>
        <div><span>03</span><p>Реальные пополнения и вывод средств в этой версии отключены.</p></div>
      </div>
      <button type="button" className="button-gold modal-primary" onClick={onClose}>Понятно <ArrowRight size={16} /></button>
    </ModalFrame>
  );
}

function CaseRevealModal({
  reveal,
  onClose,
  onCollection,
}: {
  reveal: CaseReveal;
  onClose: () => void;
  onCollection: () => void;
}) {
  return (
    <ModalFrame title={reveal.status === 'rolling' ? 'Открываем кейс' : 'Твой дроп'} kicker={reveal.lootCase.name.toUpperCase()} onClose={onClose} className="case-reveal-modal">
      {reveal.status === 'rolling' ? (
        <div className="reveal-rolling-state">
          <div className="reveal-roulette">
            <div className="roulette-marker" />
            <div className="roulette-track">
              {[...GIFTS.slice(1, 7), ...GIFTS.slice(0, 3)].map((gift, index) => (
                <span className="roulette-gift" key={`${gift.id}-${index}`}><img src={gift.image} alt="" /></span>
              ))}
            </div>
          </div>
          <div className="rolling-label"><LoaderCircle size={16} className="spin" /> Ищем подарок внутри…</div>
          <p>Результат появится через мгновение</p>
        </div>
      ) : reveal.reward ? (
        <div className="reveal-result-state">
          <span className="reveal-confetti">✦　✧　✦</span>
          <GiftArtwork gift={reveal.reward} className="reveal-gift-art" />
          <span className={`rarity-label ${reveal.reward.rarity}`}>{rarityLabel(reveal.reward.rarity)}</span>
          <h3>{reveal.reward.name}</h3>
          <p>{reveal.reward.collection} <span>·</span> {reveal.reward.serial}</p>
          <div className="reveal-value"><CurrencyText amount={reveal.reward.stars} currency="stars" /><span>добавлен в демо-коллекцию</span></div>
          <button type="button" className="button-gold modal-primary" onClick={onCollection}>Посмотреть коллекцию <ArrowRight size={16} /></button>
        </div>
      ) : null}
    </ModalFrame>
  );
}

function App() {
  const [page, setPage] = useState<Page>('home');
  const [wallet, setWallet] = useState<Wallet>(readWallet);
  const [inventory, setInventory] = useState<OwnedGift[]>(readInventory);
  const [activeCurrency, setActiveCurrency] = useState<Currency>('stars');
  const [depositOpen, setDepositOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [caseReveal, setCaseReveal] = useState<CaseReveal | null>(null);
  const [toastMessage, setToastMessage] = useState('');
  const [mansionState, setMansionState] = useState<MansionState>({
    status: 'idle',
    floor: 0,
    trapDoors: [],
    choices: [],
    reward: null,
  });
  const toastTimeout = useRef<number | undefined>(undefined);
  const caseTimeout = useRef<number | undefined>(undefined);
  const telegram = useMemo(() => getTelegramWebApp(), []);
  const telegramUser = telegram?.initDataUnsafe?.user;
  const displayName = telegramUser?.first_name || (telegramUser?.username ? `@${telegramUser.username}` : 'Гость GramLoot');

  useEffect(() => {
    if (!telegram) return;
    telegram.ready?.();
    telegram.expand?.();
    telegram.setHeaderColor?.('#111112');
    telegram.setBackgroundColor?.('#111112');
  }, [telegram]);

  useEffect(() => {
    if (!telegram) return;
    if (page === 'home') {
      telegram.BackButton?.hide?.();
      return;
    }

    const goHome = () => setPage('home');
    telegram.BackButton?.onClick?.(goHome);
    telegram.BackButton?.show?.();
    return () => {
      telegram.BackButton?.offClick?.(goHome);
      telegram.BackButton?.hide?.();
    };
  }, [telegram, page]);

  useEffect(() => {
    try {
      window.localStorage.setItem('gramloot-demo-wallet', JSON.stringify(wallet));
      window.localStorage.setItem('gramloot-demo-inventory', JSON.stringify(inventory));
    } catch {
      // The demo keeps working without persistence if storage is blocked.
    }
  }, [wallet, inventory]);

  useEffect(() => {
    const onNavigateHome = () => setPage('home');
    window.addEventListener('gramloot:navigate-home', onNavigateHome);
    return () => window.removeEventListener('gramloot:navigate-home', onNavigateHome);
  }, []);

  useEffect(() => () => {
    if (toastTimeout.current) window.clearTimeout(toastTimeout.current);
    if (caseTimeout.current) window.clearTimeout(caseTimeout.current);
  }, []);

  const notify = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimeout.current) window.clearTimeout(toastTimeout.current);
    toastTimeout.current = window.setTimeout(() => setToastMessage(''), 2800);
  }, []);

  const setCurrency = (currency: Currency) => {
    telegram?.HapticFeedback?.selectionChanged?.();
    setActiveCurrency(currency);
  };

  const spendDemo = (currency: Currency, amount: number): boolean => {
    if (wallet[currency] + 0.000001 < amount) return false;
    setWallet((current) => ({ ...current, [currency]: roundMoney(Math.max(0, current[currency] - amount)) }));
    return true;
  };

  const addDemo = (currency: Currency, amount: number) => {
    setWallet((current) => ({ ...current, [currency]: roundMoney(current[currency] + amount) }));
  };

  const handleOpenCase = (lootCase: LootCase) => {
    if (!spendDemo(activeCurrency, lootCase[activeCurrency])) {
      notify(`Не хватает ${currencyName(activeCurrency)} для открытия.`);
      setDepositOpen(true);
      return;
    }
    telegramImpact('medium');
    setCaseReveal({ lootCase, status: 'rolling', reward: null });
    if (caseTimeout.current) window.clearTimeout(caseTimeout.current);
    caseTimeout.current = window.setTimeout(() => {
      const reward = makeOwnedGift(pickWeightedGift(lootCase.drops));
      setInventory((items) => [reward, ...items]);
      telegramFeedback('success');
      setCaseReveal({ lootCase, status: 'revealed', reward });
    }, 1850);
  };

  const handleUpgrade = (source: OwnedGift, target: GiftItem, chance: number): UpgradeOutcome => {
    if (!spendDemo(activeCurrency, UPGRADE_FEE[activeCurrency])) return 'insufficient';
    const won = Math.random() * 100 < chance;
    telegramImpact(won ? 'medium' : 'light');
    telegramFeedback(won ? 'success' : 'error');
    setInventory((items) => {
      const withoutSource = items.filter((item) => item.ownedId !== source.ownedId);
      return won ? [makeOwnedGift(target), ...withoutSource] : withoutSource;
    });
    return won ? 'won' : 'lost';
  };

  const startMansion = () => {
    if (!spendDemo(activeCurrency, MANSION_ENTRY[activeCurrency])) {
      notify(`Не хватает ${currencyName(activeCurrency)} для входа.`);
      setDepositOpen(true);
      return;
    }
    telegramImpact('medium');
    setMansionState({
      status: 'active',
      floor: 0,
      trapDoors: Array.from({ length: 5 }, () => Math.floor(Math.random() * 3)),
      choices: [],
      reward: null,
    });
  };

  const chooseMansionDoor = (door: number) => {
    if (mansionState.status !== 'active') return;
    const floor = mansionState.floor;
    const choices = [...mansionState.choices];
    choices[floor] = door;
    if (mansionState.trapDoors[floor] === door) {
      telegramFeedback('error');
      setMansionState({ ...mansionState, status: 'lost', choices });
      return;
    }
    telegramImpact('light');
    const nextFloor = floor + 1;
    if (nextFloor >= 5) {
      const reward = makeOwnedGift(GIFTS[Math.floor(5 + Math.random() * 4)]);
      telegramFeedback('success');
      setInventory((items) => [reward, ...items]);
      setMansionState({ ...mansionState, status: 'won', floor: 5, choices, reward });
      return;
    }
    setMansionState({ ...mansionState, floor: nextFloor, choices });
  };

  const chargePlinko = (currency: Currency, amount: number) => spendDemo(currency, amount);
  const payoutPlinko = (currency: Currency, amount: number) => addDemo(currency, amount);

  const handleDemoTopUp = (currency: Currency) => {
    const amount = currency === 'stars' ? 100 : 2;
    addDemo(currency, amount);
    telegramFeedback('success');
    setActiveCurrency(currency);
    setDepositOpen(false);
    notify(`+${formatAmount(amount, currency)} ${currencySymbol(currency)} добавлено в демо-баланс.`);
  };

  const resetDemo = () => {
    setWallet(STARTING_WALLET);
    setInventory(STARTING_INVENTORY);
    setMansionState({ status: 'idle', floor: 0, trapDoors: [], choices: [], reward: null });
    notify('Демо-прогресс сброшен. Удачной игры!');
  };

  const closeTelegramView = () => {
    if (telegram?.close) telegram.close();
    else notify('Это предпросмотр GramLoot — окно можно закрыть в браузере.');
  };

  return (
    <div className={`app-shell ${telegram ? 'telegram-mode' : ''}`}>
      <div className="background-glow glow-gold" />
      <div className="background-glow glow-violet" />
      <TopBar
        wallet={wallet}
        activeCurrency={activeCurrency}
        onCurrencyChange={setCurrency}
        onDeposit={() => setDepositOpen(true)}
        onProfile={() => setPage('profile')}
        onHelp={() => setHelpOpen(true)}
        onClose={closeTelegramView}
      />
      <main className="app-content">
        {page === 'home' && <HomePage displayName={displayName} inventory={inventory} onOpenGame={setPage} />}
        {page === 'cases' && <CasesPage currency={activeCurrency} wallet={wallet} onCurrencyChange={setCurrency} onOpenCase={handleOpenCase} />}
        {page === 'upgrade' && <UpgradePage inventory={inventory} currency={activeCurrency} onCurrencyChange={setCurrency} onUpgrade={handleUpgrade} onOpenCases={() => setPage('cases')} />}
        {page === 'mansion' && <MansionPage state={mansionState} currency={activeCurrency} wallet={wallet} onCurrencyChange={setCurrency} onStart={startMansion} onChooseDoor={chooseMansionDoor} />}
        {page === 'plinko' && <PlinkoPage currency={activeCurrency} wallet={wallet} onCurrencyChange={setCurrency} onCharge={chargePlinko} onPayout={payoutPlinko} onInsufficient={() => { notify(`Не хватает ${currencyName(activeCurrency)} для ставки.`); setDepositOpen(true); }} />}
        {page === 'collection' && <CollectionPage inventory={inventory} onPlay={() => setPage('home')} />}
        {page === 'profile' && <ProfilePage wallet={wallet} inventory={inventory} displayName={displayName} onDeposit={() => setDepositOpen(true)} onReset={resetDemo} />}
      </main>
      <BottomNav page={page} onNavigate={setPage} />
      {depositOpen && <DepositModal initialCurrency={activeCurrency} wallet={wallet} onClose={() => setDepositOpen(false)} onDemoTopUp={handleDemoTopUp} />}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
      {caseReveal && <CaseRevealModal reveal={caseReveal} onClose={() => { if (caseTimeout.current) window.clearTimeout(caseTimeout.current); setCaseReveal(null); }} onCollection={() => { setCaseReveal(null); setPage('collection'); }} />}
      <div className={`toast-message ${toastMessage ? 'visible' : ''}`} role="status" aria-live="polite">
        <span><Info size={15} /></span>{toastMessage}
      </div>
    </div>
  );
}

export default App;
