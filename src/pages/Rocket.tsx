import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Rocket, Play, HandCoins, FastForward, TrendingUp, Flame } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fmt } from '../lib/format';
import { BetSelector, PageHeader, HistoryList } from '../components/UI';
import { FAKE_PLAYERS } from '../lib/data';
import { ItemVisual } from '../components/ItemArt';
import { useNftCatalog, representativeRecords, nftRecordToItem } from '../lib/nft';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/telegram';

type Phase = 'ready' | 'flying' | 'cashed' | 'crashed';

const GROWTH = 0.12; // множитель = e^(GROWTH * t)

function genCrashPoint(): number {
  if (Math.random() < 0.03) return 1.0;
  const r = Math.random();
  const cp = Math.floor((0.99 / (1 - r)) * 100) / 100;
  return Math.min(50, Math.max(1.01, cp));
}

interface FakeCashout {
  user: string;
  at: number;
  bet: number;
  shown: boolean;
}

function genFakeCashouts(crash: number): FakeCashout[] {
  const users = [...FAKE_PLAYERS].sort(() => Math.random() - 0.5).slice(0, 6);
  return users
    .map((user) => {
      const at = Math.round((1.15 + Math.random() * Math.max(0.5, crash * 0.75)) * 100) / 100;
      return { user, at: Math.min(at, crash * 0.98), bet: [100, 250, 500, 1000][Math.floor(Math.random() * 4)], shown: false };
    })
    .filter((f) => f.at >= 1.15 && f.at < crash)
    .sort((a, b) => a.at - b.at);
}

const INITIAL_HISTORY = Array.from({ length: 12 }, () => Math.round(genCrashPoint() * 100) / 100);

