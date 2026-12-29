import { useEffect, useState } from 'preact/hooks';
import { hashPin, isLegacyHash, lockoutAfter, matchesPin, newSalt } from '../core/pin';
import type { LockSettings } from '../core/model';
import { getState, updateSettings } from '../data/store';
import { isAwayOnPurpose } from '../platform/native';

const FAILURES_KEY = 'gk_lock_failures';
/** Even a trip the app started itself locks after this long. */
const TRIP_LIMIT = 5 * 60_000;

let locked = false;
let hiddenAt = 0;
const listeners = new Set<(locked: boolean) => void>();

function setLocked(value: boolean): void {
  locked = value;
  for (const listener of listeners) listener(locked);
}

export function isLocked(): boolean {
  return locked;
}

export function useLocked(): boolean {
  const [value, setValue] = useState(locked);
  useEffect(() => {
    listeners.add(setValue);
    setValue(locked);
    return () => { listeners.delete(setValue); };
  }, []);
  return value;
}

export function lockIfEnabled(lock: LockSettings = getState().settings.lock): void {
  if (lock.enabled && lock.pinHash) setLocked(true);
}

export function onBackground(): void {
  hiddenAt = Date.now();
  // Locking on the way out means nothing is visible on the way back in.
  if (getState().settings.lock.timeout === 0 && !isAwayOnPurpose()) lockIfEnabled();
}

export function onForeground(): void {
  if (!hiddenAt) return;
  const elapsed = Date.now() - hiddenAt;
  hiddenAt = 0;
  const limit = isAwayOnPurpose() ? TRIP_LIMIT : getState().settings.lock.timeout * 1000;
  if (elapsed >= limit) lockIfEnabled();
}

/* ---------------- unlocking ---------------- */

interface Failures {
  count: number;
  until: number;
}

function readFailures(): Failures {
  try {
    const stored = JSON.parse(localStorage.getItem(FAILURES_KEY) ?? 'null');
    return { count: Number(stored?.count) || 0, until: Number(stored?.until) || 0 };
  } catch {
    return { count: 0, until: 0 };
  }
}

/** Milliseconds until another PIN may be tried. */
export function lockoutRemaining(): number {
  // Capped so that moving the clock can't lock the owner out for years.
  return Math.min(Math.max(0, readFailures().until - Date.now()), 3_600_000);
}

export function unlock(): void {
  localStorage.removeItem(FAILURES_KEY);
  setLocked(false);
}

export async function tryPin(pin: string): Promise<boolean> {
  if (lockoutRemaining() > 0) return false;
  const { lock } = getState().settings;
  if (await matchesPin(pin, lock.salt, lock.pinHash)) {
    unlock();
    if (isLegacyHash(lock.pinHash)) await savePin(pin);
    return true;
  }
  const count = readFailures().count + 1;
  localStorage.setItem(FAILURES_KEY, JSON.stringify({ count, until: Date.now() + lockoutAfter(count) }));
  return false;
}

export async function savePin(pin: string): Promise<void> {
  const salt = newSalt();
  const pinHash = await hashPin(pin, salt);
  await updateSettings(settings => ({ ...settings, lock: { ...settings.lock, enabled: true, salt, pinHash } }));
}

export function removePin(): Promise<void> {
  return updateSettings(settings => ({ ...settings, lock: { enabled: false, pinHash: '', salt: '', biometric: false, timeout: settings.lock.timeout } }));
}
