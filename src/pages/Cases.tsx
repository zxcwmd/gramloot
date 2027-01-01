import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Gift, Package, Lock, ChevronRight, Sparkles, Coins, ShoppingBag, History, Images, ExternalLink } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { CASES, ITEM_BY_ID, RARITY_META, type CaseDef } from '../lib/data';
import type { ItemTemplate, Rarity } from '../lib/types';
import { fmt } from '../lib/format';
import { ItemArt, ItemIcon, ItemVisual, RarityBadge } from '../components/ItemArt';
import { useNftCatalog, useCaseCollections, caseNftItems, resolveOwnedItem } from '../lib/nft';
import { PageHeader, Modal, CoinAmount, EmptyState, HistoryList } from '../components/UI';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/telegram';

/* ---------- логика рулетки ---------- */

function weightedRarity(weights: Record<Rarity, number>): Rarity {
  const entries = Object.entries(weights) as [Rarity, number][];
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * total;
  for (const [rarity, w] of entries) {
    r -= w;
    if (r <= 0) return rarity;
  }
  return 'common';
}

function rollItem(c: CaseDef, poolItems?: ItemTemplate[]): ItemTemplate {
  const rarity = weightedRarity(c.rarityWeights);
  const all = poolItems && poolItems.length > 0 ? poolItems : c.pool.map((id) => ITEM_BY_ID[id]).filter(Boolean);
  const inRarity = all.filter((i) => i && i.rarity === rarity);
  const pool = inRarity.length > 0 ? inRarity : all;
  return pool[Math.floor(Math.random() * pool.length)];
}

const CARD_W = 112;
const GAP = 12;
const STEP = CARD_W + GAP;