export default function RocketPage() {
  const { spend, addBalance, recordRound, save, pushToast } = useGame();
  const [bet, setBet] = useState(250);
  const [phase, setPhase] = useState<Phase>('ready');
  const [mult, setMult] = useState(1);
  const [crashAt, setCrashAt] = useState<number | null>(null);
  const [cashoutAmount, setCashoutAmount] = useState(0);
  const [autoCash, setAutoCash] = useState(false);
  const [autoAt, setAutoAt] = useState('2.00');
  const [fakeFeed, setFakeFeed] = useState<FakeCashout[]>([]);
  const [pastCrashes, setPastCrashes] = useState<number[]>(INITIAL_HISTORY);
  const nftCatalog = useNftCatalog();
  const repItems = useMemo(() => representativeRecords(nftCatalog.records).map((r) => nftRecordToItem(r)), [nftCatalog.records]);
  const feedItemFor = (user: string) => {
    if (repItems.length === 0) return null;
    let h = 0;
    for (const ch of user) h = (h * 31 + ch.charCodeAt(0)) % 9973;
    return repItems[h % repItems.length];
  };

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const stateRef = useRef({
    phase: 'ready' as Phase,
    startAt: 0,
    crash: 2,
    points: [] as { t: number; m: number }[],
    fakes: [] as FakeCashout[],
    recorded: false,
    bet: 250,
    cashedAt: 0,
  });
  stateRef.current.phase = phase;

  /* ---------- отрисовка графика ---------- */
  const draw = useCallback((points: { t: number; m: number }[], crashed: boolean, currentM: number, showRocket = true) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // внутреннее разрешение под экран — чёткая графика на retina
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || 720;
    const targetW = Math.round(cw * dpr);
    const targetH = Math.round(((cw * 380) / 720) * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const W = canvas.width;
    const H = canvas.height;
    const S = W / 720;
    const padL = 52 * S;
    const padR = 46 * S;
    const padT = 18 * S;
    const padB = 34 * S;
    ctx.clearRect(0, 0, W, H);

    const maxT = Math.max(8, points.length ? points[points.length - 1].t : 8);
    const rawMaxM = Math.max(2, currentM);
    const LADDER = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 7, 10, 15, 20, 30, 50, 80, 120, 200];
    const maxM = LADDER.find((v) => v >= rawMaxM) ?? 200;
    const yOf = (m: number) => {
      const frac = Math.log(Math.max(1, m)) / Math.log(maxM);
      return H - padB - frac * (H - padT - padB);
    };
    const xOf = (t: number) => padL + ((W - padL - padR) * t) / maxT;

    // сетка: круглые значения множителя по Y и целые секунды по X
    ctx.strokeStyle = 'rgba(120,170,220,0.12)';
    ctx.lineWidth = Math.max(1, S);
    ctx.font = `${11 * S}px Inter, sans-serif`;
    ctx.fillStyle = 'rgba(142,163,188,0.9)';
    for (const v of LADDER) {
      if (v > maxM) break;
      const y = yOf(v);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
      ctx.fillText(`×${v}`, 4 * S, y + 4 * S);
    }
    const xStep = maxT <= 12 ? 2 : maxT <= 30 ? 5 : 10;
    for (let tt = 0; tt <= maxT + 0.001; tt += xStep) {
      const x = xOf(tt);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, H - padB);
      ctx.stroke();
      ctx.fillText(`${tt}с`, x - 8 * S, H - 12 * S);
    }

    if (points.length < 2) return;

    // заливка под кривой
    ctx.beginPath();
    points.forEach((pt, i) => {
      const x = xOf(pt.t);
      const y = yOf(pt.m);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = crashed ? '#f43f5e' : '#2aabee';
    ctx.lineWidth = 3.5 * S;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = crashed ? 'rgba(244,63,94,.7)' : 'rgba(42,171,238,.7)';
    ctx.shadowBlur = 12 * S;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.lineTo(xOf(points[points.length - 1].t), H - padB);
    ctx.lineTo(xOf(points[0].t), H - padB);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, padT, 0, H - padB);
    if (crashed) {
      grad.addColorStop(0, 'rgba(244,63,94,.28)');
      grad.addColorStop(1, 'rgba(244,63,94,0)');
    } else {
      grad.addColorStop(0, 'rgba(42,171,238,.30)');
      grad.addColorStop(1, 'rgba(42,171,238,0)');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // ракета — строго на кончике кривой, нос по касательной; при краше — взрыв в точке конца
    const lastP = points[points.length - 1];
    const prevP = points[Math.max(0, points.length - 2)];
    const tipX = xOf(lastP.t);
    const tipY = yOf(lastP.m);
    if (crashed) {
      ctx.save();
      ctx.translate(tipX, tipY);
      const R = 26 * S;
      ctx.lineCap = 'round';
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.3;
        const len = R * (i % 2 === 0 ? 1.3 : 0.7);
        ctx.strokeStyle = i % 2 === 0 ? '#fb7185' : '#fbbf24';
        ctx.lineWidth = 3.5 * S;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * R * 0.35, Math.sin(a) * R * 0.35);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff7ed';
      ctx.beginPath();
      ctx.arc(0, 0, 9 * S, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (showRocket) {
      const angle = Math.atan2(tipY - yOf(prevP.m), tipX - xOf(prevP.t));
      const flicker = 0.85 + 0.3 * Math.sin(performance.now() / 45);
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(angle);
      ctx.scale(S, S);
      ctx.shadowColor = 'rgba(42,171,238,.8)';
      ctx.shadowBlur = 14;
      // пламя позади корпуса
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(-30 * flicker, 6);
      ctx.lineTo(-24 * flicker, 0);
      ctx.lineTo(-30 * flicker, -6);
      ctx.closePath();
      ctx.fillStyle = '#fb923c';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(-21 * flicker, 3.5);
      ctx.lineTo(-18 * flicker, 0);
      ctx.lineTo(-21 * flicker, -3.5);
      ctx.closePath();
      ctx.fillStyle = '#fde68a';
      ctx.fill();
      // плавники
      ctx.fillStyle = '#0284c7';
      ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-18, 11); ctx.lineTo(-5, 9); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-18, -11); ctx.lineTo(-5, -9); ctx.closePath(); ctx.fill();
      // корпус: нос смотрит вправо (по касательной)
      const bodyGrad = ctx.createLinearGradient(-14, -10, 18, 10);
      bodyGrad.addColorStop(0, '#e0f2fe');
      bodyGrad.addColorStop(0.55, '#7dd3fc');
      bodyGrad.addColorStop(1, '#2aabee');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(-14, -8);
      ctx.quadraticCurveTo(2, -11, 18, 0);
      ctx.quadraticCurveTo(2, 11, -14, 8);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      // иллюминатор
      ctx.fillStyle = '#0c2a44';
      ctx.beginPath(); ctx.arc(4, 0, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath(); ctx.arc(5.4, -1.4, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }, []);

  useEffect(() => {
    draw([{ t: 0, m: 1 }, { t: 4, m: 1.6 }], false, 1.6, false);
  }, [draw]);

  /* ---------- игровой цикл ---------- */
  const finishCrash = useCallback(() => {
    const st = stateRef.current;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setPhase('crashed');
    setCrashAt(st.crash);
    setPastCrashes((prev) => [st.crash, ...prev].slice(0, 16));
    draw(st.points, true, st.crash);
    if (!st.recorded) {
      st.recorded = true;
      recordRound({
        game: 'rocket',
        bet: st.bet,
        payout: 0,
        win: false,
        detail: `Ракетка: краш на ×${st.crash.toFixed(2)}`,
      });
      sfx.crash(save.settings.sound);
      haptic('error', save.settings.haptics);
      pushToast({ title: 'Ракета взорвалась', text: `Краш на ×${st.crash.toFixed(2)} · ставка ${fmt(st.bet)} сгорела`, kind: 'lose' });
    } else {
      // игрок уже забрал деньги раньше
      sfx.pop(save.settings.sound);
    }
  }, [draw, recordRound, save.settings, pushToast]);

  const doCashout = useCallback(() => {
    const st = stateRef.current;
    if (st.phase !== 'flying') return;
    const m = Math.exp(GROWTH * ((performance.now() - st.startAt) / 1000));
    const amount = Math.floor(st.bet * m);
    st.cashedAt = m;
    st.recorded = true;
    addBalance(amount);
    setCashoutAmount(amount);
    setPhase('cashed');
    sfx.win(save.settings.sound);
    if (amount >= st.bet * 5) sfx.bigWin(save.settings.sound);
    haptic('success', save.settings.haptics);
    recordRound({
      game: 'rocket',
      bet: st.bet,
      payout: amount,
      win: true,
      detail: `Ракетка: забрал на ×${m.toFixed(2)}`,
    });
    pushToast({ title: `Забрано на ×${m.toFixed(2)}`, text: `+${fmt(amount)} монет`, kind: 'win' });
    // ракета продолжает лететь до краша в фоне (loop увидит фазу cashed)
  }, [addBalance, recordRound, pushToast, save.settings]);

  const loop = useCallback(() => {
    const st = stateRef.current;
    const elapsed = (performance.now() - st.startAt) / 1000;
    const m = Math.exp(GROWTH * elapsed);
    setMult(m);

    // точки сэмплируем ~20 раз/сек по времени
    const last = st.points[st.points.length - 1];
    if (!last || elapsed - last.t >= 0.05) {
      st.points.push({ t: elapsed, m });
    }
    draw(st.points, false, m);

    // фейковые игроки забирают
    let changed = false;
    st.fakes.forEach((f) => {
      if (!f.shown && m >= f.at) {
        f.shown = true;
        changed = true;
      }
    });
    if (changed) setFakeFeed([...st.fakes].reverse());

    // авто-вывод
    if (st.phase === 'flying' && autoCashRef.current) {
      const target = parseFloat(autoAtRef.current);
      if (!Number.isNaN(target) && m >= target) {
        doCashout();
      }
    }

    if (m >= st.crash) {
      // доводим точку до краша
      st.points.push({ t: Math.log(st.crash) / GROWTH, m: st.crash });
      finishCrash();
      return;
    }
    rafRef.current = requestAnimationFrame(loop);
  }, [draw, doCashout, finishCrash]);

  const autoCashRef = useRef(autoCash);
  autoCashRef.current = autoCash;
  const autoAtRef = useRef(autoAt);
  autoAtRef.current = autoAt;

  const launch = () => {
    if (phase === 'flying' || phase === 'cashed') return;
    if (!spend(bet)) {
      pushToast({ title: 'Не хватает монет', text: 'Забери бонус или снизь ставку', kind: 'lose' });
      haptic('error', save.settings.haptics);
      return;
    }
    const crash = genCrashPoint();
    const fakes = genFakeCashouts(crash);
    stateRef.current = {
      phase: 'flying',
      startAt: performance.now(),
      crash,
      points: [{ t: 0, m: 1 }],
      fakes,
      recorded: false,
      bet,
      cashedAt: 0,
    };
    setPhase('flying');
    setCrashAt(null);
    setCashoutAmount(0);
    setMult(1);
    setFakeFeed([]);
    sfx.spin(save.settings.sound);
    haptic('impact', save.settings.haptics);
    rafRef.current = requestAnimationFrame(loop);
  };

  const fastForward = () => {
    const st = stateRef.current;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    st.points.push({ t: Math.log(st.crash) / GROWTH, m: st.crash });
    finishCrash();
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const currentPayout = Math.floor(bet * mult);
  const profitAtCash = cashoutAmount - stateRef.current.bet;

  const crashChipColor = (v: number) =>
    v < 2 ? 'bg-rose-500/15 text-rose-300 border-rose-400/30' : v < 10 ? 'bg-sky-500/15 text-sky-300 border-sky-400/30' : 'bg-amber-500/15 text-amber-300 border-amber-400/40';

  return (
    <div>
      <PageHeader title="Ракетка" subtitle="Забирай выигрыш вовремя — ракета может взорваться!" icon={<Rocket size={22} />} />

      {/* прошлые краши */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 mb-3">
        <span className="text-xs font-bold text-muted shrink-0 inline-flex items-center gap-1 py-1.5 pr-1">
          <Flame size={14} className="text-orange-400" /> Прошлые раунды:
        </span>
        {pastCrashes.map((v, i) => (
          <span key={i} className={`shrink-0 text-xs font-extrabold px-2.5 py-1.5 rounded-full border ${crashChipColor(v)}`}>
            ×{v.toFixed(2)}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 flex flex-col gap-4">
          <div className="relative overflow-hidden rounded-[28px] border border-accent/25 bg-gradient-to-b from-[#12233b] to-[#0c1626] p-4 sm:p-5 shadow-card">
            <div className="stars-bg absolute inset-0 opacity-50 pointer-events-none" />
            {/* статус */}
            <div className="relative flex items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2">
                <TrendingUp size={17} className="text-accent2" />
                <span className="font-bold text-sm">
                  {phase === 'ready' && 'Готово к запуску'}
                  {phase === 'flying' && 'Ракета в полёте…'}
                  {phase === 'cashed' && 'Выигрыш забран — ракета летит дальше'}
                  {phase === 'crashed' && 'Взрыв!'}
                </span>
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={phase === 'crashed' ? `crash-${crashAt}` : phase + Math.floor(mult * 10)}
                  initial={{ scale: 0.92 }}
                  animate={{ scale: 1 }}
                  className={`font-black text-2xl sm:text-3xl tabular-nums ${
                    phase === 'crashed' ? 'text-rose-400' : phase === 'cashed' ? 'text-emerald-300' : 'text-white'
                  }`}
                >
                  {phase === 'crashed' ? `×${(crashAt ?? mult).toFixed(2)}` : `×${mult.toFixed(2)}`}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* график */}
            <div className="relative">
              <canvas ref={canvasRef} width={720} height={380} className="w-full h-auto rounded-2xl bg-black/25 border border-line" />
              {/* ракета и взрыв рисуются в канве строго на кончике кривой */}
              {phase === 'ready' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pointer-events-none">
                  <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}>
                    <Rocket size={54} fill="#2aabee" className="text-white rotate-45" style={{ filter: 'drop-shadow(0 0 16px rgba(42,171,238,.8))' }} />
                  </motion.div>
                  <span className="text-sm font-bold text-muted">Сделай ставку и запускай ракету</span>
                </div>
              )}
            </div>

            {/* итог раунда */}
            <AnimatePresence>
              {phase === 'cashed' && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-3 rounded-2xl bg-emerald-500/12 border border-emerald-400/35 px-4 py-3 flex items-center justify-between gap-3 flex-wrap"
                >
                  <div>
                    <div className="font-black text-emerald-300">+{fmt(cashoutAmount)} монет</div>
                    <div className="text-xs text-muted">Забрано на ×{stateRef.current.cashedAt.toFixed(2)} · чистый выигрыш +{fmt(Math.max(0, profitAtCash))}</div>
                  </div>
                  <button onClick={fastForward} className="inline-flex items-center gap-1.5 bg-panel2 border border-line text-xs font-bold px-3.5 h-9 rounded-xl hover:border-accent/60 active:scale-95 transition">
                    <FastForward size={15} /> К крашу
                  </button>
                </motion.div>
              )}
              {phase === 'crashed' && crashAt == null && null}
              {phase === 'crashed' && stateRef.current.recorded && stateRef.current.cashedAt > 0 && (
                <div className="mt-3 rounded-2xl bg-panel2 border border-line px-4 py-3 text-sm text-muted">
                  Ракета взорвалась на ×{crashAt?.toFixed(2)} — но вы уже забрали <b className="text-emerald-300">{fmt(cashoutAmount)}</b>
                </div>
              )}
            </AnimatePresence>

            {/* управление */}
            <div className="relative mt-4 flex flex-col gap-3">
              <BetSelector bet={bet} setBet={setBet} disabled={phase === 'flying' || phase === 'cashed'} min={10} max={50000} />
              <div className="flex items-center gap-2.5 flex-wrap">
                <label className="flex items-center gap-2 text-sm font-semibold text-muted cursor-pointer select-none">
                  <button
                    onClick={() => setAutoCash(!autoCash)}
                    className={`w-11 h-6 rounded-full relative transition ${autoCash ? 'bg-accent' : 'bg-panel3 border border-line'}`}
                    aria-label="Автовывод"
                  >
                    <motion.span animate={{ x: autoCash ? 22 : 2 }} className="absolute top-[2px] left-0 w-5 h-5 rounded-full bg-white shadow" />
                  </button>
                  Автовывод на
                </label>
                <input
                  value={autoAt}
                  onChange={(e) => setAutoAt(e.target.value.replace(/[^0-9.]/g, ''))}
                  inputMode="decimal"
                  className="w-20 h-9 rounded-xl bg-[var(--input-bg)] border border-line px-2.5 text-center font-bold outline-none focus:border-accent"
                />
                <span className="text-sm text-muted font-semibold">×</span>
                <div className="flex-1" />
                <span className="text-xs text-soft">Баланс: {fmt(save.balance)}</span>
              </div>

              {phase === 'flying' ? (
                <motion.button
                  onClick={doCashout}
                  animate={{ scale: [1, 1.02, 1] }}
                  transition={{ duration: 0.7, repeat: Infinity }}
                  className="w-full h-14 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-white text-lg font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(16,185,129,.45)] active:scale-[0.98]"
                >
                  <HandCoins size={22} /> Забрать {fmt(currentPayout)} монет
                </motion.button>
              ) : (
                <button
                  onClick={launch}
                  disabled={phase === 'cashed'}
                  className="w-full h-14 rounded-2xl btn-primary text-white text-lg font-black inline-flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98]"
                >
                  <Play size={20} fill="currentColor" />
                  {phase === 'crashed' ? 'Запустить снова' : `Запустить ракету за ${fmt(bet)}`}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 flex flex-col gap-4">
          <div className="bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
            <h3 className="font-extrabold mb-2 flex items-center gap-2">
              <Rocket size={17} className="text-accent2" /> Игроки этого раунда
            </h3>
            {fakeFeed.length === 0 ? (
              <p className="text-sm text-muted py-3 text-center">
                {phase === 'flying' || phase === 'cashed' ? 'Пока никто не забрал выигрыш…' : 'Запустите ракету — здесь появится лента игроков'}
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                <AnimatePresence>
                  {fakeFeed.slice(0, 7).map((f) => (
                    <motion.div
                      key={f.user + f.at}
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="flex items-center gap-2.5 bg-panel2 border border-line rounded-xl px-3 py-2"
                    >
                      {(() => {
                        const fi = feedItemFor(f.user);
                        return fi ? (
                          <ItemVisual item={fi} records={nftCatalog.records} size={30} />
                        ) : (
                          <span className="w-7 h-7 rounded-full bg-gradient-to-br from-sky-400 to-blue-700 flex items-center justify-center text-[11px] font-black text-white shrink-0">
                            {f.user.replace('@', '').slice(0, 1).toUpperCase()}
                          </span>
                        );
                      })()}
                      <span className="text-sm font-bold flex-1 truncate">{f.user}</span>
                      <span className="text-xs text-muted">×{f.at.toFixed(2)}</span>
                      <span className="text-xs font-extrabold text-emerald-300">+{fmt(Math.floor(f.bet * f.at))}</span>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
            <p className="text-[11px] text-soft mt-3 leading-relaxed">
              Множитель растёт экспоненциально. Краш может случиться в любой момент — даже на ×1.01, поэтому не жадничайте.
            </p>
          </div>

          <div className="bg-panel border border-line rounded-[24px] p-4 sm:p-5 shadow-soft">
            <h3 className="font-extrabold mb-2">Ваша история</h3>
            <HistoryList gameFilter="rocket" limit={7} />
          </div>
        </div>
      </div>
    </div>
  );
}
