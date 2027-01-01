import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronsUp, ArrowRight, Package, Sparkles, Check, X, Gift, Search } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { ITEMS, ITEM_BY_ID, RARITY_META } from '../lib/data';
import type { ItemTemplate } from '../lib/types';
import { fmt } from '../lib/format';
import { ItemVisual, RarityBadge } from '../components/ItemArt';
import { useNftCatalog, dynamicNftItems, resolveOwnedItem, resolveNftRecord } from '../lib/nft';
import { PageHeader, EmptyState, HistoryList } from '../components/UI';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/telegram';

function upgradeChance(fromValue: number, toValue: number): number {
  if (toValue <= 0) return 0;
  const raw = (fromValue / toValue) * 100 * 0.9; // комиссия площадки 10%
  return Math.min(85, Math.max(3, raw));
}

type Phase = 'idle' | 'spinning' | 'success' | 'fail';

export default function Upgrades() {
  const {
    inventory, removeItem, addItem, recordRound, save, pushToast, go, grantStarterItem,
  } = useGame();
  const [sourceUid, setSourceUid] = useState<string | null>(null);
  const [targetId, setTargetId] = useState<string>('nft-plush-pepe');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0); // 0..1 анимация круга
  const [resultText, setResultText] = useState('');
  const [targetSearch, setTargetSearch] = useState('');
  const nftCatalog = useNftCatalog();
  const extraTargets = useMemo(() => dynamicNftItems(nftCatalog.records), [nftCatalog.records]);
  const rafRef = useRef<number | null>(null);

  const sourceOwned = inventory.find((i) => i.uid === sourceUid) ?? inventory[0] ?? null;
  const sourceItem: ItemTemplate | null = sourceOwned ? resolveOwnedItem(sourceOwned, nftCatalog.records) : null;
  const targetItem: ItemTemplate = ITEM_BY_ID[targetId] ?? extraTargets.find((i) => i.id === targetId) ?? ITEMS.find((i) => i.id === 'crystal-plane')!;

  // целевые предметы — дороже выбранного источника (или все, если источника нет)
  const targets = useMemo(() => {
    // сначала NFT с настоящими моделями, затем остальные NFT, потом базовые предметы
    const categorized = [...ITEMS, ...extraTargets].map((i) => {
      const rec = resolveNftRecord(i, nftCatalog.records);
      const cat = rec?.imageUrl || rec?.animationUrl ? 0 : i.nft ? 1 : 2;
      return { i, cat };
    });
    categorized.sort((a, b) => a.cat - b.cat || a.i.value - b.i.value);
    const all = categorized.map((x) => x.i);
    if (!sourceItem) return all;
    const higher = all.filter((i) => i.value > sourceItem.value);
    return higher.length > 0 ? higher : all;
  }, [sourceItem, extraTargets, nftCatalog.records]);

  const searchedTargets = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    if (!q) return targets;
    return targets.filter((i) =>
      `${i.name} ${i.nft?.collection || ''} ${i.nft?.modelName || ''} ${RARITY_META[i.rarity].label}`.toLowerCase().includes(q),
    );
  }, [targets, targetSearch]);

  useEffect(() => {
    if (sourceItem && targetItem && targetItem.value <= sourceItem.value) {
      const next = targets[0];
      if (next) setTargetId(next.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceItem?.id]);

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const chance = sourceItem && targetItem ? upgradeChance(sourceItem.value, targetItem.value) : 0;
  const spinning = phase === 'spinning';

  const startUpgrade = () => {
    if (!sourceItem || !sourceOwned || !targetItem || spinning) return;
    if (targetItem.value <= sourceItem.value) {
      pushToast({ title: 'Выбери цель дороже источника', text: 'Цель должна быть ценнее предмета из инвентаря', kind: 'info' });
      return;
    }
    const fromValue = sourceItem.value;
    const toValue = targetItem.value;
    const rollChance = upgradeChance(fromValue, toValue);
    const success = Math.random() * 100 < rollChance;

    setPhase('spinning');
    setResultText('');
    setProgress(0);
    sfx.spin(save.settings.sound);
    haptic('impact', save.settings.haptics);

    const DURATION = 3200;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / DURATION);
      // прогресс к шансу: круг останавливается на отметке вероятности
      const eased = 1 - Math.pow(1 - p, 3);
      setProgress(eased);
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        // финал
        if (success) {
          removeItem(sourceOwned.uid);
          addItem(targetItem.id, 'Успешный апгрейд', targetItem);
          setPhase('success');
          setResultText(`«${sourceItem.name}» превратился в «${targetItem.name}»!`);
          sfx.bigWin(save.settings.sound);
          haptic('success', save.settings.haptics);
          pushToast({ title: 'Апгрейд успешен!', text: `${targetItem.name} · ${fmt(targetItem.value)} монет`, kind: 'win' });
        } else {
          removeItem(sourceOwned.uid);
          setPhase('fail');
          setResultText(`«${sourceItem.name}» сгорел при апгрейде`);
          sfx.crash(save.settings.sound);
          haptic('error', save.settings.haptics);
          pushToast({ title: 'Апгрейд не удался', text: `Предмет «${sourceItem.name}» потерян`, kind: 'lose' });
        }
        recordRound({
          game: 'upgrade',
          bet: fromValue,
          payout: success ? toValue : 0,
          win: success,
          detail: success
            ? `Апгрейд: ${sourceItem.name} → ${targetItem.name}`
            : `Апгрейд сгорел: ${sourceItem.name} → ${targetItem.name}`,
        });
        setSourceUid(null);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const circlePct = spinning ? progress * 100 : phase === 'idle' ? chance : successOrFailPct(phase, chance);
  function successOrFailPct(p: Phase, ch: number) {
    if (p === 'success') return ch;
    if (p === 'fail') return ch; // маркер останавливается на границе зоны шанса
    return ch;
  }

  // SVG круг: зона успеха (chance%) и маркер
  const R = 84;
  const CIRC = 2 * Math.PI * R;
  const markerAngle = (-90 + (circlePct / 100) * 360) * (Math.PI / 180);
  const markerX = 100 + R * Math.cos(markerAngle);
  const markerY = 100 + R * Math.sin(markerAngle);

  if (inventory.length === 0 && !save.starterGranted && phase === 'idle') {
    return (
      <div>
        <PageHeader title="Апгрейды" subtitle="Улучшай предметы и умножай баланс!" icon={<ChevronsUp size={22} />} />
        <EmptyState
          icon={<Package size={28} />}
          title="Сначала нужен предмет"
          text="Апгрейд работает с предметами из инвентаря. Получи стартовый предмет в подарок или открой кейс — и вернись сюда."
          action={
            <div className="flex flex-wrap gap-2 justify-center mt-1">
              <button onClick={grantStarterItem} className="btn-primary text-white font-bold px-5 h-11 rounded-2xl inline-flex items-center gap-2 active:scale-95">
                <Gift size={17} /> Получить стартовый предмет
              </button>
              <button onClick={() => go('cases')} className="bg-panel2 border border-line font-bold px-5 h-11 rounded-2xl inline-flex items-center gap-2 hover:border-accent/60 active:scale-95 transition">
                Открыть кейс
              </button>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Апгрейды" subtitle="Улучшай предметы и умножай баланс!" icon={<ChevronsUp size={22} />} />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 flex flex-col gap-4">
          {/* Панель апгрейда */}
          <div className="relative overflow-hidden rounded-[28px] border border-fuchsia-400/25 bg-gradient-to-b from-[#1d1430] to-[#121826] p-5 sm:p-6 shadow-card">
            <div className="stars-bg absolute inset-0 opacity-40 pointer-events-none" />
            <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-5">
              {/* источник */}
              <div className="flex flex-col items-center text-center gap-2 min-w-0">
                <div className="text-[11px] font-black uppercase tracking-wider text-muted">Ваш предмет</div>
                {sourceItem ? (
                  <>
                    <motion.div animate={spinning ? { scale: [1, 1.06, 1] } : { y: [0, -4, 0] }} transition={spinning ? { duration: 0.6, repeat: Infinity } : { duration: 3, repeat: Infinity, ease: 'easeInOut' }}>
                      <ItemVisual item={sourceItem} records={nftCatalog.records} size={92} />
                    </motion.div>
                    <div className="font-bold text-sm leading-tight line-clamp-2 min-h-[36px]">{sourceItem.name}</div>
                    <RarityBadge rarity={sourceItem.rarity} small />
                    <div className="text-accent2 font-extrabold">{fmt(sourceItem.value)} монет</div>
                  </>
                ) : (
                  <div className="h-[140px] flex flex-col items-center justify-center gap-2 text-muted">
                    <Package size={34} className="text-soft" />
                    <span className="text-xs font-semibold">Выберите предмет ниже</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col items-center gap-1">
                <motion.div animate={spinning ? { x: [0, 6, 0] } : {}} transition={{ duration: 0.5, repeat: Infinity }}>
                  <ArrowRight size={30} className="text-fuchsia-300" />
                </motion.div>
                <span className="text-[10px] font-black text-fuchsia-300 bg-fuchsia-500/15 border border-fuchsia-400/30 rounded-full px-2 py-0.5">
                  {sourceItem && targetItem ? `${chance.toFixed(1)}%` : '—'}
                </span>
              </div>

              {/* цель */}
              <div className="flex flex-col items-center text-center gap-2 min-w-0">
                <div className="text-[11px] font-black uppercase tracking-wider text-muted">Цель</div>
                <motion.div animate={phase === 'success' ? { scale: [1, 1.15, 1], rotate: [0, -4, 0] } : { y: [0, -4, 0] }} transition={{ duration: phase === 'success' ? 0.6 : 3, repeat: phase === 'success' ? 0 : Infinity, ease: 'easeInOut' }}>
                  <ItemVisual item={targetItem} records={nftCatalog.records} size={92} />
                </motion.div>
                <div className="font-bold text-sm leading-tight line-clamp-2 min-h-[36px]">{targetItem.name}</div>
                <RarityBadge rarity={targetItem.rarity} small />
                <div className="text-amber-300 font-extrabold">{fmt(targetItem.value)} монет</div>
              </div>
            </div>

            {/* Круговая анимация */}
            <div className="relative flex justify-center mt-5">
              <svg width="200" height="200" viewBox="0 0 200 200" className="max-w-full">
                <circle cx="100" cy="100" r={R} fill="none" stroke="var(--panel-3)" strokeWidth="14" />
                {/* зона успеха */}
                <circle
                  cx="100" cy="100" r={R} fill="none"
                  stroke="rgba(34,197,94,.35)" strokeWidth="14"
                  strokeDasharray={`${(chance / 100) * CIRC} ${CIRC}`}
                  transform="rotate(-90 100 100)"
                  strokeLinecap="butt"
                />
                {/* прогресс маркера */}
                <circle
                  cx="100" cy="100" r={R} fill="none"
                  stroke="url(#upGrad)" strokeWidth="14"
                  strokeDasharray={`${(circlePct / 100) * CIRC} ${CIRC}`}
                  transform="rotate(-90 100 100)"
                  strokeLinecap="round"
                  style={{ filter: 'drop-shadow(0 0 8px rgba(217,70,239,.7))' }}
                />
                <defs>
                  <linearGradient id="upGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#2aabee" />
                    <stop offset="100%" stopColor="#d946ef" />
                  </linearGradient>
                </defs>
                <circle cx={markerX} cy={markerY} r="9" fill="#fff" stroke="#d946ef" strokeWidth="3" style={{ filter: 'drop-shadow(0 0 8px rgba(255,255,255,.8))' }} />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-10">
                <AnimatePresence mode="wait">
                  {phase === 'success' ? (
                    <motion.div key="ok" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
                      <span className="w-12 h-12 rounded-full bg-emerald-500/25 border-2 border-emerald-300 flex items-center justify-center text-emerald-300 shadow-[0_0_20px_rgba(52,211,153,.6)]">
                        <Check size={26} strokeWidth={3} />
                      </span>
                      <span className="font-black text-emerald-300 mt-2">Успех!</span>
                    </motion.div>
                  ) : phase === 'fail' ? (
                    <motion.div key="bad" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
                      <span className="w-12 h-12 rounded-full bg-rose-500/20 border-2 border-rose-300 flex items-center justify-center text-rose-300">
                        <X size={26} strokeWidth={3} />
                      </span>
                      <span className="font-black text-rose-300 mt-2">Неудача</span>
                    </motion.div>
                  ) : spinning ? (
                    <motion.div key="spin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
                      <Sparkles size={26} className="text-fuchsia-300 animate-spin-slow" />
                      <span className="font-black mt-2 text-lg tabular-nums">{chance.toFixed(1)}%</span>
                      <span className="text-xs text-muted font-semibold">шанс успеха</span>
                    </motion.div>
                  ) : (
                    <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
                      <span className="font-black text-2xl tabular-nums">{chance.toFixed(1)}%</span>
                      <span className="text-xs text-muted font-semibold">вероятность успеха</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {resultText && (
              <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`text-center font-bold mt-2 ${phase === 'success' ? 'text-emerald-300' : phase === 'fail' ? 'text-rose-300' : 'text-muted'}`}>
                {resultText}
              </motion.p>
            )}

            <button
              onClick={startUpgrade}
              disabled={spinning || !sourceItem}
              className="mt-4 w-full h-14 rounded-2xl btn-primary text-white text-base font-black inline-flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98]"
            >
              <ChevronsUp size={21} strokeWidth={2.6} />
              {spinning ? 'Апгрейд идёт…' : sourceItem ? `Улучшить ${fmt(sourceItem.value)} → ${fmt(targetItem.value)}` : 'Выберите предмет'}
            </button>
            <p className="text-center text-[11px] text-soft mt-2">
              При неудаче исходный предмет сгорает. Шанс учитывает комиссию площадки.
            </p>
          </div>

          {/* История */}
          <div className="bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
            <h3 className="font-extrabold mb-2">История апгрейдов</h3>
            <HistoryList gameFilter="upgrade" limit={6} />
          </div>
        </div>

        <div className="lg:col-span-2 flex flex-col gap-4">
          {/* Инвентарь-источник */}
          <div className="bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
            <h3 className="font-extrabold mb-1">Ваш предмет</h3>
            <p className="text-xs text-muted mb-3">Выберите предмет из инвентаря — он рискует сгореть при неудаче.</p>
            {inventory.length === 0 ? (
              <div className="text-sm text-muted text-center py-5">
                Инвентарь пуст.
                <div className="mt-3 flex gap-2 justify-center flex-wrap">
                  <button onClick={grantStarterItem} className="btn-primary text-white text-xs font-bold px-3.5 h-9 rounded-xl inline-flex items-center gap-1.5 active:scale-95">
                    <Gift size={14} /> Стартовый предмет
                  </button>
                  <button onClick={() => go('cases')} className="bg-panel2 border border-line text-xs font-bold px-3.5 h-9 rounded-xl active:scale-95">К кейсам</button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 max-h-[320px] overflow-y-auto pr-1">
                {inventory.map((owned) => {
                  const item = resolveOwnedItem(owned, nftCatalog.records);
                  if (!item) return null;
                  const active = sourceOwned?.uid === owned.uid;
                  return (
                    <button
                      key={owned.uid}
                      disabled={spinning}
                      onClick={() => {
                        setSourceUid(owned.uid);
                        setPhase('idle');
                        setResultText('');
                        setProgress(0);
                      }}
                      className={`flex flex-col items-center gap-1.5 bg-panel2 border rounded-2xl p-2 transition active:scale-95 disabled:opacity-50 ${
                        active ? 'border-fuchsia-400 shadow-[0_0_16px_rgba(217,70,239,.4)]' : 'border-line hover:border-accent/50'
                      }`}
                    >
                      <ItemVisual item={item} records={nftCatalog.records} size={48} />
                      <span className="text-[10px] font-bold leading-tight line-clamp-2 min-h-[24px]">{item.name}</span>
                      <span className="text-[10px] font-extrabold" style={{ color: RARITY_META[item.rarity].color }}>{fmt(item.value)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Цели */}
          <div className="bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
            <h3 className="font-extrabold mb-1">Целевой предмет</h3>
            <p className="text-xs text-muted mb-3">Чем дороже цель — тем ниже шанс. Предметы дороже источника.</p>
            <div className="relative mb-3">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
              <input
                value={targetSearch}
                onChange={(e) => setTargetSearch(e.target.value)}
                placeholder="Поиск: коллекция, модель, редкость…"
                className="w-full h-11 rounded-2xl bg-[var(--input-bg)] border border-line pl-9 pr-3 text-sm font-semibold outline-none focus:border-accent placeholder:text-soft"
              />
            </div>
            {searchedTargets.length === 0 && (
              <p className="text-xs text-muted text-center py-4">Ничего не нашлось по запросу «{targetSearch}»</p>
            )}
            <div className="grid grid-cols-3 gap-2 max-h-[360px] overflow-y-auto pr-1">
              {searchedTargets.map((item) => {
                const active = targetId === item.id;
                const ch = sourceItem ? upgradeChance(sourceItem.value, item.value) : 0;
                return (
                  <button
                    key={item.id}
                    disabled={spinning}
                    onClick={() => {
                      setTargetId(item.id);
                      setPhase('idle');
                      setResultText('');
                    }}
                    className={`flex flex-col items-center gap-1.5 bg-panel2 border rounded-2xl p-2 transition active:scale-95 disabled:opacity-50 ${
                      active ? 'border-accent shadow-glow' : 'border-line hover:border-accent/50'
                    }`}
                  >
                    <ItemVisual item={item} records={nftCatalog.records} size={48} />
                    <span className="text-[10px] font-bold leading-tight line-clamp-2 min-h-[24px]">{item.name}</span>
                    <span className="text-[10px] font-extrabold text-amber-300">{fmt(item.value)}</span>
                    {sourceItem && <span className="text-[10px] font-bold text-emerald-300">{ch.toFixed(0)}%</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
