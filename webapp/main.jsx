import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/screens.css';

import { render } from 'preact';
import { App as CapApp } from '@capacitor/app';
import { App } from './App.jsx';
import { getItem, getState, init, refreshExpiry, subscribe, updateItem, watchItems } from './data/store.js';
import { getMeta, setMeta } from './data/db.js';
import { getImageDataUrl } from './data/images.js';
import { back, canGoBack, navigate, parsePath, TAB_ROOTS } from './ui/router.js';
import { closeTopLayer, runBackHandlers, toast } from './ui/overlay.jsx';
import { getNotificationStatus, initNotifications, rescheduleNotifications } from './native/notifications.js';
import { analyzeImage, consumeSharedImages, isAndroid, isNative, onSharedImages, updateWidget } from './native/platform.js';
import { applyAppearance, isLocked, lockIfEnabled, noteBackground, noteForeground, watchSystemTheme } from './services.js';
import { startImport } from './screens/Add.jsx';
import { brandStyle } from './lib/brands.mjs';

render(<App />, document.getElementById('app'));

/* ---------------- appearance ---------------- */

let lastAppearance = '';
subscribe(state => {
  const key = `${state.settings.theme}|${state.settings.accent}`;
  if (key !== lastAppearance) {
    lastAppearance = key;
    applyAppearance(state.settings);
  }
});
watchSystemTheme(() => applyAppearance(getState().settings));

/* ---------------- side effects of item changes ---------------- */

let lastNotifyKey = '';
function syncNotifications(state, force = false) {
  const key = JSON.stringify([
    state.settings.notify,
    state.items.filter(item => item.status === 'active' && !item.deletedAt).map(item => [item.id, item.name, item.brand, item.expiry, item.balance])
  ]);
  if (!force && key === lastNotifyKey) return;
  lastNotifyKey = key;
  rescheduleNotifications(state.items, state.settings.notify);
}

function syncWidget(state) {
  const upcoming = state.items
    .filter(item => item.status === 'active' && !item.deletedAt)
    .sort((a, b) => a.expiry.localeCompare(b.expiry))
    .slice(0, 12)
    .map(item => ({ id: item.id, name: item.name, brand: item.brand || item.category, expiry: item.expiry, color: brandStyle(item.brand, item.category || item.name).color }));
  updateWidget(upcoming, { active: state.items.filter(item => item.status === 'active' && !item.deletedAt).length });
}

watchItems(state => {
  syncNotifications(state);
  syncWidget(state);
});
let lastNotifySettings = null;
subscribe(state => {
  if (state.status === 'ready' && state.settings.notify !== lastNotifySettings) {
    lastNotifySettings = state.settings.notify;
    syncNotifications(state);
  }
});

/* ---------------- deep links & native events ---------------- */

function openRoute(route) {
  if (!route) return;
  const path = route.replace(/^gifticonkeeper:\/\/?/, '').replace(/^\/+/, '');
  const whenReady = () => {
    if (getState().status !== 'ready') { setTimeout(whenReady, 120); return; }
    navigate(path || '');
  };
  whenReady();
}

async function pullSharedImages() {
  const { images } = await consumeSharedImages();
  if (!images?.length) return;
  const waitReady = () => new Promise(resolve => {
    const check = () => (getState().status === 'ready' ? resolve() : setTimeout(check, 120));
    check();
  });
  await waitReady();
  if (parsePath(location.hash.replace(/^#\/?/, '')).parts[0] !== 'add') navigate('add');
  startImport(images, { append: false });
}

let lastActiveDay = new Date().toDateString();

if (isNative) {
  CapApp.addListener('backButton', () => {
    if (closeTopLayer()) return;
    if (isLocked()) { CapApp.minimizeApp(); return; }
    if (runBackHandlers()) return;
    const current = parsePath(location.hash.replace(/^#\/?/, '')).path;
    if (canGoBack()) back();
    else if (current !== '' && TAB_ROOTS.includes(current)) navigate('', { replace: true });
    else if (current !== '') navigate('', { replace: true });
    else CapApp.minimizeApp();
  });

  CapApp.addListener('appUrlOpen', event => openRoute(event.url));
  CapApp.getLaunchUrl().then(result => result?.url && openRoute(result.url)).catch(() => {});

  CapApp.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) {
      noteBackground();
      return;
    }
    noteForeground();
    pullSharedImages();
    const today = new Date().toDateString();
    if (today !== lastActiveDay) {
      // Crossing midnight changes D-day labels, expiry status and which
      // reminders are still in the future.
      lastActiveDay = today;
      refreshExpiry();
      syncNotifications(getState(), true);
      syncWidget(getState());
    } else if (['blocked', 'inexact', 'error'].includes(getNotificationStatus().kind)) {
      // The user may have just granted permission in system settings.
      syncNotifications(getState(), true);
    }
  });

  onSharedImages(() => pullSharedImages());
  initNotifications(route => openRoute(route));
}

/* ---------------- barcode backfill ---------------- */

// Items saved by 1.x only kept the photo. Read their barcodes once so the
// detail and present screens can show a crisp, scannable code.
async function backfillBarcodes() {
  if (!isAndroid) return;
  const scanned = new Set(await getMeta('barcodeScan', []));
  const targets = getState().items.filter(item => item.imageId && !item.barcode && !item.deletedAt && item.status === 'active' && !scanned.has(item.id));
  let found = 0;
  for (const item of targets) {
    try {
      const dataUrl = await getImageDataUrl(item.imageId);
      if (!dataUrl) { scanned.add(item.id); continue; }
      const result = await analyzeImage(dataUrl);
      scanned.add(item.id);
      if (result.barcode && !getItem(item.id)?.barcode) {
        await updateItem(item.id, { barcode: result.barcode });
        found += 1;
      }
    } catch {
      // The on-device model may still be downloading; retry on a later launch.
    }
  }
  await setMeta('barcodeScan', [...scanned]);
  if (found) toast(`기존 기프티콘 ${found}개의 바코드를 찾아 선명하게 바꿨어요`, { icon: 'sparkle', duration: 4200 });
}

/* ---------------- boot ---------------- */

init().then(() => {
  if (getState().status !== 'ready') return;
  lockIfEnabled();
  pullSharedImages();
  setTimeout(() => backfillBarcodes().catch(() => {}), 2500);
});
