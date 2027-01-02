import { useEffect, useRef } from 'react';
import { getWebApp, haptic } from './sdk';

export { haptic };

/** Telegram BackButton: показываем на вложенных экранах и закрываем модалки. */
export function useBackButton(handler: (() => void) | null): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const webApp = getWebApp();
    if (!webApp) return;
    const callback = () => handlerRef.current?.();
    const backButton = webApp.BackButton;

    if (!handlerRef.current) {
      backButton.hide();
      return;
    }

    backButton.show();
    backButton.onClick(callback);
    return () => {
      backButton.offClick(callback);
      backButton.hide();
    };
  }, [handler !== null]);
}

export interface MainButtonOptions {
  text: string;
  visible: boolean;
  enabled?: boolean;
  loading?: boolean;
  onClick: () => void;
}

/** Telegram MainButton — используется как основная кнопка действия. */
export function useMainButton({ text, visible, enabled = true, loading = false, onClick }: MainButtonOptions): void {
  const clickRef = useRef(onClick);
  clickRef.current = onClick;

  useEffect(() => {
    const webApp = getWebApp();
    if (!webApp) return;
    const button = webApp.MainButton;
    const callback = () => clickRef.current();

    button.onClick(callback);
    return () => {
      button.offClick(callback);
      button.hide();
    };
  }, []);

  useEffect(() => {
    const webApp = getWebApp();
    if (!webApp) return;
    const button = webApp.MainButton;
    button.setText(text);
    if (visible) {
      button.show();
      if (enabled) button.enable();
      else button.disable();
      if (loading) button.showProgress(false);
      else button.hideProgress();
    } else {
      button.hide();
    }
  }, [text, visible, enabled, loading]);

  useEffect(() => {
    const webApp = getWebApp();
    return () => {
      webApp?.MainButton.hide();
    };
  }, []);
}

export function useTelegramTheme(): 'light' | 'dark' {
  return getWebApp()?.colorScheme ?? 'dark';
}
