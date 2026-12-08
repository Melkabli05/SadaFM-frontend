import { Capacitor } from '@capacitor/core';
import type { BackButtonListenerEvent } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

export function platform(): string {
  return Capacitor.getPlatform();
}

export async function configureNativeKeyboard(): Promise<void> {
  if (!isNative()) return;
  const { Keyboard, KeyboardResize } = await import('@capacitor/keyboard');
  await Keyboard.setResizeMode({ mode: KeyboardResize.Native });
}

export async function setNativeStatusBarTheme(isDark: boolean): Promise<void> {
  if (!isNative()) return;
  const { StatusBar, Style } = await import('@capacitor/status-bar');
  await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
}

export async function hideNativeSplash(): Promise<void> {
  if (!isNative()) return;
  const { SplashScreen } = await import('@capacitor/splash-screen');
  await SplashScreen.hide();
}

export async function listenForNativeBackButton(
  listener: (event: BackButtonListenerEvent) => void,
): Promise<PluginListenerHandle | undefined> {
  if (!isNative()) return undefined;
  const { App } = await import('@capacitor/app');
  return App.addListener('backButton', listener);
}

export async function exitNativeApp(): Promise<void> {
  if (!isNative()) return;
  const { App } = await import('@capacitor/app');
  await App.exitApp();
}
