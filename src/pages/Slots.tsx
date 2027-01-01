import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Dices, Gem, Star, Bell, Cherry, Clover, Crown, Coins, Play } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fmt } from '../lib/format';
import { BetSelector, PageHeader, HistoryList, CoinAmount } from '../components/UI';
import { ItemVisual } from '../components/ItemArt';
import { useNftCatalog, representativeRecords, nftRecordToItem } from '../lib/nft';
import { RARITY_META } from '../lib/data';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/telegram';

interface SlotSymbol {
  id: string;
  label: string;
  color: string;
  glow: string;
  weight: number;
  pay3: number; // множитель за 3 одинаковых
  render: (size: number) => React.ReactNode;
}

const CLASSIC_SYMBOLS: SlotSymbol[] = [
  {
    id: 'seven', label: '7', color: '#67e8f9', glow: 'rgba(103,232,249,.8)', weight: 6, pay3: 100,
    render: (s) => <span className="font-black" style={{ fontSize: s, color: '#67e8f9', textShadow: '0 0 14px rgba(103,232,249,.9)' }}>7</span>,
  },
  {
    id: 'gem', label: 'Алмаз', color: '#a5f3fc', glow: 'rgba(165,243,252,.8)', weight: 10, pay3: 25,
    render: (s) => <Gem size={s} color="#67e8f9" fill="rgba(103,232,249,.35)" style={{ filter: 'drop-shadow(0 0 10px rgba(103,232,249,.8))' }} />,
  },
  {
    id: 'crown', label: 'Корона', color: '#fcd34d', glow: 'rgba(252,211,77,.8)', weight: 12, pay3: 15,
    render: (s) => <Crown size={s} color="#fbbf24" fill="rgba(251,191,36,.35)" style={{ filter: 'drop-shadow(0 0 10px rgba(251,191,36,.8))' }} />,
  },
  {
    id: 'star', label: 'Звезда', color: '#fde68a', glow: 'rgba(253,230,138,.8)', weight: 16, pay3: 12,
    render: (s) => <Star size={s} color="#fde047" fill="rgba(253,224,71,.4)" style={{ filter: 'drop-shadow(0 0 10px rgba(253,224,71,.8))' }} />,
  },
  {
    id: 'bell', label: 'Колокол', color: '#fda4af', glow: 'rgba(253,164,175,.8)', weight: 18, pay3: 10,
    render: (s) => <Bell size={s} color="#fb7185" fill="rgba(251,113,133,.35)" style={{ filter: 'drop-shadow(0 0 10px rgba(251,113,133,.8))' }} />,
  },
  {
    id: 'cherry', label: 'Вишня', color: '#f87171', glow: 'rgba(248,113,113,.8)', weight: 20, pay3: 8,
    render: (s) => <Cherry size={s} color="#f87171" style={{ filter: 'drop-shadow(0 0 10px rgba(248,113,113,.8))' }} />,
  },
  {
    id: 'clover', label: 'Клевер', color: '#86efac', glow: 'rgba(134,239,172,.8)', weight: 20, pay3: 6,
    render: (s) => <Clover size={s} color="#4ade80" fill="rgba(74,222,128,.3)" style={{ filter: 'drop-shadow(0 0 10px rgba(74,222,128,.8))' }} />,
  },
  {
    id: 'coin', label: 'Монета', color: '#fcd34d', glow: 'rgba(252,211,77,.8)', weight: 22, pay3: 5,
    render: (s) => <Coins size={s} color="#f59e0b" style={{ filter: 'drop-shadow(0 0 10px rgba(245,158,11,.8))' }} />,
  },
];

function pickSymbol(list: SlotSymbol[]): SlotSymbol {
  const total = list.reduce((a, s) => a + s.weight, 0) || 1;
  let r = Math.random() * total;
  for (const s of list) {
    r -= s.weight;
    if (r <= 0) return s;
  }
  return list[list.length - 1];
}
function randomSymbol(list: SlotSymbol[]): SlotSymbol {
  return list[Math.floor(Math.random() * list.length)];
}