export default function Cases() {
  const { spend, addItem, recordRound, balance, save, pushToast, go, sellItem } = useGame();
  const [selected, setSelected] = useState<CaseDef>(CASES[1]);
  const [tab, setTab] = useState<'catalog' | 'inventory' | 'history'>('catalog');
  const [spinning, setSpinning] = useState(false);
  const [strip, setStrip] = useState<ItemTemplate[]>([]);
  const [offsetX, setOffsetX] = useState(0);
  const [wonItem, setWonItem] = useState<ItemTemplate | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [wonUid, setWonUid] = useState<string | null>(null);
  const [spinSession, setSpinSession] = useState(0);
  const nftCatalog = useNftCatalog();
  const caseCollectionsCfg = useCaseCollections();
  const trackRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<number | null>(null);

  // шанс мифика/легенды для подсказки в карточке
  const caseChances = useMemo(() => {
    return CASES.map((c) => {
      const total = Object.values(c.rarityWeights).reduce((a, b) => a + b, 0) || 1;
      return {
        epicPlus: ((c.rarityWeights.epic + c.rarityWeights.legendary + c.rarityWeights.mythic) / total) * 100,
        legendaryPlus: ((c.rarityWeights.legendary + c.rarityWeights.mythic) / total) * 100,
      };
    });
  }, []);

  const collectionsFor = useCallback(
    (c: CaseDef): string[] => {
      const configured = caseCollectionsCfg[c.id];
      return configured && configured.length > 0 ? configured : c.nftCollections;
    },
    [caseCollectionsCfg],
  );

  // В кейсах — NFT: модели и предметы коллекций кейса вместо базовых предметов GramLOOT.
  // Базовые предметы остаются только добивкой, если NFT-предметов меньше трёх.
  const effectivePool = useCallback(
    (c: CaseDef): ItemTemplate[] => {
      const base = c.pool.map((id) => ITEM_BY_ID[id]).filter(Boolean) as ItemTemplate[];
      const nftItems = caseNftItems(nftCatalog.records, collectionsFor(c));
      if (nftItems.length === 0) return base;
      if (nftItems.length >= 3) return nftItems;
      const pool = [...nftItems];
      for (const b of base) {
        if (pool.length >= 3) break;
        if (!b.nft && !pool.some((i) => i.id === b.id)) pool.push(b);
      }
      return pool;
    },
    [nftCatalog.records, collectionsFor],
  );

  const expected = useMemo(() => {
    // матожидание по фактическому (NFT) пулу кейса; пустая редкость = среднее по пулу (как фолбэк в rollItem)
    const map = new Map<string, number>();
    for (const c of CASES) {
      const total = Object.values(c.rarityWeights).reduce((a, b) => a + b, 0) || 1;
      const pool = effectivePool(c);
      const overallAvg = pool.length ? pool.reduce((a, i) => a + i.value, 0) / pool.length : 0;
      let ev = 0;
      for (const [rarity, w] of Object.entries(c.rarityWeights) as [Rarity, number][]) {
        const items = pool.filter((i) => i.rarity === rarity);
        const avg = items.length ? items.reduce((a, i) => a + i.value, 0) / items.length : overallAvg;
        ev += (w / total) * avg;
      }
      map.set(c.id, ev);
    }
    return map;
  }, [effectivePool]);

  const openCase = useCallback(
    (c: CaseDef) => {
      if (spinning) return;
      if (!spend(c.price)) {
        pushToast({ title: 'Не хватает монет', text: `Кейс стоит ${fmt(c.price)} — забери бонус в разделе «Бонусы»`, kind: 'lose' });
        haptic('error', save.settings.haptics);
        return;
      }
      sfx.spin(save.settings.sound);
      haptic('impact', save.settings.haptics);
      setWonItem(null);
      setShowResult(false);
      setWonUid(null);

      const poolItems = effectivePool(c);
      const winner = rollItem(c, poolItems);
      const COUNT = 42;
      const WIN_INDEX = 36;
      const newStrip: ItemTemplate[] = Array.from({ length: COUNT }, () => rollItem(c, poolItems));
      newStrip[WIN_INDEX] = winner;
      setStrip(newStrip);
      setSpinSession((v) => v + 1);
      setSpinning(true);
      setOffsetX(0);

      // центрируем выигрышную карточку с небольшим случайным сдвигом
      requestAnimationFrame(() => {
        const viewport = stripRef.current;
        if (!viewport) return;
        const vw = viewport.clientWidth;
        const jitter = (Math.random() - 0.5) * (CARD_W * 0.6);
        const target = -(WIN_INDEX * STEP + CARD_W / 2 - vw / 2 + jitter);
        setOffsetX(target);
      });

      const DURATION = 5200;
      const startAt = performance.now();
      const finish = () => {
        setSpinning(false);
        setWonItem(winner);
        const owned = addItem(winner.id, `Кейс «${c.name}»`, winner);
        setWonUid(owned.uid);
        recordRound({
          game: 'cases',
          bet: c.price,
          payout: winner.value,
          win: winner.value >= c.price,
          detail: `Кейс «${c.name}»: ${winner.name}`,
        });
        if (winner.rarity === 'mythic' || winner.rarity === 'legendary') sfx.bigWin(save.settings.sound);
        else if (winner.value >= c.price) sfx.win(save.settings.sound);
        else sfx.pop(save.settings.sound);
        haptic(winner.value >= c.price ? 'success' : 'click', save.settings.haptics);
        window.setTimeout(() => setShowResult(true), 450);
      };
      const watcher = window.setInterval(() => {
        if (performance.now() - startAt >= DURATION) {
          window.clearInterval(watcher);
          finish();
        }
      }, 120);
      animRef.current = watcher;
    },
    [spinning, spend, addItem, recordRound, pushToast, save.settings, effectivePool],
  );

  useEffect(() => {
    return () => {
      if (animRef.current) window.clearInterval(animRef.current);
    };
  }, []);

  const sellWon = () => {
    if (!wonUid) return;
    sellItem(wonUid);
    setShowResult(false);
    setWonItem(null);
    setWonUid(null);
  };

  return (
    <div>
      <PageHeader title="Кейсы" subtitle="Открывай рулетку и получай ценные предметы" icon={<Gift size={22} />} />

      <div className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 mb-4 text-xs font-semibold leading-relaxed ${
        nftCatalog.source === 'backend'
          ? 'bg-sky-500/10 border-sky-400/30 text-sky-200'
          : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
      }`}>
        <Images size={15} className="shrink-0 mt-0.5" />
        <span>
          {nftCatalog.source === 'backend' && <>Каталог Telegram NFT синхронизирован с сервером: <b>{nftCatalog.records.length} моделей(и)</b>. В рулетке — оригинальные изображения без фона на карточках GramLOOT.</>}
          {nftCatalog.source === 'backend-empty' && <>Сервер каталога подключён, но пуст. Показана ранее сохранённая витрина GramLOOT; оригиналы моделей появятся после синхронизации в админке.</>}
          {nftCatalog.source === 'unavailable' && <>Telegram NFT API сейчас недоступен — используется ранее сохранённый каталог GramLOOT (виртуальные копии без изображений оригиналов). {nftCatalog.error}</>}
          {nftCatalog.loading && 'Загружаю каталог Telegram NFT…'}
        </span>
      </div>

      {/* вкладки */}
      <div className="flex gap-2 mb-4 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'catalog', label: 'Каталог', icon: Package },
            { id: 'inventory', label: `Инвентарь (${save.inventory.length})`, icon: ShoppingBag },
            { id: 'history', label: 'История', icon: History },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 inline-flex items-center gap-2 px-4 h-10 rounded-full font-bold text-sm transition active:scale-95 ${
                active ? 'btn-primary text-white' : 'bg-panel border border-line text-muted hover:text-white'
              }`}
            >
              <Icon size={16} /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'history' && (
        <div className="bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
          <h3 className="font-extrabold mb-2">История открытия кейсов</h3>
          <HistoryList gameFilter="cases" limit={20} />
        </div>
      )}

      {tab === 'inventory' && (
        save.inventory.length === 0 ? (
          <EmptyState
            icon={<Package size={28} />}
            title="Инвентарь пуст"
            text="Открой первый кейс — предмет появится здесь. Его можно продать за монеты или использовать в апгрейде."
            action={
              <button onClick={() => setTab('catalog')} className="btn-primary text-white font-bold px-5 h-11 rounded-2xl inline-flex items-center gap-1.5 mt-1 active:scale-95">
                Открыть кейс <ChevronRight size={17} />
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {save.inventory.map((owned) => {
              const item = resolveOwnedItem(owned, nftCatalog.records);
              if (!item) return null;
              return (
                <motion.div key={owned.uid} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-panel2 border border-line rounded-2xl p-3 flex flex-col items-center text-center gap-2">
                  <ItemVisual item={item} records={nftCatalog.records} size={68} />
                  <div className="font-bold text-sm leading-tight line-clamp-2 min-h-[36px]">{item.name}</div>
                  <div className="text-[11px] text-soft line-clamp-1">{owned.source}</div>
                  <RarityBadge rarity={item.rarity} small />
                  <button
                    onClick={() => sellItem(owned.uid)}
                    className="mt-1 w-full h-9 rounded-xl bg-panel3 border border-line text-xs font-bold hover:border-amber-400/60 hover:text-amber-300 active:scale-95 transition"
                  >
                    Продать за {fmt(item.value)}
                  </button>
                </motion.div>
              );
            })}
          </div>
        )
      )}

      {tab === 'catalog' && (
        <>
          {/* Рулетка выбранного кейса */}
          <div className="relative overflow-hidden rounded-[28px] border border-accent/25 bg-gradient-to-b from-[#16263d] to-[#0e1a2c] p-5 sm:p-6 shadow-card mb-4">
            <div className="stars-bg absolute inset-0 opacity-40 pointer-events-none" />
            <div className="relative flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex items-center gap-4">
                <motion.div
                  animate={spinning ? { rotate: [0, -6, 6, 0] } : { y: [0, -5, 0] }}
                  transition={spinning ? { duration: 0.5, repeat: Infinity } : { duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <ItemVisual item={{ id: selected.id, name: selected.name, rarity: 'rare', value: selected.price, icon: selected.icon, hue: selected.hue, emoji: '🎁', nft: { collection: selected.nftCollections[0] ?? '', slug: '', sourceUrl: '' } }} records={nftCatalog.records} size={96} />
                </motion.div>
                <div>
                  <h2 className="text-xl font-black">{selected.name}</h2>
                  <p className="text-sm text-muted">{selected.tagline}</p>
                  <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                    <CoinAmount amount={selected.price} size="text-base" />
                    <span className="text-xs text-soft">
                      ср. ценность ~{fmt(expected.get(selected.id) ?? 0)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex-1" />
              <button
                onClick={() => openCase(selected)}
                disabled={spinning}
                className="btn-primary text-white font-black px-6 h-13 py-3.5 rounded-2xl inline-flex items-center justify-center gap-2 active:scale-95 shrink-0 min-w-[180px]"
              >
                {spinning ? 'Открывается…' : (<><Lock size={17} /> Открыть за {fmt(selected.price)}</>)}
              </button>
            </div>

            {/* Лента */}
            <div className="relative mt-6">
              <div className="absolute left-1/2 -translate-x-1/2 -top-2 z-20 flex flex-col items-center pointer-events-none">
                <div className="w-0 h-0 border-l-[9px] border-r-[9px] border-t-[12px] border-l-transparent border-r-transparent border-t-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,.8)]" />
              </div>
              <div className="absolute left-1/2 -translate-x-1/2 -bottom-2 z-20 pointer-events-none rotate-180">
                <div className="w-0 h-0 border-l-[9px] border-r-[9px] border-t-[12px] border-l-transparent border-r-transparent border-t-amber-300/80" />
              </div>
              <div ref={stripRef} className="relative overflow-hidden rounded-2xl border border-line bg-black/30">
                <div className="absolute inset-y-0 left-0 w-16 z-10 bg-gradient-to-r from-[#0e1a2c] to-transparent pointer-events-none" />
                <div className="absolute inset-y-0 right-0 w-16 z-10 bg-gradient-to-l from-[#0e1a2c] to-transparent pointer-events-none" />
                <motion.div
                  key={`strip-${spinSession}`}
                  initial={{ x: 0 }}
                  ref={trackRef}
                  className="flex gap-3 px-3 py-4 roulette-track"
                  animate={{ x: offsetX }}
                  transition={spinning ? { duration: 5.2, ease: [0.12, 0.8, 0.08, 1] } : { duration: 0 }}
                  style={{ width: 'max-content' }}
                >
                  {(strip.length > 0 ? strip : effectivePool(selected)).map((item, idx) => {
                    const isWon = wonItem != null && !spinning && item.id === wonItem.id && idx === 36;
                    return (
                      <div
                        key={`${idx}-${item.id}`}
                        className={`flex flex-col items-center gap-2 p-2 rounded-2xl border bg-panel2/80 shrink-0 transition ${
                          isWon ? 'border-amber-300 shadow-glow' : 'border-line'
                        }`}
                        style={{ width: CARD_W }}
                      >
                        <ItemVisual item={item} records={nftCatalog.records} size={72} />
                        <div className="text-[11px] font-bold leading-tight text-center line-clamp-2 min-h-[26px]">{item.name}</div>
                        <span className="text-[10px] font-extrabold" style={{ color: RARITY_META[item.rarity].color }}>
                          {fmt(item.value)}
                        </span>
                      </div>
                    );
                  })}
                </motion.div>
              </div>
              {spinning && (
                <div className="text-center text-sm text-muted font-bold mt-3 animate-pulse">Рулетка крутится…</div>
              )}
            </div>
          </div>

          {/* Каталог */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {CASES.map((c, idx) => {
              const active = selected.id === c.id;
              const highlight = ITEM_BY_ID[c.highlightId];
              const affordable = balance >= c.price;
              return (
                <motion.article
                  key={c.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className={`relative overflow-hidden rounded-[24px] border bg-panel p-4 shadow-soft flex flex-col transition ${
                    active ? 'border-accent shadow-glow' : 'border-line hover:border-accent/40'
                  }`}
                >
                  <div className="stars-bg absolute inset-0 opacity-30 pointer-events-none" />
                  <div className="relative flex flex-col items-center text-center">
                    <div className="relative">
                      <ItemArt item={{ icon: c.icon, hue: c.hue, rarity: 'epic' }} size={96} />
                      {highlight && (
                        <div className="absolute -right-8 -bottom-1 rotate-6 scale-[0.55] origin-bottom-right">
                          <ItemVisual item={highlight} records={nftCatalog.records} size={72} />
                        </div>
                      )}
                    </div>
                    <h3 className="font-black text-lg mt-3">{c.name}</h3>
                    <p className="text-xs text-muted">{c.tagline}</p>
                    <div className="flex gap-1.5 mt-2.5 flex-wrap justify-center">
                      <span className="text-[10px] font-bold bg-panel2 border border-line rounded-full px-2 py-0.5 text-muted">
                        Эпик+ шанс {caseChances[idx].epicPlus.toFixed(0)}%
                      </span>
                      <span className="text-[10px] font-bold bg-panel2 border border-line rounded-full px-2 py-0.5 text-amber-300">
                        Легенда+ {caseChances[idx].legendaryPlus.toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <CoinAmount amount={c.price} />
                    </div>
                    <div className="mt-3.5 w-full flex gap-2">
                      <button
                        onClick={() => {
                          setSelected(c);
                          setWonItem(null);
                          setStrip([]);
                          setOffsetX(0);
                        }}
                        className={`flex-1 h-11 rounded-2xl font-bold text-sm transition active:scale-95 border ${
                          active ? 'bg-accent/20 border-accent/50 text-accent2' : 'bg-panel2 border-line text-muted hover:text-white'
                        }`}
                      >
                        {active ? 'Выбран' : 'Смотреть'}
                      </button>
                      <button
                        disabled={spinning}
                        onClick={() => {
                          setSelected(c);
                          openCase(c);
                        }}
                        className="flex-1 h-11 rounded-2xl btn-primary text-white font-bold text-sm inline-flex items-center justify-center gap-1 disabled:opacity-40 active:scale-95"
                      >
                        Открыть <ChevronRight size={16} />
                      </button>
                    </div>
                    {!affordable && (
                      <div className="text-[11px] text-rose-300 font-semibold mt-2">
                        Не хватает {fmt(c.price - balance)} монет
                      </div>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>

          {/* Содержимое выбранного кейса */}
          <div className="mt-4 bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
            <h3 className="font-extrabold flex items-center gap-2 mb-1">
              <Sparkles size={17} className="text-accent2" /> Содержимое: {selected.name}
            </h3>
            <p className="text-xs text-muted mb-3">Предметы и их редкость. Рулетка останавливается на одном из них.</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {effectivePool(selected)
                .sort((a, b) => b.value - a.value)
                .map((item) => (
                  <div key={item.id} className="flex items-center gap-2.5 bg-panel2 border border-line rounded-2xl p-2.5">
                    <ItemVisual item={item} records={nftCatalog.records} size={44} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-tight truncate">{item.name}</div>
                      <div className="text-[10px] font-extrabold" style={{ color: RARITY_META[item.rarity].color }}>
                        {RARITY_META[item.rarity].label} · {fmt(item.value)}
                      </div>
                      {item.nft && (
                        <a href={item.nft.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] font-bold text-accent2 hover:text-white" onClick={(e) => e.stopPropagation()}>
                          {item.nft.collection} <ExternalLink size={10} />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </>
      )}

      {/* Результат */}
      <Modal open={showResult && !!wonItem} onClose={() => setShowResult(false)}>
        {wonItem && (
          <div className="p-6 flex flex-col items-center text-center stars-bg">
            <div className="text-xs font-black uppercase tracking-[0.2em] text-accent2">Вы выиграли</div>
            <motion.div
              initial={{ scale: 0.6, rotate: -8, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 220, damping: 16 }}
              className="my-4"
            >
              <ItemVisual item={wonItem} records={nftCatalog.records} size={128} />
            </motion.div>
            <h3 className="text-2xl font-black">{wonItem.name}</h3>
            <div className="mt-2"><RarityBadge rarity={wonItem.rarity} /></div>
            <p className="text-sm text-muted mt-3">
              Ценность предмета — <b className="text-white">{fmt(wonItem.value)} монет</b>.
              {wonItem.value >= selected.price
                ? ' Кейс окупился с запасом!'
                : ' Предмет уже в инвентаре.'}
              {wonItem.nft && ' Это виртуальная копия коллекционного подарка Telegram.'}
            </p>
            <div className="grid grid-cols-2 gap-2.5 w-full mt-5">
              <button
                onClick={() => {
                  setShowResult(false);
                  go('upgrades');
                }}
                className="h-12 rounded-2xl bg-panel2 border border-line font-bold hover:border-accent/60 active:scale-95 transition inline-flex items-center justify-center gap-1.5"
              >
                В апгрейд
              </button>
              <button
                onClick={sellWon}
                className="h-12 rounded-2xl btn-primary text-white font-bold active:scale-95 inline-flex items-center justify-center gap-1.5"
              >
                <Coins size={17} /> Продать за {fmt(wonItem.value)}
              </button>
            </div>
            <button
              onClick={() => setShowResult(false)}
              className="mt-3 text-sm font-bold text-accent2 hover:text-white transition"
            >
              Оставить в инвентаре
            </button>
          </div>
        )}
      </Modal>

      <span className="hidden"><ItemIcon kind="gift" /></span>
    </div>
  );
}
