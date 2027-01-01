import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Star, Gift, CalendarCheck, TicketPercent, ListChecks, Check, Copy, Coins, PartyPopper } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fmt, dateKey } from '../lib/format';
import { PROMO_CODES, dailyBonusForStreak, DAILY_STREAK_MAX } from '../lib/data';
import { PageHeader, useNow } from '../components/UI';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/telegram';

interface TaskDef {
  id: string;
  title: string;
  desc: string;
  reward: number;
  done: (s: ReturnType<typeof useGame>['save']) => boolean;
  progressText: (s: ReturnType<typeof useGame>['save']) => string;
}

const totalPlays = (s: TaskDef['done'] extends (s: infer S) => boolean ? S : never) =>
  (s as unknown as { stats: Record<string, { plays: number }> }).stats
    ? Object.values((s as unknown as { stats: Record<string, { plays: number }> }).stats).reduce((a, g) => a + g.plays, 0)
    : 0;

const TASKS: TaskDef[] = [
  {
    id: 'play-1', title: 'Первый шаг', desc: 'Сыграть любой раунд', reward: 100,
    done: (s) => totalPlays(s) >= 1, progressText: (s) => `${totalPlays(s)} / 1`,
  },
  {
    id: 'play-10', title: 'Разминка', desc: 'Сыграть 10 раундов во всех играх', reward: 300,
    done: (s) => totalPlays(s) >= 10, progressText: (s) => `${totalPlays(s)} / 10`,
  },
  {
    id: 'slots-5', title: 'Слот-игрок', desc: 'Крутить слоты 5 раз', reward: 250,
    done: (s) => s.stats.slots.plays >= 5, progressText: (s) => `${s.stats.slots.plays} / 5`,
  },
  {
    id: 'case-1', title: 'Первая коробка', desc: 'Открыть любой кейс', reward: 200,
    done: (s) => s.stats.cases.plays >= 1, progressText: (s) => `${s.stats.cases.plays} / 1`,
  },
  {
    id: 'rocket-3', title: 'Пилот', desc: 'Сыграть в Ракетку 3 раза', reward: 350,
    done: (s) => s.stats.rocket.plays >= 3, progressText: (s) => `${s.stats.rocket.plays} / 3`,
  },
  {
    id: 'win-5k', title: 'Крупная рыба', desc: 'Выиграть 5 000 монет за раунд', reward: 1000,
    done: (s) => Math.max(s.stats.slots.biggestWin, s.stats.cases.biggestWin, s.stats.upgrade.biggestWin, s.stats.rocket.biggestWin) >= 5000,
    progressText: (s) => `${fmt(Math.max(s.stats.slots.biggestWin, s.stats.cases.biggestWin, s.stats.upgrade.biggestWin, s.stats.rocket.biggestWin))} / 5 000`,
  },
];

function msUntilMidnight(now: number): number {
  const d = new Date(now);
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  return end.getTime() - now;
}

