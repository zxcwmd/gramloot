import { motion } from 'framer-motion';
import { RefreshCw, Send, ShieldCheck, UserRound } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { LogoMark } from '../components/Logo';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';

export function SplashScreen() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-ink-900">
      <motion.div animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}>
        <LogoMark size={64} animate />
      </motion.div>
      <div className="text-sm font-semibold tracking-wide text-white">GramLOOT</div>
      <div className="h-1 w-32 overflow-hidden rounded-full bg-white/10">
        <motion.div
          className="h-full w-1/3 rounded-full bg-accent"
          animate={{ x: ['-100%', '300%'] }}
          transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>
      <p className="text-[11px] text-muted">Подключаемся к игровому серверу…</p>
    </div>
  );
}

export function AuthGate() {
  const { authError, retryAuth, loginAs, busy } = useApp();

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-ink-900 px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card w-full max-w-sm p-6 text-center"
      >
        <div className="flex justify-center">
          <LogoMark size={56} animate />
        </div>
        <div className="mt-4 flex justify-center">
          <Logo />
        </div>
        <h1 className="mt-5 text-lg font-bold text-white">Нужна авторизация</h1>
        <p className="mt-2 text-xs leading-relaxed text-muted">{authError ?? 'Откройте приложение через Telegram-бота GramLOOT.'}</p>

        <div className="mt-5 space-y-2">
          <Button fullWidth size="lg" icon={<RefreshCw className="h-4 w-4" />} loading={busy} onClick={() => void retryAuth()}>
            Повторить подключение
          </Button>
          <Button
            fullWidth
            variant="secondary"
            icon={<UserRound className="h-4 w-4" />}
            disabled={busy}
            onClick={() => void loginAs('player')}
          >
            Демо-игрок (dev)
          </Button>
          <Button
            fullWidth
            variant="ghost"
            icon={<ShieldCheck className="h-4 w-4" />}
            disabled={busy}
            onClick={() => void loginAs('admin')}
          >
            Администратор (dev)
          </Button>
        </div>

        <div className="mt-5 rounded-2xl border border-white/5 bg-white/[0.03] p-3 text-left text-[11px] leading-relaxed text-muted">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-white/80">
            <Send className="h-3.5 w-3.5 text-accent-400" />
            Как открыть Mini App
          </div>
          Dev-вход работает только при <code className="rounded bg-white/10 px-1">ALLOW_DEV_AUTH=true</code>. В продакшене бот проверяет подпись
          initData по алгоритму Telegram.
        </div>
      </motion.div>
    </div>
  );
}
