/**
 * Типизированная обёртка над официальным Telegram Web Apps API
 * (telegram-web-app.js подключается в index.html).
 * Документация: https://core.telegram.org/bots/webapps
 */

export interface TelegramThemeParams {
  bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  secondary_bg_color?: string;
  header_bg_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  section_header_text_color?: string;
  subtitle_text_color?: string;
  destructive_text_color?: string;
}

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: {
    query_id?: string;
    user?: TelegramUser;
    auth_date?: number;
    hash?: string;
    start_param?: string;
  };
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  themeParams: TelegramThemeParams;
  isExpanded: boolean;
  viewportHeight: number;
  viewportStableHeight: number;
  headerColor: string;
  backgroundColor: string;
  isFullscreen?: boolean;
  ready: () => void;
  expand: () => void;
  close: () => void;
  setHeaderColor: (color: string) => void;
  setBackgroundColor: (color: string) => void;
  setBottomBarColor?: (color: string) => void;
  enableClosingConfirmation: () => void;
  disableClosingConfirmation: () => void;
  isVersionAtLeast: (version: string) => boolean;
  disableVerticalSwipes?: () => void;
  enableVerticalSwipes?: () => void;
  requestFullscreen?: () => void;
  exitFullscreen?: () => void;
  openInvoice: (url: string, callback?: (status: string) => void) => void;
  openTelegramLink: (url: string) => void;
  openLink: (url: string, options?: { try_instant_view?: boolean }) => void;
  showAlert: (message: string, callback?: () => void) => void;
  showConfirm: (message: string, callback?: (confirmed: boolean) => void) => void;
  HapticFeedback: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
  };
  BackButton: {
    isVisible: boolean;
    show: () => void;
    hide: () => void;
    onClick: (callback: () => void) => void;
    offClick: (callback: () => void) => void;
  };
  MainButton: {
    text: string;
    isVisible: boolean;
    isActive: boolean;
    isProgressVisible: boolean;
    setText: (text: string) => void;
    show: () => void;
    hide: () => void;
    enable: () => void;
    disable: () => void;
    showProgress: (leaveActive?: boolean) => void;
    hideProgress: () => void;
    onClick: (callback: () => void) => void;
    offClick: (callback: () => void) => void;
    setParams: (params: {
      text?: string;
      color?: string;
      text_color?: string;
      is_active?: boolean;
      is_visible?: boolean;
    }) => void;
  };
  onEvent: (event: string, callback: () => void) => void;
  offEvent: (event: string, callback: () => void) => void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getWebApp(): TelegramWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

export function isTelegramEnvironment(): boolean {
  const webApp = getWebApp();
  return Boolean(webApp && webApp.initData);
}

export function getInitData(): string {
  return getWebApp()?.initData ?? '';
}

export function getTelegramUser(): TelegramUser | null {
  return getWebApp()?.initDataUnsafe?.user ?? null;
}

/** Инициализация Mini App: разворот, цвета, высота, отключение свайпа-закрытия. */
export function initTelegram(): void {
  const webApp = getWebApp();
  if (!webApp) return;

  try {
    webApp.ready();
    webApp.expand();
    webApp.setHeaderColor('#0B111B');
    webApp.setBackgroundColor('#0B111B');
    webApp.setBottomBarColor?.('#0B111B');
    webApp.disableVerticalSwipes?.();
    if (webApp.isVersionAtLeast('8.0') && !webApp.isFullscreen) {
      // Полноэкранный режим доступен не во всех клиентах — вызываем безопасно.
      webApp.disableVerticalSwipes?.();
    }
    applyViewportVariables();
    webApp.onEvent('viewportChanged', applyViewportVariables);
    webApp.onEvent('themeChanged', applyViewportVariables);
  } catch (error) {
    console.warn('[telegram] init error', error);
  }
}

export function applyViewportVariables(): void {
  const webApp = getWebApp();
  const height = webApp?.viewportStableHeight || window.innerHeight;
  document.documentElement.style.setProperty('--tg-viewport-height', `${height}px`);
}

export function haptic(type: 'light' | 'medium' | 'heavy' | 'success' | 'error' | 'warning' | 'selection'): void {
  const webApp = getWebApp();
  if (!webApp) return;
  try {
    if (type === 'success' || type === 'error' || type === 'warning') {
      webApp.HapticFeedback.notificationOccurred(type);
    } else if (type === 'selection') {
      webApp.HapticFeedback.selectionChanged();
    } else {
      webApp.HapticFeedback.impactOccurred(type);
    }
  } catch {
    /* haptics недоступны на desktop */
  }
}

/** Открывает счёт Telegram Stars. Статус 'paid' означает только UI-подтверждение. */
export function openTelegramInvoice(url: string): Promise<string> {
  const webApp = getWebApp();
  if (!webApp) return Promise.reject(new Error('Открыть счёт можно только внутри Telegram'));
  return new Promise((resolve, reject) => {
    try {
      webApp.openInvoice(url, (status) => {
        if (status === 'failed') reject(new Error('Платёж не прошёл'));
        else resolve(status);
      });
    } catch (error) {
      reject(error instanceof Error ? error : new Error('Не удалось открыть счёт'));
    }
  });
}

export function showTelegramAlert(message: string): void {
  const webApp = getWebApp();
  if (webApp) webApp.showAlert(message);
  else window.alert(message);
}

export function getPlatform(): string {
  return getWebApp()?.platform ?? 'web';
}
