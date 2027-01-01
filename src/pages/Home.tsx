import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Send, Gift, Dices, ChevronsUp, Rocket, ChevronRight, Trophy, Sparkles, Star, Crown,
} from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fmt, dateKey } from '../lib/format';
import { BIG_WINS_FEED, dailyBonusForStreak } from '../lib/data';
import { useNftCatalog, representativeRecords, nftRecordToItem } from '../lib/nft';
import { ItemVisual, RarityBadge } from '../components/ItemArt';
import { getTelegramProfile } from '../lib/telegram';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/telegram';
import { HistoryList } from '../components/UI';

const GAMES = [
  {
    page: 'slots' as const,
    title: 'Слоты',
    sub: 'Крути и выигрывай!',
    cta: 'Играть',
    icon: Dices,
    art: (
      <div className="flex items-center justify-center gap-2">
        {['7', '7', '7'].map((s, i) => (
          <motion.div
            key={i}
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.35, ease: 'easeInOut' }}
            className="w-12 h-14 sm:w-14 sm:h-16 rounded-xl bg-[#0b1e3a] border-2 border-accent2/80 flex items-center justify-center text-3xl font-black text-cyan-300 shadow-glow"
            style={{ textShadow: '0 0 12px rgba(42,171,238,.9)' }}
          >
            {s}
          </motion.div>
        ))}
      </div>
    ),
  },
  {
    page: 'cases' as const,
    title: 'Кейсы',
    sub: 'Открывай и получай ценные призы!',
    cta: 'Открыть',
    icon: Gift,
    art: (
      <motion.div animate={{ rotate: [0, -3, 3, 0] }} transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }} className="flex justify-center">
        <div className="relative w-24 h-[74px] rounded-2xl bg-gradient-to-b from-[#2c4a73] to-[#16283f] border border-accent2/50 shadow-glow flex items-center justify-center">
          <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 bg-[#0d2036]" />
          <div className="absolute inset-y-0 left-1/2 w-2 -translate-x-1/2 bg-[#0d2036]" />
          <div className="w-10 h-10 rounded-full bg-gradient-to-b from-[#2aabee] to-[#1e8fd6] flex items-center justify-center text-white shadow-glow z-10">
            <Send size={18} fill="white" strokeWidth={1} className="-rotate-12" />
          </div>
          <div className="absolute top-2 left-3 w-2.5 h-2.5 rounded bg-[#3d628f]" />
          <div className="absolute top-2 right-3 w-2.5 h-2.5 rounded bg-[#3d628f]" />
        </div>
      </motion.div>
    ),
  },
  {
    page: 'upgrades' as const,
    title: 'Апгрейды',
    sub: 'Улучшай предметы и умножай баланс!',
    cta: 'Улучшить',
    icon: ChevronsUp,
    art: (
      <div className="flex flex-col items-center -space-y-4">
        <motion.div animate={{ y: [0, -5, 0], opacity: [0.75, 1, 0.75] }} transition={{ duration: 1.8, repeat: Infinity }}>
          <ChevronsUp size={58} className="text-fuchsia-400" strokeWidth={3} style={{ filter: 'drop-shadow(0 0 14px rgba(217,70,239,.7))' }} />
        </motion.div>
        <motion.div animate={{ y: [0, -5, 0], opacity: [0.75, 1, 0.75] }} transition={{ duration: 1.8, repeat: Infinity, delay: 0.25 }}>
          <ChevronsUp size={58} className="text-violet-400 -mt-6" strokeWidth={3} style={{ filter: 'drop-shadow(0 0 14px rgba(167,139,250,.7))' }} />
        </motion.div>
      </div>
    ),
  },
  {
    page: 'rocket' as const,
    title: 'Ракетка',
    sub: 'Лети к большим выигрышам!',
    cta: 'Играть',
    icon: Rocket,
    art: (
      <div className="relative flex justify-center">
        <motion.div
          animate={{ y: [0, -10, 0], rotate: [0, 4, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          className="relative"
        >
          <Rocket size={64} className="text-white rotate-45" fill="#2aabee" strokeWidth={1.4} style={{ filter: 'drop-shadow(0 0 16px rgba(42,171,238,.65))' }} />
          <motion.div
            animate={{ scaleY: [1, 1.35, 1], opacity: [0.85, 1, 0.85] }}
            transition={{ duration: 0.7, repeat: Infinity }}
            className="absolute -bottom-4 left-1/2 -translate-x-1/2 w-4 h-8 rounded-full bg-gradient-to-b from-amber-300 via-orange-400 to-transparent blur-[1px]"
          />
        </motion.div>
      </div>
    ),
  },
];

export default function Home() {
  const { go, save, claimDaily, pushToast } = useGame();
  const [claimedFx, setClaimedFx] = useState(false);
  const profile = getTelegramProfile();
  const today = dateKey();
  const dailyReady = save.daily.lastClaimDate !== today;
  const nextStreak = save.daily.streak >= 7 ? 1 : save.daily.streak + 1;
  // если серия сгорела при загрузке, streak уже 0 → следующий = 1
  const effectiveNext = save.daily.streak === 0 ? 1 : nextStreak;
  const dailyAmount = dailyBonusForStreak(effectiveNext);

  const recentWinRows = useMemo(() => {
    const mine = save.history.filter((h) => h.win && h.payout >= 1000).slice(0, 3);
    return mine;
  }, [save.history]);

  const nftCatalog = useNftCatalog();
  const repRecords = useMemo(() => representativeRecords(nftCatalog.records), [nftCatalog.records]);

  const doClaimDaily = () => {
    const amount = claimDaily();
    if (amount != null) {
      setClaimedFx(true);
      sfx.coin(save.settings.sound);
      haptic('success', save.settings.haptics);
      pushToast({ title: 'Ежедневный бонус получен', text: `+${fmt(amount)} монет · серия: день ${effectiveNext}`, kind: 'coin' });
      window.setTimeout(() => setClaimedFx(false), 1600);
    }
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      {/* ---------- Баннер ---------- */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-[28px] border border-accent/25 bg-gradient-to-br from-[#132a47] via-[#101d31] to-[#0c1524] px-5 sm:px-7 py-6 shadow-card"
      >
        <div className="stars-bg absolute inset-0 opacity-70 pointer-events-none" />
        <div className="absolute -right-8 -top-10 w-64 h-64 rounded-full bg-accent/20 blur-3xl pointer-events-none" />
        {/* орбита с самолётиком */}
        <div className="absolute right-4 sm:right-14 top-1/2 -translate-y-1/2 pointer-events-none hidden md:block">
          <motion.div animate={{ y: [0, -10, 0] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }} className="relative w-40 h-40">
            <div className="absolute inset-4 rounded-full bg-gradient-to-br from-[#38c1ff] to-[#1577c2] shadow-glow flex items-center justify-center">
              <Send size={62} fill="white" strokeWidth={1} className="text-white -rotate-12" />
            </div>
            <div
              className="absolute inset-0 border-2 border-cyan-300/60 rounded-full"
              style={{ transform: 'rotateX(72deg) rotateZ(-16deg)' }}
            />
            <Star size={22} fill="#2aabee" className="absolute -right-3 top-2 text-accent2 animate-twinkle" />
            <Star size={16} fill="#2aabee" className="absolute left-0 bottom-4 text-accent2 animate-twinkle" />
          </motion.div>
        </div>

        <div className="relative max-w-[560px]">
          <div className="flex items-center gap-2.5">
            <Send size={30} fill="#2aabee" className="text-accent2 -rotate-12" />
            <h1 className="text-3xl sm:text-[42px] leading-none font-black tracking-tight">
              Gram<span className="text-accent2">LOOT</span>
            </h1>
          </div>
          <p className="mt-2 text-[15px] sm:text-base text-[#c7d7ea] font-medium">
            Играй. Выигрывай. Забирай призы!
          </p>
          <p className="mt-1 text-sm text-muted">
            Привет{profile.firstName ? `, ${profile.firstName}` : ''}! Слоты, кейсы, апгрейды и ракетка — всё за виртуальные монеты.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 bg-black/25 border border-line rounded-2xl pl-2.5 pr-4 py-2">
              <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#2aabee] to-[#1e8fd6] flex items-center justify-center text-white shadow-glow">
                <Gift size={20} />
              </span>
              <span>
                <span className="block text-[11px] text-muted font-semibold">Бонус за вход</span>
                <span className="block text-sm font-extrabold text-white">
                  +{fmt(dailyAmount)} <Send size={11} className="inline text-accent2 -rotate-12" fill="currentColor" />
                  {save.daily.streak > 0 && <span className="text-amber-300 text-xs"> · день {effectiveNext}/7</span>}
                </span>
              </span>
            </div>
            <button
              onClick={dailyReady ? doClaimDaily : () => go('bonuses')}
              className={`btn-primary text-white font-bold px-5 h-11 rounded-2xl inline-flex items-center gap-1.5 active:scale-95 ${claimedFx ? 'animate-glow' : ''}`}
            >
              {dailyReady ? 'Получить' : 'Завтра снова'} <ChevronRight size={17} />
            </button>
          </div>
        </div>
        <Sparkles size={18} className="absolute left-[46%] top-5 text-accent2/70 animate-twinkle pointer-events-none hidden sm:block" />
        <Star size={14} fill="currentColor" className="absolute left-[38%] bottom-6 text-accent2/60 animate-twinkle pointer-events-none hidden sm:block" />
      </motion.section>

      {/* ---------- Карточки игр ---------- */}
      <section className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {GAMES.map((g, i) => (
          <motion.article
            key={g.page}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 * i }}
            whileHover={{ y: -4 }}
            className="relative overflow-hidden rounded-[24px] border border-line bg-panel p-4 flex flex-col items-center text-center shadow-soft group cursor-pointer"
            onClick={() => go(g.page)}
          >
            <div className="stars-bg absolute inset-0 opacity-50 pointer-events-none" />
            <div className="absolute -top-10 left-1/2 -translate-x-1/2 w-48 h-32 bg-accent/15 blur-3xl rounded-full pointer-events-none group-hover:bg-accent/25 transition" />
            <div className="relative h-[112px] flex items-center justify-center">{g.art}</div>
            <h2 className="relative text-xl font-black mt-1">{g.title}</h2>
            <p className="relative text-[13px] text-muted mt-1 min-h-[36px] leading-snug px-1">{g.sub}</p>
            <button
              onClick={(e) => {
                e.stopPropagation();
                go(g.page);
              }}
              className="relative mt-3 w-full h-11 rounded-2xl btn-primary text-white font-bold inline-flex items-center justify-center gap-1 active:scale-95"
            >
              {g.cta} <ChevronRight size={17} />
            </button>
          </motion.article>
        ))}
      </section>

      {/* ---------- Модели подарков из каталога ---------- */}
      {repRecords.length > 0 && (
        <section className="bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-extrabold flex items-center gap-2">
              <Gift size={18} className="text-accent2" /> Модели подарков в игре
            </h3>
            <button onClick={() => go('cases')} className="text-xs font-bold text-accent2 hover:text-white transition">
              К кейсам
            </button>
          </div>
          <p className="text-xs text-muted mb-3">
            Эти же скачанные модели (Fragment/Telegram) используются в кейсах, слотах, апгрейдах и инвентаре — нажмите, чтобы открыть кейсы.
          </p>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {repRecords.map((rec) => {
              const item = nftRecordToItem(rec);
              return (
                <button
                  key={rec.slug}
                  onClick={() => go('cases')}
                  className="shrink-0 w-[96px] flex flex-col items-center gap-1.5 bg-panel2 border border-line rounded-2xl p-2.5 hover:border-accent/50 active:scale-95 transition"
                >
                  <ItemVisual item={item} records={nftCatalog.records} size={60} />
                  <span className="text-[11px] font-bold leading-tight line-clamp-1 w-full">{rec.name}</span>
                  <RarityBadge rarity={item.rarity} small />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ---------- История + Бонусы ---------- */}
      <section className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-extrabold flex items-center gap-2">
              <Trophy size={18} className="text-amber-400" fill="currentColor" /> Последние крупные выигрыши
            </h3>
            <button onClick={() => go('profile')} className="text-xs font-bold text-accent2 hover:text-white transition">
              Все
            </button>
          </div>

          {recentWinRows.length > 0 && (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/25 px-3.5 py-2.5 mb-2">
              <div className="text-[11px] font-bold text-emerald-300 uppercase tracking-wide">Ваши выигрыши</div>
              {recentWinRows.map((h) => (
                <div key={h.id} className="flex items-center gap-2 text-sm py-1">
                  <span className="font-bold truncate flex-1">{h.detail}</span>
                  <span className="font-extrabold text-emerald-300">+{fmt(h.payout)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="divide-y divide-[var(--line)]">
            {BIG_WINS_FEED.slice(0, 3).map((w, i) => (
              <div key={i} className="flex items-center gap-3 py-2.5">
                <span className="w-9 h-9 rounded-full bg-panel2 border border-line flex items-center justify-center text-base shrink-0">
                  {w.emoji}
                </span>
                <span className="font-bold text-sm w-[104px] truncate shrink-0">{w.user}</span>
                <span className="text-sm text-muted flex-1 truncate">
                  Выиграл <b className="text-white">{fmt(w.amount)}</b>{' '}
                  <Send size={11} className="inline text-accent2 -rotate-12" fill="currentColor" /> {w.game}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3 pt-3 border-t border-line">
            <div className="text-[11px] font-bold text-soft uppercase tracking-wide mb-1">Ваша история</div>
            <HistoryList limit={3} />
          </div>
        </div>

        <div className="lg:col-span-2 relative overflow-hidden rounded-[24px] border border-accent/25 bg-gradient-to-br from-[#14304f] via-[#10253e] to-[#0c1a2c] p-5 shadow-card">
          <div className="stars-bg absolute inset-0 opacity-60 pointer-events-none" />
          <Crown size={150} className="absolute -right-6 -bottom-8 text-accent/10 rotate-12 pointer-events-none" fill="currentColor" />
          <div className="relative flex items-start gap-4">
            <motion.div animate={{ y: [0, -6, 0], rotate: [0, -3, 0] }} transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}>
              <div className="relative w-[92px] h-[92px] rounded-3xl bg-gradient-to-br from-sky-400 to-blue-700 shadow-glow flex items-center justify-center border border-sky-300/50">
                <Gift size={46} className="text-white" strokeWidth={1.8} />
                <div className="absolute inset-0 rounded-3xl" style={{ background: 'linear-gradient(180deg, rgba(255,255,255,.30), transparent 45%)' }} />
              </div>
            </motion.div>
            <div>
              <h3 className="text-xl font-black leading-tight">Бонусы<br />и акции</h3>
              <p className="text-sm text-muted mt-1.5 leading-snug">Участвуй в акциях и получай больше!</p>
            </div>
          </div>
          <div className="relative mt-4 flex flex-wrap gap-2">
            <span className="text-[11px] font-bold bg-black/25 border border-line rounded-full px-2.5 py-1">+500 монет ежедневно</span>
            <span className="text-[11px] font-bold bg-black/25 border border-line rounded-full px-2.5 py-1">Промокод WELCOME1000</span>
          </div>
          <button
            onClick={() => go('bonuses')}
            className="relative mt-4 btn-primary text-white font-bold px-5 h-11 rounded-2xl inline-flex items-center gap-1.5 active:scale-95"
          >
            Участвовать <ChevronRight size={17} />
          </button>
        </div>
      </section>
    </div>
  );
}
