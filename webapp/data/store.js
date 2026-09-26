import { useEffect, useReducer, useRef } from 'preact/hooks';
import * as db from './db.js';
import { dataUrlToBlob, deleteImages, getImageDataUrl, makeThumb, saveImage } from './images.js';
import { daysLeft } from '../lib/dates.mjs';
import { defaultSettings, migrateV1Item, migrateV1Settings, newId, normalizeItem, normalizeSettings } from '../lib/model.mjs';
import { mergeItems } from '../lib/backup.mjs';

const LEGACY_ITEMS_KEY = 'gk_items_v1';
const LEGACY_SETTINGS_KEY = 'gk_settings_v1';
const DAY_MS = 86400000;

let state = {
  status: 'booting',
  error: null,
  migration: null,
  items: [],
  settings: defaultSettings()
};

const listeners = new Set();
const itemWatchers = new Set();
let itemsTimer = null;

export function getState() {
  return state;
}

function setState(patch) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener(state);
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Runs after item changes settle (notifications, widget). */
export function watchItems(watcher) {
  itemWatchers.add(watcher);
  return () => itemWatchers.delete(watcher);
}

function itemsChanged() {
  clearTimeout(itemsTimer);
  itemsTimer = setTimeout(() => {
    for (const watcher of itemWatchers) {
      try { watcher(state); } catch (error) { console.error(error); }
    }
  }, 250);
}

export function useStore(selector) {
  const [, force] = useReducer(count => count + 1, 0);
  const selected = selector(state);
  const ref = useRef(selected);
  ref.current = selected;
  useEffect(() => {
    const unsubscribe = subscribe(next => {
      if (!Object.is(selector(next), ref.current)) force();
    });
    // State may have changed between render and subscription.
    if (!Object.is(selector(state), ref.current)) force();
    return unsubscribe;
  }, []);
  return selected;
}

/* ---------------- boot & migration ---------------- */

function readLegacy() {
  try {
    const raw = localStorage.getItem(LEGACY_ITEMS_KEY);
    if (!raw) return null;
    const items = JSON.parse(raw);
    if (!Array.isArray(items)) return null;
    let settings = null;
    try { settings = JSON.parse(localStorage.getItem(LEGACY_SETTINGS_KEY) || 'null'); } catch { settings = null; }
    return { items, settings };
  } catch {
    return null;
  }
}

async function migrateLegacy(legacy) {
  const migrated = [];
  setState({ migration: { total: legacy.items.length, done: 0 } });
  for (const old of legacy.items) {
    const { item, photo } = migrateV1Item(old);
    if (photo) {
      try {
        const blob = await dataUrlToBlob(photo);
        item.imageId = await saveImage(blob, `img-${item.id}`);
        item.thumb = await makeThumb(photo);
      } catch (error) {
        console.error('Image migration failed', item.id, error);
      }
    }
    migrated.push(item);
    setState({ migration: { total: legacy.items.length, done: migrated.length } });
  }
  await db.putMany('items', migrated);
  const settings = migrateV1Settings(legacy.settings, migrated);
  await db.setMeta('settings', settings);
  // The legacy keys stay in place as a safety copy; they are only removed
  // when the user explicitly resets all data.
  await db.setMeta('migratedV1', Date.now());
  return { items: migrated, settings };
}

function sweep(items, settings, now = new Date()) {
  const changed = [];
  const purge = [];
  const trashLimit = (settings.trashDays || 30) * DAY_MS;
  for (const item of items) {
    if (item.deletedAt && now.getTime() - item.deletedAt > trashLimit) {
      purge.push(item);
      continue;
    }
    if (item.status === 'active' && item.expiry && daysLeft(item.expiry, now) < 0) {
      item.status = 'expired';
      item.updatedAt = now.getTime();
      changed.push(item);
    }
  }
  return { changed, purge };
}

export async function init() {
  try {
    await db.openDb();
    let items;
    let settings;
    const migratedAt = await db.getMeta('migratedV1');
    const legacy = migratedAt ? null : readLegacy();
    if (legacy) {
      ({ items, settings } = await migrateLegacy(legacy));
    } else {
      if (!migratedAt) await db.setMeta('migratedV1', Date.now());
      items = (await db.getAll('items')).map(normalizeItem);
      settings = normalizeSettings(await db.getMeta('settings'));
    }
    const { changed, purge } = sweep(items, settings);
    if (changed.length) await db.putMany('items', changed);
    if (purge.length) {
      await db.removeMany('items', purge.map(item => item.id));
      await deleteImages(purge.map(item => item.imageId));
      items = items.filter(item => !purge.includes(item));
    }
    setState({ status: 'ready', items, settings, migration: legacy ? { total: legacy.items.length, done: legacy.items.length, finished: true } : null });
    itemsChanged();
  } catch (error) {
    console.error('Store init failed', error);
    setState({ status: 'error', error: error?.message || String(error) });
  }
}

