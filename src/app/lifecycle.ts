import { App as CapApp } from '@capacitor/app';
import { brandStyle } from '../core/brands';
import { isUsable } from '../core/model';
import * as db from '../data/db';
import { getImageDataUrl } from '../data/images';
import { getItem, getState, refreshExpiry, subscribe, updateItem, type State } from '../data/store';
import { importImages } from '../features/compose/session';
import { analyzeImage, clearExports, consumeSharedImages, isAndroid, isNative, onSharedImages, setSecure, updateWidget } from '../platform/native';
import { getNotificationStatus, initNotifications } from '../platform/notifications';
import { closeTopLayer, toast } from '../ui/overlay';
import { runBackHandler } from '../ui/page';
import { isLocked, onBackground, onForeground } from './lock';
import { rescheduleNow } from './reminders';
import { back, currentTab, navigate, selectTab } from './router';

function whenReady(): Promise<void> {
  if (getState().status === 'ready') return Promise.resolve();
  return new Promise(resolve => {
    const stop = subscribe(state => {
      if (state.status !== 'ready') return;
      stop();
      resolve();
    });
  });
}

/* ---------------- keep the system in step with the data ---------------- */

function pushWidget({ items, settings }: State): void {
  const upcoming = items.filter(isUsable).sort((a, b) => a.expiry.localeCompare(b.expiry)).slice(0, 12);
  updateWidget(
    upcoming.map(item => ({ id: item.id, name: item.name, brand: item.brand || item.category, expiry: item.expiry, ...brandStyle(item.brand, item.category || item.name) })),
    settings.lock.enabled
  );
}

function watchData(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let seen: { items?: unknown; notify?: unknown; locked?: boolean } = {};
  subscribe(state => {
    if (state.status !== 'ready') return;
    const next = { items: state.items, notify: state.settings.notify, locked: state.settings.lock.enabled };
    if (next.locked !== seen.locked) setSecure(next.locked);
    if (next.items === seen.items && next.notify === seen.notify && next.locked === seen.locked) return;
    seen = next;
    clearTimeout(timer);
    timer = setTimeout(() => {
      pushWidget(getState());
      void rescheduleNow();
    }, 250);
  });
}

/* ---------------- day changes ---------------- */

let today = new Date().toDateString();

function checkDay(): void {
  const now = new Date().toDateString();
  if (now === today) return;
  today = now;
  void refreshExpiry();
}

function watchMidnight(): void {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  setTimeout(() => { checkDay(); watchMidnight(); }, midnight.getTime() - now.getTime());
}

/* ---------------- native events ---------------- */

const LINKABLE = new Set(['', 'add', 'soon', 'item', 'present']);

async function openLink(target: string): Promise<void> {
  const path = target.replace(/^gifticonkeeper:\/*/, '').replace(/^\/+/, '');
  if (!LINKABLE.has(path.split(/[/?]/)[0] ?? '')) return;
  await whenReady();
  while (closeTopLayer()) { /* a link starts from a clear screen */ }
  navigate(path);
}

async function pullSharedImages(): Promise<void> {
  const { images, skipped } = await consumeSharedImages();
  if (skipped) toast(`사진 ${skipped}장은 열 수 없어 제외했어요`, { icon: 'alert' });
  if (!images.length) return;
  await whenReady();
  navigate('add');
  await importImages(images);
}

function handleBack(): void {
  if (isLocked()) { void CapApp.minimizeApp(); return; }
  if (closeTopLayer() || runBackHandler() || back()) return;
  if (currentTab() !== '') selectTab('');
  else void CapApp.minimizeApp();
}

/* ---------------- 1.x photos ---------------- */

/** 1.x kept only photos. Reads their barcodes once so they can be redrawn. */
async function findOldBarcodes(): Promise<void> {
  if (!isAndroid) return;
  const scanned = new Set(await db.getMeta<string[]>('barcodeScan', []));
  const targets = getState().items.filter(item => isUsable(item) && item.imageId && !item.barcode && !scanned.has(item.id));
  if (!targets.length) return;
  let found = 0;
  for (const { id, imageId } of targets) {
    try {
      const dataUrl = await getImageDataUrl(imageId);
      const barcode = dataUrl ? (await analyzeImage(dataUrl)).barcode : null;
      scanned.add(id);
      if (barcode && getItem(id)?.barcode === null) {
        await updateItem(id, { barcode });
        found += 1;
      }
    } catch { /* the model may still be downloading; next launch tries again */ }
  }
  await db.write({ meta: { barcodeScan: [...scanned] } });
  if (found) toast(`기존 기프티콘 ${found}개에서 바코드를 찾았어요`, { icon: 'barcode' });
}

export function startLifecycle(): void {
  watchData();
  watchMidnight();
  if (!isNative) return;

  void CapApp.addListener('backButton', handleBack);
  void CapApp.addListener('appUrlOpen', event => void openLink(event.url));
  void CapApp.getLaunchUrl().then(launch => { if (launch?.url) void openLink(launch.url); });
  void CapApp.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) { onBackground(); return; }
    onForeground();
    checkDay();
    void pullSharedImages();
    // Permission may have just been granted in system settings.
    if (['blocked', 'inexact', 'error'].includes(getNotificationStatus().kind)) void rescheduleNow();
  });
  onSharedImages(() => void pullSharedImages());
  void initNotifications(route => void openLink(route));
  void clearExports();
  void pullSharedImages();
  void whenReady().then(() => setTimeout(() => void findOldBarcodes(), 2500));
}
