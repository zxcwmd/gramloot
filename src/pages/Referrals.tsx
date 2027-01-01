import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Copy, Share2, Check, Gift, Trophy, Link2, Coins } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fmt } from '../lib/format';
import { PageHeader } from '../components/UI';
import { getTelegramProfile, shareUrl } from '../lib/telegram';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/telegram';

const MILESTONES = [
  { friends: 1, reward: 250, label: 'Первый друг' },
  { friends: 3, reward: 750, label: 'Тройка друзей' },
  { friends: 5, reward: 1500, label: 'Пятёрка' },
  { friends: 10, reward: 3500, label: 'Десятка' },
  { friends: 25, reward: 10000, label: 'Команда мечты' },
];

const LEADERS = [
  { user: '@krytoyy', invited: 128, earned: 94200 },
  { user: '@dreamer', invited: 96, earned: 71800 },
  { user: '@lucky1337', invited: 74, earned: 52300 },
  { user: '@neonfox', invited: 51, earned: 38900 },
  { user: '@moonlight', invited: 43, earned: 31250 },
];

export default function Referrals() {
  const { save, pushToast, addBalance, claimReferralMilestone, addReferralShare } = useGame();
  const profile = getTelegramProfile();
  const [copied, setCopied] = useState(false);

  const refCode = useMemo(() => {
    const base = profile.username ?? 'zxcuser';
    return `${base}_${profile.id}`;
  }, [profile.username, profile.id]);

  const refLink = `https://t.me/GramLOOTBot?start=ref_${refCode}`;

  // Демо-счётчик приглашённых: в реальном боте приходит с сервера.
  // Здесь засчитываем «поделился» как приглашение для наглядности прогресса.
  const invited = save.referralShares;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(refLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      pushToast({ title: 'Ссылка скопирована', text: 'Отправь её друзьям — пусть играют в GramLOOT', kind: 'info' });
    } catch {
      pushToast({ title: 'Ссылка готова', text: refLink, kind: 'info' });
    }
  };

  const doShare = () => {
    addReferralShare();
    sfx.pop(save.settings.sound);
    haptic('click', save.settings.haptics);
    shareUrl(refLink, 'Играй в GramLOOT: слоты, кейсы, апгрейды и ракетка за виртуальные монеты! 🎁');
    pushToast({ title: 'Демо-приглашение засчитано', text: 'В Telegram ссылка откроется в шаринге, а друг получит +500 на старте', kind: 'info' });
  };

  const claimMilestone = (friends: number, reward: number) => {
    if (claimReferralMilestone(friends)) {
      addBalance(reward);
      sfx.coin(save.settings.sound);
      haptic('success', save.settings.haptics);
      pushToast({ title: 'Награда за рефералов', text: `+${fmt(reward)} монет за ${friends} пригл.` , kind: 'coin' });
    }
  };

  const nextMilestone = MILESTONES.find((m) => !save.claimedReferralMilestones.includes(m.friends));
  const progressToNext = nextMilestone
    ? Math.min(1, invited / nextMilestone.friends)
    : 1;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Рефералы" subtitle="Приглашай друзей — получайте монеты вместе" icon={<Users size={22} />} />

      <section className="relative overflow-hidden rounded-[28px] border border-accent/25 bg-gradient-to-br from-[#14304f] via-[#10253e] to-[#0c1a2c] p-5 sm:p-6 shadow-card">
        <div className="stars-bg absolute inset-0 opacity-50 pointer-events-none" />
        <div className="relative grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <h2 className="text-xl font-black">Твоя реферальная ссылка</h2>
            <p className="text-sm text-muted mt-1.5 leading-relaxed">
              Друг, который перейдёт по ссылке и запустит GramLOOT, получит <b className="text-white">+500 монет</b> на старт.
              А ты — награды за каждого приглашённого.
            </p>
            <div className="flex items-center gap-2 mt-4 bg-black/30 border border-line rounded-2xl px-3.5 py-2.5 overflow-hidden">
              <Link2 size={16} className="text-accent2 shrink-0" />
              <span className="flex-1 min-w-0 text-sm font-semibold truncate">{refLink}</span>
            </div>
            <div className="text-[11px] text-soft mt-1.5">Твой код: <b className="text-muted">{refCode}</b></div>
            <div className="flex gap-2 mt-3.5 flex-wrap">
              <button onClick={copyLink} className="btn-primary text-white font-bold px-4 h-11 rounded-2xl inline-flex items-center gap-2 active:scale-95">
                {copied ? <Check size={17} /> : <Copy size={17} />}
                {copied ? 'Скопировано' : 'Копировать ссылку'}
              </button>
              <button onClick={doShare} className="bg-panel2 border border-line font-bold px-4 h-11 rounded-2xl inline-flex items-center gap-2 hover:border-accent/60 active:scale-95 transition">
                <Share2 size={17} className="text-accent2" /> Поделиться
              </button>
            </div>
          </div>

          <div className="bg-black/25 border border-line rounded-3xl p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold text-muted">Приглашено друзей</span>
              <span className="text-3xl font-black">{invited}</span>
            </div>
            <div className="h-3 rounded-full bg-panel3 overflow-hidden mt-3 border border-line">
              <motion.div
                className="h-full bg-gradient-to-r from-[#229ed9] to-[#2aabee] shadow-glow"
                animate={{ width: `${progressToNext * 100}%` }}
                transition={{ type: 'spring', stiffness: 90, damping: 20 }}
              />
            </div>
            <p className="text-xs text-muted mt-2">
              {nextMilestone
                ? <>До награды «{nextMilestone.label}» (+{fmt(nextMilestone.reward)}) нужно ещё <b className="text-white">{Math.max(0, nextMilestone.friends - invited)}</b> пригл.</>
                : 'Все реферальные награды получены! 🎉'}
            </p>
            <div className="grid grid-cols-3 gap-2 mt-3.5 text-center">
              <div className="bg-panel2 border border-line rounded-2xl py-2.5">
                <div className="font-extrabold">{invited}</div>
                <div className="text-[10px] text-muted font-semibold">поделился</div>
              </div>
              <div className="bg-panel2 border border-line rounded-2xl py-2.5">
                <div className="font-extrabold">{save.claimedReferralMilestones.length}</div>
                <div className="text-[10px] text-muted font-semibold">наград забрано</div>
              </div>
              <div className="bg-panel2 border border-line rounded-2xl py-2.5">
                <div className="font-extrabold text-amber-300">
                  {fmt(MILESTONES.filter((m) => save.claimedReferralMilestones.includes(m.friends)).reduce((a, m) => a + m.reward, 0))}
                </div>
                <div className="text-[10px] text-muted font-semibold">монет заработано</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Награды */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <h3 className="font-extrabold flex items-center gap-2 mb-3">
          <Gift size={19} className="text-accent2" /> Награды за приглашения
        </h3>
        <div className="flex flex-col gap-2">
          {MILESTONES.map((m) => {
            const claimed = save.claimedReferralMilestones.includes(m.friends);
            const ready = invited >= m.friends && !claimed;
            return (
              <div key={m.friends} className="flex items-center gap-3 bg-panel2 border border-line rounded-2xl px-3.5 py-2.5">
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border font-black text-sm ${claimed ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300' : ready ? 'bg-amber-400/15 border-amber-400/40 text-amber-300' : 'bg-panel3 border-line text-muted'}`}>
                  {claimed ? <Check size={17} /> : m.friends}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-bold text-sm">{m.label}</span>
                  <span className="block text-[11px] text-muted">{m.friends} пригл. · +{fmt(m.reward)} монет</span>
                </span>
                {claimed ? (
                  <span className="text-xs font-bold text-emerald-300">Получено</span>
                ) : ready ? (
                  <button onClick={() => claimMilestone(m.friends, m.reward)} className="btn-primary text-white text-xs font-extrabold px-3.5 h-9 rounded-xl active:scale-95 shrink-0 inline-flex items-center gap-1">
                    <Coins size={14} /> Забрать {fmt(m.reward)}
                  </button>
                ) : (
                  <span className="text-xs font-bold text-muted shrink-0">{invited}/{m.friends}</span>
                )}
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-soft mt-3">
          В демо-режиме браузера счётчик растёт от кнопки «Поделиться». В TelegramMini App друг засчитывается после запуска бота по твоей ссылке.
        </p>
      </section>

      {/* Лидеры */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <h3 className="font-extrabold flex items-center gap-2 mb-3">
          <Trophy size={19} className="text-amber-400" fill="currentColor" /> Топ рефереров
        </h3>
        <div className="divide-y divide-[var(--line)]">
          {LEADERS.map((l, i) => (
            <div key={l.user} className="flex items-center gap-3 py-2.5">
              <span className={`w-7 text-center font-black ${i === 0 ? 'text-amber-300' : i === 1 ? 'text-slate-200' : i === 2 ? 'text-amber-600' : 'text-muted'}`}>
                {i + 1}
              </span>
              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-400 to-blue-700 flex items-center justify-center text-xs font-black text-white shrink-0">
                {l.user.replace('@', '').slice(0, 1).toUpperCase()}
              </span>
              <span className="font-bold text-sm flex-1 truncate">{l.user}</span>
              <span className="text-xs text-muted hidden sm:inline">{l.invited} пригл.</span>
              <span className="font-extrabold text-sm text-amber-300">{fmt(l.earned)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