/** Re-checks expiry when the app returns to the foreground on a new day. */
export async function refreshExpiry() {
  if (state.status !== 'ready') return;
  const items = state.items.map(item => ({ ...item }));
  const { changed } = sweep(items, state.settings);
  if (!changed.length) {
    setState({ items: state.items.slice() });
    return;
  }
  await db.putMany('items', changed);
  setState({ items });
  itemsChanged();
}

/* ---------------- item actions ---------------- */

async function commit(nextItems, changed, removed = []) {
  if (changed.length) await db.putMany('items', changed);
  if (removed.length) await db.removeMany('items', removed);
  setState({ items: nextItems });
  itemsChanged();
}

function replaceItems(updates) {
  const map = new Map(updates.map(item => [item.id, item]));
  return state.items.map(item => map.get(item.id) || item);
}

export function getItem(id) {
  return state.items.find(item => item.id === id) || null;
}

/**
 * drafts: [{ fields..., image?: { blob, thumb } }]
 */
export async function addItems(drafts) {
  const now = Date.now();
  const created = [];
  for (const [index, draft] of drafts.entries()) {
    const { image, ...fields } = draft;
    const item = normalizeItem({ ...fields, id: newId(), status: 'active', createdAt: now + index, updatedAt: now + index });
    if (image?.blob) {
      item.imageId = await saveImage(image.blob);
      item.thumb = image.thumb || null;
    }
    if (item.expiry && daysLeft(item.expiry) < 0) item.status = 'expired';
    created.push(item);
  }
  await commit([...state.items, ...created], created);
  return created;
}

export async function updateItem(id, patch, { image, removeImage } = {}) {
  const current = getItem(id);
  if (!current) throw new Error('항목을 찾을 수 없어요.');
  const next = normalizeItem({ ...current, ...patch, id, updatedAt: Date.now() });
  const staleImage = (image || removeImage) ? current.imageId : null;
  if (image?.blob) {
    next.imageId = await saveImage(image.blob);
    next.thumb = image.thumb || null;
  } else if (removeImage) {
    next.imageId = null;
    next.thumb = null;
  }
  if (next.status === 'active' && next.expiry && daysLeft(next.expiry) < 0) next.status = 'expired';
  if (next.status === 'expired' && next.expiry && daysLeft(next.expiry) >= 0) next.status = 'active';
  await commit(replaceItems([next]), [next]);
  if (staleImage && staleImage !== next.imageId) await deleteImages([staleImage]);
  return next;
}

export async function setStatus(ids, status) {
  const now = Date.now();
  const updates = ids.map(getItem).filter(Boolean).map(item => {
    const next = { ...item, status, updatedAt: now, usedAt: status === 'used' ? now : null };
    if (status === 'active' && item.expiry && daysLeft(item.expiry) < 0) next.status = 'expired';
    return next;
  });
  const previous = ids.map(getItem).filter(Boolean);
  await commit(replaceItems(updates), updates);
  return () => restoreSnapshots(previous);
}

async function restoreSnapshots(snapshots) {
  await commit(replaceItems(snapshots), snapshots);
}

export async function toggleFavorite(id) {
  const item = getItem(id);
  if (!item) return;
  const next = { ...item, favorite: !item.favorite, updatedAt: Date.now() };
  await commit(replaceItems([next]), [next]);
}

export async function recordUsage(id, amount, note = '') {
  const item = getItem(id);
  if (!item) return null;
  const value = Math.round(Number(amount));
  if (!Number.isFinite(value) || value <= 0) throw new Error('사용 금액을 확인해 주세요.');
  const now = Date.now();
  const balance = Math.max(0, (item.balance ?? item.price ?? 0) - value);
  const next = {
    ...item,
    usage: [{ id: newId('u'), at: now, amount: value, note: String(note || '').slice(0, 100) }, ...(item.usage || [])],
    balance,
    updatedAt: now
  };
  if (balance === 0) {
    next.status = 'used';
    next.usedAt = now;
  }
  await commit(replaceItems([next]), [next]);
  return () => restoreSnapshots([item]);
}

export async function removeUsage(id, usageId) {
  const item = getItem(id);
  if (!item) return;
  const entry = item.usage.find(record => record.id === usageId);
  if (!entry) return;
  const next = {
    ...item,
    usage: item.usage.filter(record => record.id !== usageId),
    balance: (item.balance ?? 0) + entry.amount,
    updatedAt: Date.now()
  };
  if (next.status === 'used' && next.balance > 0) {
    next.status = daysLeft(next.expiry) < 0 ? 'expired' : 'active';
    next.usedAt = null;
  }
  await commit(replaceItems([next]), [next]);
}

