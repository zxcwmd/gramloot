import type { TgProfile } from './types';

/**
 * Интеграция с Telegram Mini Apps SDK (@telegram-apps/sdk-react) +
 * WebApp API из telegram-web-app.js.
 * Вне Telegram (обычный браузер) всё деградирует в демо-профиль,
 * поэтому приложение полностью играбельно и в preview.
 */

let inited = false;

function webApp(): TelegramWebApp | undefined {
  try {
    return window.Telegram?.WebApp;
  } catch {
    return undefined;
  }
}

export function initTelegram(): void {
  if (inited) return;
  inited = true;
  // Официальный SDK v3: вне Telegram бросает ошибку — глушим.
  void (async () => {
    try {
      const sdk = await import('@telegram-apps/sdk-react');
      sdk.init();
      try {
        sdk.miniApp.mount();
      } catch {
        /* mounting не обязателен для нашей работы */
      }
    } catch {
      /* не Telegram-окружение — работаем через WebApp fallback / демо */
    }
  })();
  const wa = webApp();
  if (wa) {
    try {
      wa.ready();
      wa.expand();
    } catch {
      /* noop */
    }
  }
}

export function getTelegramProfile(): TgProfile {
  const wa = webApp();
  const user = wa?.initDataUnsafe?.user;
  if (user) {
    return {
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      username: user.username,
      photoUrl: user.photo_url,
      isPremium: user.is_premium,
      inTelegram: true,
      colorScheme: wa?.colorScheme ?? 'dark',
    };
  }
  return {
    id: 424242,
    firstName: 'zxcuser',
    username: 'zxcuser',
    inTelegram: false,
    colorScheme: 'dark',
  };
}

export function telegramColorScheme(): 'light' | 'dark' {
  return webApp()?.colorScheme ?? 'dark';
}

export function haptic(
  kind: 'click' | 'success' | 'error' | 'warning' | 'impact',
  enabled: boolean,
): void {
  if (!enabled) return;
  const wa = webApp();
  if (!wa) return;
  try {
    if (kind === 'success' || kind === 'error' || kind === 'warning') {
      wa.HapticFeedback.notificationOccurred(kind);
    } else if (kind === 'impact') {
      wa.HapticFeedback.impactOccurred('medium');
    } else {
      wa.HapticFeedback.selectionChanged();
    }
  } catch {
    /* noop */
  }
}

export function openTelegramLink(url: string): void {
  const wa = webApp();
  try {
    if (wa) wa.openTelegramLink(url);
    else window.open(url, '_blank', 'noopener,noreferrer');
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

/** Поделиться через Telegram (fallback — обычная ссылка) */
export function shareUrl(url: string, text: string): void {
  const shareLink = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  openTelegramLink(shareLink);
}
