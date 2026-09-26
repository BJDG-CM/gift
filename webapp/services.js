import { useEffect, useState } from 'preact/hooks';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { getState } from './data/store.js';
import { confirmDialog } from './ui/overlay.jsx';
import { checkPermission, requestPermission, rescheduleNotifications } from './native/notifications.js';
import { isNative } from './native/platform.js';

/* ---------------- appearance ---------------- */

const darkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');

export function resolveTheme(setting) {
  if (setting === 'light' || setting === 'dark') return setting;
  return darkQuery?.matches ? 'dark' : 'light';
}

export function applyAppearance(settings) {
  const theme = resolveTheme(settings.theme);
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.accent = settings.accent;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0D0D0F' : '#F7F6F3');
  try {
    localStorage.setItem('gk_theme_hint', theme);
    localStorage.setItem('gk_accent_hint', settings.accent);
  } catch { /* storage unavailable */ }
  if (isNative) {
    SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
  }
}

export function watchSystemTheme(onChange) {
  darkQuery?.addEventListener?.('change', onChange);
}

/* ---------------- notifications ---------------- */

export function rescheduleNow() {
  const { items, settings } = getState();
  return rescheduleNotifications(items, settings.notify);
}

const ASKED_KEY = 'gk_notif_asked';

export async function askNotificationsOnce({ force = false } = {}) {
  if (!isNative) return;
  let asked = false;
  try { asked = localStorage.getItem(ASKED_KEY) === '1'; } catch { asked = false; }
  if (asked && !force) return;
  const permission = await checkPermission();
  if (permission === 'granted') return;
  try { localStorage.setItem(ASKED_KEY, '1'); } catch { /* ignore */ }
  const ok = await confirmDialog({
    icon: 'bell',
    title: '만료 전에 알려드릴까요?',
    message: '유효기간이 다가오면 잊지 않도록\n알림으로 알려드려요.',
    confirmLabel: '알림 받기',
    cancelLabel: '나중에'
  });
  if (!ok) return;
  await requestPermission();
  rescheduleNow();
}

/* ---------------- app lock ---------------- */

export async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function newSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function verifyPin(pin) {
  const { lock } = getState().settings;
  if (!lock.pinHash) return false;
  return (await hashPin(pin, lock.salt)) === lock.pinHash;
}

let locked = false;
let hiddenAt = 0;
const lockListeners = new Set();

function emitLock() {
  for (const listener of lockListeners) listener(locked);
}

export function lockIfEnabled() {
  const { lock } = getState().settings;
  if (lock.enabled && lock.pinHash) {
    locked = true;
    emitLock();
  }
}

export function unlock() {
  locked = false;
  emitLock();
}

export function isLocked() {
  return locked;
}

export function noteBackground() {
  hiddenAt = Date.now();
}

export function noteForeground() {
  const { lock } = getState().settings;
  if (!lock.enabled || !lock.pinHash || !hiddenAt) return;
  const elapsed = Date.now() - hiddenAt;
  if (elapsed >= (lock.timeout || 0) * 1000) lockIfEnabled();
  hiddenAt = 0;
}

export function useLocked() {
  const [value, setValue] = useState(locked);
  useEffect(() => {
    lockListeners.add(setValue);
    setValue(locked);
    return () => lockListeners.delete(setValue);
  }, []);
  return value;
}