export async function softDelete(ids) {
  const now = Date.now();
  const previous = ids.map(getItem).filter(Boolean);
  const updates = previous.map(item => ({ ...item, deletedAt: now, updatedAt: now }));
  await commit(replaceItems(updates), updates);
  return () => restoreSnapshots(previous);
}

export async function restoreDeleted(ids) {
  const updates = ids.map(getItem).filter(Boolean).map(item => ({ ...item, deletedAt: null, updatedAt: Date.now() }));
  await commit(replaceItems(updates), updates);
}

export async function purge(ids) {
  const targets = ids.map(getItem).filter(Boolean);
  await commit(state.items.filter(item => !ids.includes(item.id)), [], ids);
  await deleteImages(targets.map(item => item.imageId));
}

export async function emptyTrash() {
  await purge(state.items.filter(item => item.deletedAt).map(item => item.id));
}

/* ---------------- settings ---------------- */

export async function updateSettings(patch) {
  const next = normalizeSettings(typeof patch === 'function' ? patch(state.settings) : { ...state.settings, ...patch });
  await db.setMeta('settings', next);
  setState({ settings: next });
  return next;
}

export async function renameCategory(from, to) {
  const name = String(to || '').trim().slice(0, 20);
  if (!name || name === from) return;
  const categories = state.settings.categories.map(category => (category === from ? name : category));
  await updateSettings({ categories: [...new Set(categories)] });
  const updates = state.items.filter(item => item.category === from).map(item => ({ ...item, category: name, updatedAt: Date.now() }));
  if (updates.length) await commit(replaceItems(updates), updates);
}

export async function removeCategory(name) {
  if (name === '기타') return;
  await updateSettings({ categories: state.settings.categories.filter(category => category !== name) });
  const updates = state.items.filter(item => item.category === name).map(item => ({ ...item, category: '기타', updatedAt: Date.now() }));
  if (updates.length) await commit(replaceItems(updates), updates);
}

/* ---------------- backup ---------------- */

export async function collectImages(items = state.items) {
  const images = {};
  for (const item of items) {
    if (!item.imageId || images[item.imageId]) continue;
    const dataUrl = await getImageDataUrl(item.imageId);
    if (dataUrl) images[item.imageId] = dataUrl;
  }
  return images;
}

export async function importBackup(parsed, mode = 'merge', onProgress = () => {}) {
  const imageIds = Object.keys(parsed.images);
  let index = 0;
  const known = new Set(await db.getAllKeys('images'));
  for (const id of imageIds) {
    if (mode === 'replace' || !known.has(id)) {
      const blob = await dataUrlToBlob(parsed.images[id]);
      await saveImage(blob, id);
    }
    index += 1;
    onProgress(index / Math.max(1, imageIds.length));
  }
  for (const item of parsed.items) {
    if (item.imageId && !item.thumb && parsed.images[item.imageId]) {
      try { item.thumb = await makeThumb(parsed.images[item.imageId]); } catch { item.thumb = null; }
    }
  }

  let result;
  if (mode === 'replace') {
    const previousImages = state.items.map(item => item.imageId).filter(id => id && !parsed.images[id]);
    await db.removeMany('items', state.items.map(item => item.id));
    await deleteImages(previousImages);
    await db.putMany('items', parsed.items);
    result = { items: parsed.items, added: parsed.items.length, updated: 0 };
  } else {
    result = mergeItems(state.items, parsed.items);
    const changedIds = new Set(parsed.items.map(item => item.id));
    await db.putMany('items', result.items.filter(item => changedIds.has(item.id)));
  }
  if (parsed.settings) {
    const merged = normalizeSettings({ ...parsed.settings, lock: state.settings.lock, onboarded: true });
    await db.setMeta('settings', merged);
    setState({ settings: merged });
  }
  const { changed } = sweep(result.items, state.settings);
  if (changed.length) await db.putMany('items', changed);
  setState({ items: result.items });
  itemsChanged();
  return result;
}

export async function resetAll() {
  await db.clearAll();
  try {
    localStorage.removeItem(LEGACY_ITEMS_KEY);
    localStorage.removeItem(LEGACY_SETTINGS_KEY);
  } catch { /* storage unavailable */ }
  await db.setMeta('migratedV1', Date.now());
  const settings = { ...defaultSettings(), onboarded: true };
  await db.setMeta('settings', settings);
  setState({ items: [], settings });
  itemsChanged();
}
