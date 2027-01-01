import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GameProvider, useGame } from './store/GameContext';
import { Shell } from './components/Layout';
import { Toasts } from './components/UI';
import { telegramColorScheme } from './lib/telegram';
import Home from './pages/Home';
import Slots from './pages/Slots';
import Cases from './pages/Cases';
import Upgrades from './pages/Upgrades';
import RocketPage from './pages/Rocket';
import Bonuses from './pages/Bonuses';
import Referrals from './pages/Referrals';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import Admin from './pages/Admin';

function ThemedShell() {
  const { save, page } = useGame();

  // тема: настройка пользователя или тема Telegram (auto)
  useEffect(() => {
    const root = document.documentElement;
    const mode = save.settings.theme;
    const theme = mode === 'auto' ? telegramColorScheme() : mode;
    root.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#eef3f9' : '#0b111b');
  }, [save.settings.theme]);

  // слушаем смену темы Telegram, если режим auto
  useEffect(() => {
    if (save.settings.theme !== 'auto') return;
    const wa = window.Telegram?.WebApp;
    if (!wa) return;
    const onChange = () => {
      document.documentElement.setAttribute('data-theme', telegramColorScheme());
    };
    try {
      wa.onEvent('themeChanged', onChange);
      return () => {
        try {
          wa.offEvent('themeChanged', onChange);
        } catch {
          /* noop */
        }
      };
    } catch {
      return undefined;
    }
  }, [save.settings.theme]);

  return (
    <Shell>
      <AnimatePresence mode="wait">
        <motion.div
          key={page}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
        >
          {page === 'home' && <Home />}
          {page === 'slots' && <Slots />}
          {page === 'cases' && <Cases />}
          {page === 'upgrades' && <Upgrades />}
          {page === 'rocket' && <RocketPage />}
          {page === 'bonuses' && <Bonuses />}
          {page === 'referrals' && <Referrals />}
          {page === 'profile' && <Profile />}
          {page === 'settings' && <Settings />}
          {page === 'admin' && <Admin />}
        </motion.div>
      </AnimatePresence>
      <Toasts />
    </Shell>
  );
}

export default function App() {
  return (
    <GameProvider>
      <ThemedShell />
    </GameProvider>
  );
}
