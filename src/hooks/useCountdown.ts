import { useEffect, useState } from 'react';

export function useCountdown(target: string | null | undefined): { secondsLeft: number; formatted: string; ready: boolean } {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!target) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  if (!target) return { secondsLeft: 0, formatted: '00:00', ready: true };
  const targetTime = new Date(target).getTime();
  const secondsLeft = Math.max(0, Math.ceil((targetTime - now) / 1000));
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const hours = Math.floor(minutes / 60);

  const formatted =
    hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
      : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return { secondsLeft, formatted, ready: secondsLeft <= 0 };
}
