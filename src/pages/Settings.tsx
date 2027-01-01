import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Settings as SettingsIcon, Volume2, Vibrate, Sun, Moon, Smartphone, Download, Trash2,
  ShieldCheck, Info, ChevronRight, RotateCcw,
} from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fmt } from '../lib/format';
import { PageHeader, Modal, StatRow } from '../components/UI';
import { getTelegramProfile } from '../lib/telegram';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/telegram';
import type { Settings as SettingsType } from '../lib/types';

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      onClick={() => onChange(!value)}
      aria-label={label}
      className={`w-12 h-7 rounded-full relative shrink-0 transition ${value ? 'bg-accent shadow-glow' : 'bg-panel3 border border-line'}`}
    >
      <motion.span animate={{ x: value ? 24 : 3 }} transition={{ type: 'spring', stiffness: 500, damping: 32 }} className="absolute top-[2px] left-0 w-6 h-6 rounded-full bg-white shadow" />
    </button>
  );
}

export default function Settings() {
  const { save, updateSettings, resetProgress, exportSave, pushToast, go } = useGame();
  const profile = getTelegramProfile();
  const [confirmReset, setConfirmReset] = useState(false);
  const settings = save.settings;

  const totalPlays = save.stats.slots.plays + save.stats.cases.plays + save.stats.upgrade.plays + save.stats.rocket.plays;

  const themeOptions: { id: SettingsType['theme']; label: string; desc: string; icon: typeof Sun }[] = [
    { id: 'auto', label: 'Как в Telegram', desc: 'Светлая или тёмная по теме Telegram', icon: Smartphone },
    { id: 'dark', label: 'Тёмная', desc: 'Фирменный тёмный GramLOOT (#0B111B)', icon: Moon },
    { id: 'light', label: 'Светлая', desc: 'Светлая тема для дня', icon: Sun },
  ];

  const doExport = () => {
    const data = exportSave();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gramloot-save.json';
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'Сохранение выгружено', text: 'gramloot-save.json скачан', kind: 'info' });
  };

  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <PageHeader title="Настройки" subtitle="Звук, вибрация, тема и прогресс" icon={<SettingsIcon size={22} />} />

      {/* Уведомления / звук */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <h3 className="font-extrabold mb-1">Интерфейс</h3>
        <p className="text-xs text-muted mb-2">Настройки сохраняются автоматически и работают на этом устройстве.</p>

        <div className="flex items-center gap-3 py-3 border-b border-line">
          <span className="w-10 h-10 rounded-xl bg-panel2 border border-line flex items-center justify-center text-accent2 shrink-0">
            <Volume2 size={18} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block font-bold text-sm">Звуковые эффекты</span>
            <span className="block text-xs text-muted">Клики, вращения, выигрыши и взрывы (синтез WebAudio)</span>
          </span>
          <Toggle
            label="Звук"
            value={settings.sound}
            onChange={(v) => {
              updateSettings({ sound: v });
              if (v) sfx.pop(true);
            }}
          />
        </div>

        <div className="flex items-center gap-3 py-3 border-b border-line">
          <span className="w-10 h-10 rounded-xl bg-panel2 border border-line flex items-center justify-center text-accent2 shrink-0">
            <Vibrate size={18} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block font-bold text-sm">Тактильная отдача</span>
            <span className="block text-xs text-muted">HapticFeedback Telegram при действиях и выигрышах</span>
          </span>
          <Toggle
            label="Вибрация"
            value={settings.haptics}
            onChange={(v) => {
              updateSettings({ haptics: v });
              if (v) haptic('success', true);
            }}
          />
        </div>

        <div className="pt-4">
          <div className="font-bold text-sm mb-2.5">Тема оформления</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = settings.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => {
                    updateSettings({ theme: opt.id });
                    pushToast({ title: 'Тема изменена', text: opt.id === 'auto' ? `Сейчас: ${profile.colorScheme === 'light' ? 'светлая' : 'тёмная'} (по Telegram)` : opt.label, kind: 'info' });
                  }}
                  className={`rounded-2xl border p-3.5 text-left transition active:scale-[0.97] ${active ? 'border-accent bg-accent/12 shadow-glow' : 'border-line bg-panel2 hover:border-accent/40'}`}
                >
                  <Icon size={20} className={active ? 'text-accent2' : 'text-muted'} />
                  <span className="block font-bold text-sm mt-2">{opt.label}</span>
                  <span className="block text-[11px] text-muted mt-0.5 leading-snug">{opt.desc}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-soft mt-2">
            Режим «Как в Telegram» берёт colorScheme и themeParams из Mini App SDK при открытии внутри Telegram.
          </p>
        </div>
      </section>

      {/* Прогресс */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <h3 className="font-extrabold mb-2">Прогресс игры</h3>
        <StatRow label="Баланс" value={`${fmt(save.balance)} монет`} accent />
        <StatRow label="Предметов в инвентаре" value={fmt(save.inventory.length)} />
        <StatRow label="Сыграно раундов" value={fmt(totalPlays)} />
        <StatRow label="Записей в истории" value={fmt(save.history.length)} />
        <StatRow label="Аккаунт создан" value={new Date(save.createdAt).toLocaleDateString('ru-RU')} />

        <div className="flex flex-wrap gap-2.5 mt-4">
          <button onClick={doExport} className="bg-panel2 border border-line font-bold px-4 h-11 rounded-2xl inline-flex items-center gap-2 hover:border-accent/60 active:scale-95 transition">
            <Download size={17} className="text-accent2" /> Скачать сохранение (JSON)
          </button>
          <button
            onClick={() => setConfirmReset(true)}
            className="bg-rose-500/12 border border-rose-400/35 text-rose-200 font-bold px-4 h-11 rounded-2xl inline-flex items-center gap-2 hover:border-rose-400/70 active:scale-95 transition"
          >
            <Trash2 size={17} /> Сбросить прогресс
          </button>
        </div>
        <p className="text-[11px] text-soft mt-2.5 leading-relaxed">
          Сброс удалит баланс, инвентарь, статистику, бонусы и достижения на этом устройстве — и начнёт игру заново с {fmt(12450)} монетами.
        </p>
      </section>

      {/* О приложении */}
      <section className="bg-panel border border-line rounded-[24px] p-5 shadow-soft">
        <h3 className="font-extrabold flex items-center gap-2 mb-2">
          <Info size={18} className="text-accent2" /> О GramLOOT
        </h3>
        <div className="flex items-center gap-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 px-3.5 py-3 mb-3">
          <ShieldCheck size={20} className="text-emerald-300 shrink-0" />
          <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed" style={{ color: 'var(--text)' }}>
            GramLOOT — развлекательная игра только с <b>виртуальной валютой</b>. Здесь нет реальных ставок,
            вывода средств и обмена на деньги. Монеты нельзя купить за реальные деньги.
          </p>
        </div>
        <StatRow label="Платформа" value={profile.inTelegram ? 'Telegram Mini App' : 'Браузер (демо)'} />
        <StatRow label="Пользователь Telegram" value={`@${profile.username ?? '—'} (ID ${profile.id})`} />
        <StatRow label="Игры" value="Слоты · Кейсы · Апгрейды · Ракетка" />
        <button onClick={() => go('bonuses')} className="mt-3 w-full flex items-center justify-between bg-panel2 border border-line rounded-2xl px-4 h-12 font-bold hover:border-accent/50 active:scale-[0.99] transition">
          <span>Забрать ежедневный бонус</span>
          <ChevronRight size={17} className="text-accent2" />
        </button>
        <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="mt-2 w-full flex items-center justify-between bg-panel2 border border-line rounded-2xl px-4 h-12 font-bold hover:border-accent/50 active:scale-[0.99] transition">
          <span className="inline-flex items-center gap-2"><RotateCcw size={16} className="text-muted" /> К началу страницы</span>
          <ChevronRight size={17} className="text-accent2" />
        </button>
      </section>

      {/* Сброс */}
      <Modal open={confirmReset} onClose={() => setConfirmReset(false)}>
        <div className="p-6">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center text-rose-300 mb-3">
            <Trash2 size={24} />
          </div>
          <h3 className="text-xl font-black">Сбросить весь прогресс?</h3>
          <p className="text-sm text-muted mt-2 leading-relaxed">
            Баланс, инвентарь, статистика, история, бонусы и достижения будут удалены.
            Игра начнётся заново с 12 450 монет. Действие нельзя отменить.
          </p>
          <div className="grid grid-cols-2 gap-2.5 mt-5">
            <button onClick={() => setConfirmReset(false)} className="h-12 rounded-2xl bg-panel2 border border-line font-bold active:scale-95 transition">
              Отмена
            </button>
            <button
              onClick={() => {
                resetProgress();
                setConfirmReset(false);
                pushToast({ title: 'Прогресс сброшен', text: 'Новая игра началась с 12 450 монет', kind: 'info' });
              }}
              className="h-12 rounded-2xl bg-gradient-to-b from-rose-500 to-rose-600 text-white font-bold active:scale-95 transition shadow-soft"
            >
              Сбросить всё
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