export default function Slots() {
  const { balance, spend, addBalance, recordRound, save, pushToast, go } = useGame();
  const nftCatalog = useNftCatalog();
  // единая библиотека моделей: классические символы + скачанные модели подарков (Fragment/Telegram)
  const symbols = useMemo<SlotSymbol[]>(() => {
    const weightByRarity: Record<string, number> = { mythic: 3, legendary: 5, epic: 8, rare: 12, common: 16 };
    const payByRarity: Record<string, number> = { mythic: 80, legendary: 50, epic: 30, rare: 18, common: 12 };
    const nftSymbols = representativeRecords(nftCatalog.records).slice(0, 12).map((rec) => {
      const item = nftRecordToItem(rec);
      const meta = RARITY_META[item.rarity];
      return {
        id: `nft-${rec.slug}`,
        label: rec.name,
        color: meta.color,
        glow: meta.glow,
        weight: weightByRarity[item.rarity] ?? 10,
        pay3: payByRarity[item.rarity] ?? 15,
        render: (s: number) => <ItemVisual item={item} records={nftCatalog.records} size={Math.round(s * 1.6)} />,
      } satisfies SlotSymbol;
    });
    return [...CLASSIC_SYMBOLS, ...nftSymbols];
  }, [nftCatalog.records]);
  const symbolsRef = useRef(symbols);
  symbolsRef.current = symbols;
  const hasNftSymbols = symbols.length > CLASSIC_SYMBOLS.length;
  const [bet, setBet] = useState(250);
  const [reels, setReels] = useState<SlotSymbol[]>([CLASSIC_SYMBOLS[0], CLASSIC_SYMBOLS[1], CLASSIC_SYMBOLS[3]]);
  const [display, setDisplay] = useState<SlotSymbol[]>(reels);
  const [spinning, setSpinning] = useState<boolean[]>([false, false, false]);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'done'>('idle');
  const [lastWin, setLastWin] = useState<{ amount: number; text: string; triple: boolean } | null>(null);
  const timers = useRef<number[]>([]);

  const anySpinning = spinning.some(Boolean);
  const balanceRef = useRef(balance);
  balanceRef.current = balance;
  const betRef = useRef(bet);
  betRef.current = bet;

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const spin = useCallback(() => {
    if (phase === 'spinning') return;
    const currentBet = betRef.current;
    if (!spend(currentBet)) {
      pushToast({ title: 'Не хватает монет', text: 'Забери ежедневный бонус или уменьши ставку', kind: 'lose' });
      haptic('error', save.settings.haptics);
      return;
    }
    sfx.spin(save.settings.sound);
    haptic('impact', save.settings.haptics);
    setLastWin(null);
    setPhase('spinning');

    const finalReels = [pickSymbol(symbolsRef.current), pickSymbol(symbolsRef.current), pickSymbol(symbolsRef.current)];
    // пара иногда подкручиваем честно через веса уже учтена; оставляем чистую случайность

    setSpinning([true, true, true]);
    // быстрая смена символов во время прокрутки
    const tick = window.setInterval(() => {
      setDisplay((prev) => prev.map((r, i) => (spinningRef.current[i] ? randomSymbol(symbolsRef.current) : r)));
    }, 75);
    timers.current.push(tick as unknown as number);

    const stopTimes = [900, 1350, 1800];
    stopTimes.forEach((ms, i) => {
      const t = window.setTimeout(() => {
        spinningRef.current[i] = false;
        setSpinning((prev) => prev.map((v, idx) => (idx === i ? false : v)));
        setDisplay((prev) => prev.map((v, idx) => (idx === i ? finalReels[i] : v)));
        sfx.stop(save.settings.sound);

        if (i === 2) {
          window.clearInterval(tick);
          setReels(finalReels);
          setDisplay(finalReels);
          setPhase('done');

          let winAmount = 0;
          let triple = false;
          let text = '';
          if (finalReels[0].id === finalReels[1].id && finalReels[1].id === finalReels[2].id) {
            triple = true;
            winAmount = currentBet * finalReels[0].pay3;
            text = `Три символа «${finalReels[0].label}» ×${finalReels[0].pay3}`;
          } else if (
            finalReels[0].id === finalReels[1].id ||
            finalReels[1].id === finalReels[2].id ||
            finalReels[0].id === finalReels[2].id
          ) {
            winAmount = currentBet * 2;
            text = 'Пара символов ×2';
          }

          if (winAmount > 0) {
            addBalance(winAmount);
            setLastWin({ amount: winAmount, text, triple });
            if (winAmount >= currentBet * 10) sfx.bigWin(save.settings.sound);
            else sfx.win(save.settings.sound);
            haptic('success', save.settings.haptics);
          } else {
            sfx.lose(save.settings.sound);
            haptic('error', save.settings.haptics);
          }
          recordRound({
            game: 'slots',
            bet: currentBet,
            payout: winAmount,
            win: winAmount > 0,
            detail: `Слоты: ${finalReels.map((r) => r.label).join(' · ')}`,
          });
        }
      }, ms);
      timers.current.push(t);
    });
  }, [phase, spend, addBalance, recordRound, pushToast, save.settings]);

  const spinningRef = useRef<boolean[]>([false, false, false]);
  useEffect(() => {
    spinningRef.current = spinning;
  }, [spinning]);

  const payTable = useMemo(() => symbols.slice().sort((a, b) => b.pay3 - a.pay3), [symbols]);

  return (
    <div>
      <PageHeader title="Слоты" subtitle="Три барабана — крути и выигрывай!" icon={<Dices size={22} />} />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 flex flex-col gap-4">
          {/* Машина */}
          <div className="relative overflow-hidden rounded-[28px] border border-accent/25 bg-gradient-to-b from-[#16263d] to-[#0e1a2c] p-5 sm:p-7 shadow-card">
            <div className="stars-bg absolute inset-0 opacity-40 pointer-events-none" />
            <div className="relative">
              <div className="flex justify-center gap-2.5 sm:gap-4">
                {display.map((sym, i) => (
                  <div
                    key={i}
                    className={`relative w-[92px] h-[110px] sm:w-[128px] sm:h-[140px] rounded-[22px] overflow-hidden border-2 transition-shadow ${
                      phase === 'done' && lastWin?.triple
                        ? 'border-amber-300 shadow-[0_0_28px_rgba(251,191,36,.55)]'
                        : 'border-accent/35'
                    }`}
                    style={{
                      background:
                        'linear-gradient(180deg, #0a1626 0%, #13283f 38%, #1b3654 50%, #13283f 62%, #0a1626 100%)',
                      boxShadow: spinning[i] ? 'inset 0 0 24px rgba(0,0,0,.6)' : 'inset 0 2px 10px rgba(255,255,255,.06), inset 0 -14px 24px rgba(0,0,0,.45)',
                    }}
                  >
                    <div className="absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-black/50 to-transparent z-10 pointer-events-none" />
                    <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/50 to-transparent z-10 pointer-events-none" />
                    <div className={`w-full h-full flex items-center justify-center ${spinning[i] ? 'reel-spinning' : ''}`}>
                      <motion.div
                        key={sym.id + (phase === 'done' ? '-done' : '')}
                        initial={spinning[i] ? false : { y: -18, opacity: 0.4 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                      >
                        {sym.render(52)}
                      </motion.div>
                    </div>
                    {phase === 'done' && lastWin?.triple && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="absolute inset-0 bg-amber-300/15 pointer-events-none"
                      />
                    )}
                  </div>
                ))}
              </div>

              {/* Результат */}
              <div className="min-h-[64px] flex items-center justify-center mt-4">
                <AnimatePresence mode="wait">
                  {phase === 'spinning' ? (
                    <motion.div key="spin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-muted font-bold">
                      Барабаны крутятся…
                    </motion.div>
                  ) : lastWin ? (
                    <motion.div
                      key="win"
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 16 }}
                      className="text-center"
                    >
                      <div className="text-emerald-300 font-black text-2xl sm:text-3xl">+{fmt(lastWin.amount)} монет</div>
                      <div className="text-sm text-muted font-semibold">{lastWin.text}{lastWin.triple ? ' — джекпот-комбинация!' : ''}</div>
                    </motion.div>
                  ) : phase === 'done' ? (
                    <motion.div key="lose" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-muted font-bold">
                      Не повезло в этот раз — попробуй ещё!
                    </motion.div>
                  ) : (
                    <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-muted text-sm font-semibold text-center">
                      Нажми «Крутить» — три семёрки дают ×100 к ставке
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <BetSelector bet={bet} setBet={setBet} disabled={phase === 'spinning'} min={10} max={Math.max(10000, balance)} />
              {balance < bet && phase !== 'spinning' && (
                <p className="text-xs text-rose-300 font-semibold mt-2 text-center">
                  Не хватает монет на эту ставку (баланс: {fmt(balance)})
                </p>
              )}

              <button
                onClick={spin}
                disabled={phase === 'spinning'}
                className="mt-4 w-full h-14 rounded-2xl btn-primary text-white text-lg font-black inline-flex items-center justify-center gap-2 active:scale-[0.98]"
              >
                <Play size={21} fill="currentColor" />
                {phase === 'spinning' ? 'Крутится…' : `Крутить за ${fmt(bet)}`}
              </button>
              <p className="text-center text-[11px] text-soft mt-2.5">
                Баланс: <CoinAmount amount={balance} size="text-xs" /> · Игра только на виртуальные монеты
              </p>
              <button onClick={() => go('bonuses')} className="hidden">bonuses</button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 flex flex-col gap-4">
          <div className="bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
            <h3 className="font-extrabold mb-1">Таблица выплат</h3>
            <p className="text-xs text-muted mb-3">За три одинаковых символа · пара любого символа — ×2</p>
            {hasNftSymbols && (
              <p className="text-[11px] font-bold mb-2" style={{ color: 'var(--accent2)' }}>
                В барабанах также модели подарков из каталога (Fragment/Telegram)
              </p>
            )}
            <div className="flex flex-col gap-1.5">
              {payTable.map((s) => (
                <div key={s.id} className="flex items-center gap-3 bg-panel2 border border-line rounded-xl px-3 py-2">
                  <span className="w-8 h-8 rounded-lg bg-black/25 border border-line flex items-center justify-center shrink-0">
                    {s.render(18)}
                  </span>
                  <span className="flex-1 text-sm font-semibold">{s.label}</span>
                  <span className="font-extrabold text-amber-300">×{s.pay3}</span>
                  <span className="text-xs text-muted w-[92px] text-right">{fmt(bet * s.pay3)} монет</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
            <h3 className="font-extrabold mb-2">История раундов</h3>
            <HistoryList gameFilter="slots" limit={6} />
          </div>
        </div>
      </div>
      <span className="hidden">{reels.map((r) => r.id).join()}</span>
      <span className="hidden">{anySpinning ? 1 : 0}</span>
    </div>
  );
}