function fmtDuration(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function Bonuses() {
  const { save, claimDaily, claimPromo, claimTask, addBalance, pushToast, go } = useGame();
  const now = useNow(1000, true);
  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState('');
  const [justClaimed, setJustClaimed] = useState<string | null>(null);

  const today = dateKey();
  const dailyReady = save.daily.lastClaimDate !== today;
  const nextStreak = save.daily.streak === 0 ? 1 : save.daily.streak >= DAILY_STREAK_MAX ? 1 : save.daily.streak + 1;
  const nextAmount = dailyBonusForStreak(nextStreak);

  const flash = (id: string) => {
    setJustClaimed(id);
    window.setTimeout(() => setJustClaimed(null), 1400);
  };

  const doDaily = () => {
    const amount = claimDaily();
    if (amount != null) {
      flash('daily');
      sfx.coin(save.settings.sound);
      haptic('success', save.settings.haptics);
      pushToast({ title: 'Бонус получен!', text: `+${fmt(amount)} монет · день ${nextStreak} из ${DAILY_STREAK_MAX}`, kind: 'coin' });
    }
  };

  const doPromo = () => {
    const code = promoInput.trim().toUpperCase();
    setPromoError('');
    if (!code) return;
    const found = PROMO_CODES.find((p) => p.code === code);
    if (!found) {
      setPromoError('Такого промокода нет. Попробуй WELCOME1000 из подсказки ниже.');
      haptic('error', save.settings.haptics);
      return;
    }
    if (save.claimedPromos.includes(code)) {
      setPromoError('Этот промокод уже активирован.');
      return;
    }
    if (claimPromo(code, found.amount)) {
      flash(`promo-${code}`);
      sfx.win(save.settings.sound);
      haptic('success', save.settings.haptics);
      pushToast({ title: 'Промокод активирован', text: `${found.label}: +${fmt(found.amount)} монет`, kind: 'coin' });
      setPromoInput('');
    }
  };

  const doTask = (t: TaskDef) => {
    if (!t.done(save)) return;
    if (claimTask(t.id)) {
      addBalance(t.reward);
      flash(`task-${t.id}`);
      sfx.coin(save.settings.sound);
      haptic('success', save.settings.haptics);
      pushToast({ title: 'Задание выполнено', text: `${t.title}: +${fmt(t.reward)} монет`, kind: 'coin' });
    }
  };

  const tasks = useMemo(() => TASKS, []);

  const copyPromo = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      pushToast({ title: 'Скопировано', text: `Промокод ${code} в буфере обмена`, kind: 'info' });
    } catch {
      setPromoInput(code);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Бонусы и акции" subtitle="Монеты просто так — за вход, задания и промокоды" icon={<Star size={22} />} />

      {/* Ежедневный бонус */}
      <section className="relative overflow-hidden rounded-[28px] border border-amber-400/25 bg-gradient-to-br from-[#2a2110] via-[#182031] to-[#101d31] p-5 sm:p-6 shadow-card">
        <div className="stars-bg absolute inset-0 opacity-40 pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center gap-5">
          <motion.div animate={{ y: [0, -6, 0], rotate: [0, -3, 0] }} transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }} className="shrink-0">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-amber-300 to-orange-500 shadow-[0_10px_28px_rgba(245,158,11,.45)] flex items-center justify-center border border-amber-200/60">
              <Gift size={40} className="text-white" strokeWidth={1.9} />
            </div>
          </motion.div>
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-black flex items-center gap-2">
              Ежедневный бонус
              <span className="text-[11px] font-extrabold bg-amber-400/20 text-amber-300 border border-amber-400/40 rounded-full px-2 py-0.5">
                серия: {save.daily.streak} дн.
              </span>
            </h2>
            <p className="text-sm text-muted mt-1">
              {dailyReady
                ? `Заходи каждый день — бонус растёт: завтра уже ${fmt(dailyBonusForStreak(Math.min(DAILY_STREAK_MAX, nextStreak + 1)))} (серия сгорает при пропуске дня).`
                : `Сегодня получено. Следующий бонус через ${fmtDuration(msUntilMidnight(now))}.`}
            </p>
            {/* неделя */}
            <div className="flex gap-1.5 mt-3.5">
              {Array.from({ length: DAILY_STREAK_MAX }, (_, i) => {
                const day = i + 1;
                const amount = dailyBonusForStreak(day);
                const claimed = !dailyReady && day <= save.daily.streak;
                const isNext = dailyReady && day === nextStreak;
                return (
                  <div
                    key={day}
                    className={`flex-1 rounded-2xl border px-1 py-2 text-center transition ${
                      claimed
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                        : isNext
                          ? 'bg-amber-400/20 border-amber-300 shadow-[0_0_16px_rgba(251,191,36,.35)] text-amber-200'
                          : day === DAILY_STREAK_MAX
                            ? 'bg-panel2 border-amber-400/40 text-amber-300'
                            : 'bg-panel2 border-line text-muted'
                    }`}
                  >
                    <div className="text-[9px] font-bold uppercase">день {day}</div>
                    <div className="text-[11px] sm:text-xs font-extrabold mt-0.5 whitespace-nowrap">
                      {claimed ? <Check size={13} className="inline" /> : ''} {fmt(amount)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <button
            onClick={doDaily}
            disabled={!dailyReady}
            className="btn-primary text-white font-black px-6 h-13 py-3.5 rounded-2xl inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-50 active:scale-95 min-w-[170px]"
          >
            <CalendarCheck size={19} />
            {dailyReady ? `Забрать +${fmt(nextAmount)}` : `Через ${fmtDuration(msUntilMidnight(now))}`}
          </button>
        </div>
        {justClaimed === 'daily' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative mt-3 text-center text-amber-300 font-bold text-sm flex items-center justify-center gap-1.5">
            <PartyPopper size={16} /> Бонус начислен на баланс!
          </motion.div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Промокоды */}
        <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
          <h3 className="font-extrabold flex items-center gap-2 mb-1">
            <TicketPercent size={19} className="text-accent2" /> Промокоды
          </h3>
          <p className="text-xs text-muted mb-3">Введи код — монеты начислятся сразу. Каждый код активируется один раз.</p>
          <div className="flex gap-2">
            <input
              value={promoInput}
              onChange={(e) => {
                setPromoInput(e.target.value.toUpperCase());
                setPromoError('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && doPromo()}
              placeholder="Например, WELCOME1000"
              className="flex-1 min-w-0 h-12 rounded-2xl bg-[var(--input-bg)] border border-line px-4 font-bold uppercase outline-none focus:border-accent placeholder:normal-case placeholder:font-medium"
            />
            <button onClick={doPromo} className="btn-primary text-white font-bold px-5 h-12 rounded-2xl shrink-0 active:scale-95">
              Активировать
            </button>
          </div>
          {promoError && <p className="text-xs text-rose-300 font-semibold mt-2">{promoError}</p>}
          <div className="flex flex-col gap-2 mt-4">
            {PROMO_CODES.map((p) => {
              const used = save.claimedPromos.includes(p.code);
              return (
                <div key={p.code} className="flex items-center gap-3 bg-panel2 border border-line rounded-2xl px-3.5 py-2.5">
                  <span className="flex-1 min-w-0">
                    <span className="block font-extrabold text-sm tracking-wide">{p.code}</span>
                    <span className="block text-[11px] text-muted">{p.label} · +{fmt(p.amount)} монет</span>
                  </span>
                  {used ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 rounded-full px-2.5 py-1.5">
                      <Check size={13} /> Активирован
                    </span>
                  ) : (
                    <button
                      onClick={() => copyPromo(p.code)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold bg-panel3 border border-line rounded-full px-2.5 py-1.5 hover:border-accent/50 active:scale-95 transition"
                    >
                      <Copy size={13} /> Копировать
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Задания */}
        <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
          <h3 className="font-extrabold flex items-center gap-2 mb-1">
            <ListChecks size={19} className="text-accent2" /> Задания за монеты
          </h3>
          <p className="text-xs text-muted mb-3">Выполняй задания в играх и забирай награды одной кнопкой.</p>
          <div className="flex flex-col gap-2">
            {tasks.map((t) => {
              const claimed = save.claimedTasks.includes(t.id);
              const done = t.done(save);
              return (
                <div key={t.id} className="flex items-center gap-3 bg-panel2 border border-line rounded-2xl px-3.5 py-2.5">
                  <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${done && !claimed ? 'bg-amber-400/15 border-amber-400/40 text-amber-300' : 'bg-panel3 border-line text-muted'}`}>
                    <Coins size={17} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold text-sm truncate">{t.title}</span>
                    <span className="block text-[11px] text-muted truncate">{t.desc} · прогресс {t.progressText(save)}</span>
                  </span>
                  {claimed ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300 shrink-0">
                      <Check size={14} /> Готово
                    </span>
                  ) : done ? (
                    <button
                      onClick={() => doTask(t)}
                      className={`btn-primary text-white text-xs font-extrabold px-3.5 h-9 rounded-xl shrink-0 active:scale-95 ${justClaimed === `task-${t.id}` ? 'animate-glow' : ''}`}
                    >
                      +{fmt(t.reward)} забрать
                    </button>
                  ) : (
                    <button
                      onClick={() => go(t.id.startsWith('slots') ? 'slots' : t.id.startsWith('case') ? 'cases' : t.id.startsWith('rocket') ? 'rocket' : 'home')}
                      className="bg-panel3 border border-line text-xs font-bold px-3.5 h-9 rounded-xl shrink-0 hover:border-accent/50 active:scale-95 transition"
                    >
                      Играть
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <p className="text-center text-xs text-soft">
        Все бонусы — виртуальные монеты GramLOOT. Они не обмениваются на реальные деньги.
      </p>
      <span className="hidden">{now}</span>
    </div>
  );
}
