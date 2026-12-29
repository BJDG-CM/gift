import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { getState, subscribe } from '../data/store';
import type { Settings, Theme } from '../core/model';
import { isNative } from '../platform/native';

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function resolveTheme(theme: Theme): 'light' | 'dark' {
  if (theme !== 'system') return theme;
  return systemDark.matches ? 'dark' : 'light';
}

function apply({ theme: setting, accent }: Settings): void {
  const theme = resolveTheme(setting);
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.accent = accent;
  try {
    // Read by index.html before the first paint of the next launch.
    localStorage.setItem('gk_theme_hint', setting);
    localStorage.setItem('gk_accent_hint', accent);
  } catch { /* only costs a flash */ }
  if (isNative) SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
}

export function watchAppearance(): void {
  let last = '';
  subscribe(({ status, settings }) => {
    const key = `${settings.theme}|${settings.accent}`;
    if (status !== 'ready' || key === last) return;
    last = key;
    apply(settings);
  });
  systemDark.addEventListener('change', () => { if (last) apply(getState().settings); });
}
