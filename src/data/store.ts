import { useEffect, useReducer, useRef } from 'preact/hooks';
import * as db from './db';
import { dataUrlToBlob, forgetImages, getImageDataUrl, makeThumb } from './images';
import { mergeItems, type ImageMap, type ParsedBackup } from '../core/backup';
import { daysLeft } from '../core/dates';
import {
  FALLBACK_CATEGORY, defaultSettings, migrateV1Item, migrateV1Settings, newId, normalizeItem, normalizeSettings,
  type Gift, type GiftStatus, type Settings
} from '../core/model';

const LEGACY_ITEMS_KEY = 'gk_items_v1';
const LEGACY_SETTINGS_KEY = 'gk_settings_v1';
const DAY_MS = 86_400_000;

export interface Migration {
  total: number;
  done: number;
}

export interface State {
  status: 'booting' | 'ready' | 'error';
  error: string | null;
  migration: Migration | null;
  items: Gift[];
  settings: Settings;
}

export interface ImageInput {
  blob: Blob;
  thumb: string;
}

export type Undo = () => Promise<void>;

let state: State = { status: 'booting', error: null, migration: null, items: [], settings: defaultSettings() };
const listeners = new Set<(state: State) => void>();

export function getState(): State {
  return state;
}

function setState(patch: Partial<State>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener(state);
}

export function subscribe(listener: (state: State) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useStore<T>(selector: (state: State) => T): T {
  const [, force] = useReducer((count: number) => count + 1, 0);
  const selected = selector(state);
  const latest = useRef({ selector, selected });
  latest.current = { selector, selected };
  useEffect(() => {
    const check = (next: State) => {
      if (!Object.is(latest.current.selector(next), latest.current.selected)) force(0);
    };
    check(state);
    return subscribe(check);
  }, []);
  return selected;
}

/* ---------------- write queue ---------------- */

let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs writers one after another. Each reads the state the previous one left
 * behind, so quick taps or background work can't overwrite each other.
 */
function serial<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}

function withUpdates(updates: Gift[]): Gift[] {
  const byId = new Map(updates.map(item => [item.id, item]));
  return state.items.map(item => byId.get(item.id) ?? item);
}

function find(id: string): Gift | null {
  return state.items.find(item => item.id === id) ?? null;
}

export { find as getItem };

/** Applies `change` to each listed gift; returns the previous versions. */
function patchItems(ids: string[], change: (item: Gift) => Gift): Promise<Gift[]> {
  return serial(async () => {
    const previous = ids.map(find).filter(item => item !== null);
    const updates = previous.map(change);
    if (updates.length) {
      await db.write({ putItems: updates });
      setState({ items: withUpdates(updates) });
    }
    return previous;
  });
}

function undoTo(snapshots: Gift[]): Undo {
  const byId = new Map(snapshots.map(item => [item.id, item]));
  return async () => { await patchItems([...byId.keys()], item => byId.get(item.id)!); };
}

/* ---------------- boot ---------------- */

function readLegacy(): { items: unknown[]; settings: unknown } | null {
  try {
    const items = JSON.parse(localStorage.getItem(LEGACY_ITEMS_KEY) ?? 'null');
    if (!Array.isArray(items)) return null;
    let settings: unknown = null;
    try { settings = JSON.parse(localStorage.getItem(LEGACY_SETTINGS_KEY) ?? 'null'); } catch { /* use defaults */ }
    return { items, settings };
  } catch {
    return null;
  }
}

async function migrateLegacy(legacy: { items: unknown[]; settings: unknown }): Promise<{ items: Gift[]; settings: Settings }> {
  const items: Gift[] = [];
  const total = legacy.items.length;
  setState({ migration: { total, done: 0 } });
  for (const old of legacy.items) {
    const { item, photo } = migrateV1Item(old);
    const images: db.ImageRecord[] = [];
    if (photo) {
      try {
        const blob = await dataUrlToBlob(photo);
        item.thumb = await makeThumb(photo);
        item.imageId = `img-${item.id}`;
        images.push({ id: item.imageId, blob, createdAt: Date.now() });
      } catch (error) {
        console.error('Image migration failed', error);
      }
    }
    await db.write({ putItems: [item], putImages: images });
    items.push(item);
    setState({ migration: { total, done: items.length } });
  }
  const settings = migrateV1Settings(legacy.settings, items);
  // The 1.x keys stay in localStorage as a safety copy until a full reset.
  await db.write({ meta: { settings, migratedV1: Date.now() } });
  return { items, settings };
}

/** Marks passed gifts as expired and finds trash that is due for removal. */
function sweep(items: Gift[], trashDays: number, now = new Date()): { items: Gift[]; expired: Gift[]; purged: Gift[] } {
  const expired: Gift[] = [];
  const purged: Gift[] = [];
  const kept: Gift[] = [];
  for (const item of items) {
    if (item.deletedAt && now.getTime() - item.deletedAt > trashDays * DAY_MS) {
      purged.push(item);
    } else if (item.status === 'active' && daysLeft(item.expiry, now) < 0) {
      const next: Gift = { ...item, status: 'expired', updatedAt: now.getTime() };
      expired.push(next);
      kept.push(next);
    } else {
      kept.push(item);
    }
  }
  return { items: kept, expired, purged };
}

function imageIds(items: Gift[]): string[] {
  return items.map(item => item.imageId).filter(id => id !== null);
}

async function applySweep(items: Gift[], settings: Settings): Promise<Gift[]> {
  const result = sweep(items, settings.trashDays);
  if (result.expired.length || result.purged.length) {
    const images = imageIds(result.purged);
    await db.write({ putItems: result.expired, deleteItems: result.purged.map(item => item.id), deleteImages: images });
    forgetImages(images);
  }
  return result.items;
}

/** `beforeReady` sees the settings before any gift is on screen. */
export async function init(beforeReady: (settings: Settings) => void = () => {}): Promise<void> {
  try {
    setState({ status: 'booting', error: null });
    const migrated = await db.getMeta<number | null>('migratedV1', null);
    const legacy = migrated ? null : readLegacy();
    let items: Gift[];
    let settings: Settings;
    if (legacy) {
      ({ items, settings } = await migrateLegacy(legacy));
    } else {
      if (!migrated) await db.write({ meta: { migratedV1: Date.now() } });
      items = (await db.getAll('items')).map(normalizeItem);
      settings = normalizeSettings(await db.getMeta<unknown>('settings', null));
    }
    items = await applySweep(items, settings);
    beforeReady(settings);
    setState({ status: 'ready', items, settings });
  } catch (error) {
    console.error('Store init failed', error);
    setState({ status: 'error', error: error instanceof Error ? error.message : String(error) });
  }
}

/** Re-checks expiry when the calendar day changes while the app is alive. */
export function refreshExpiry(): Promise<void> {
  return serial(async () => {
    if (state.status !== 'ready') return;
    // A new array makes every "days left" label render again.
    setState({ items: [...await applySweep(state.items, state.settings)] });
  });
}

/* ---------------- gifts ---------------- */

/** Keeps status in step with the expiry date after an edit. */
function settleStatus(item: Gift): Gift {
  const passed = daysLeft(item.expiry) < 0;
  if (item.status === 'active' && passed) return { ...item, status: 'expired' };
  if (item.status === 'expired' && !passed) return { ...item, status: 'active' };
  return item;
}

export function addItems(drafts: { fields: Partial<Gift>; image: ImageInput | null }[]): Promise<Gift[]> {
  return serial(async () => {
    const now = Date.now();
    const images: db.ImageRecord[] = [];
    const created = drafts.map(({ fields, image }, index) => {
      const imageId = image ? newId() : null;
      if (image && imageId) images.push({ id: imageId, blob: image.blob, createdAt: now });
      return settleStatus(normalizeItem({
        ...fields, id: newId(), status: 'active', imageId, thumb: image?.thumb ?? null, createdAt: now + index, updatedAt: now + index
      }));
    });
    await db.write({ putItems: created, putImages: images });
    setState({ items: [...state.items, ...created] });
    return created;
  });
}

/** `image`: new photo, `null` to remove it, `undefined` to leave it alone. */
export function updateItem(id: string, patch: Partial<Gift>, image?: ImageInput | null): Promise<Gift> {
  return serial(async () => {
    const current = find(id);
    if (!current) throw new Error('기프티콘을 찾을 수 없어요.');
    let next = normalizeItem({ ...current, ...patch, id, updatedAt: Date.now() });
    const images: db.ImageRecord[] = [];
    if (image) {
      next.imageId = newId();
      next.thumb = image.thumb;
      images.push({ id: next.imageId, blob: image.blob, createdAt: Date.now() });
    } else if (image === null) {
      next.imageId = null;
      next.thumb = null;
    }
    next = settleStatus(next);
    const stale = current.imageId && current.imageId !== next.imageId ? [current.imageId] : [];
    await db.write({ putItems: [next], putImages: images, deleteImages: stale });
    setState({ items: withUpdates([next]) });
    forgetImages(stale);
    return next;
  });
}

export async function setStatus(ids: string[], status: GiftStatus): Promise<Undo> {
  const now = Date.now();
  const previous = await patchItems(ids, item => settleStatus({ ...item, status, updatedAt: now, usedAt: status === 'used' ? now : null }));
  return undoTo(previous);
}

export async function toggleFavorite(id: string): Promise<void> {
  await patchItems([id], item => ({ ...item, favorite: !item.favorite, updatedAt: Date.now() }));
}

export async function recordUsage(id: string, amount: number, note = ''): Promise<Undo> {
  const value = Math.round(amount);
  if (!(value > 0)) throw new Error('사용한 금액을 확인해 주세요.');
  const now = Date.now();
  const previous = await patchItems([id], item => {
    const before = item.balance ?? item.price ?? 0;
    const spent = Math.min(value, before);
    const balance = before - spent;
    return {
      ...item,
      usage: [{ id: newId(), at: now, amount: spent, note: note.trim().slice(0, 100) }, ...item.usage],
      balance,
      updatedAt: now,
      ...(balance === 0 ? { status: 'used' as const, usedAt: now } : {})
    };
  });
  return undoTo(previous);
}

export async function removeUsage(id: string, usageId: string): Promise<void> {
  await patchItems([id], item => {
    const entry = item.usage.find(record => record.id === usageId);
    if (!entry) return item;
    const next: Gift = {
      ...item,
      usage: item.usage.filter(record => record !== entry),
      balance: (item.balance ?? 0) + entry.amount,
      updatedAt: Date.now()
    };
    return next.status === 'used' ? settleStatus({ ...next, status: 'active', usedAt: null }) : next;
  });
}

export async function softDelete(ids: string[]): Promise<Undo> {
  const now = Date.now();
  return undoTo(await patchItems(ids, item => ({ ...item, deletedAt: now, updatedAt: now })));
}

export async function restoreDeleted(ids: string[]): Promise<void> {
  await patchItems(ids, item => settleStatus({ ...item, deletedAt: null, updatedAt: Date.now() }));
}

export function purge(ids: string[]): Promise<void> {
  return serial(async () => {
    const images = imageIds(state.items.filter(item => ids.includes(item.id)));
    await db.write({ deleteItems: ids, deleteImages: images });
    setState({ items: state.items.filter(item => !ids.includes(item.id)) });
    forgetImages(images);
  });
}

/* ---------------- settings ---------------- */

export function updateSettings(patch: Partial<Settings> | ((settings: Settings) => Settings)): Promise<void> {
  return serial(async () => {
    const settings = normalizeSettings(typeof patch === 'function' ? patch(state.settings) : { ...state.settings, ...patch });
    await db.write({ meta: { settings } });
    setState({ settings });
  });
}

/** Changes the category list and re-files the gifts in one step. */
function replaceCategory(from: string, to: string, categories: (current: string[]) => string[]): Promise<void> {
  return serial(async () => {
    const settings = normalizeSettings({ ...state.settings, categories: categories(state.settings.categories) });
    const updates = state.items.filter(item => item.category === from).map(item => ({ ...item, category: to, updatedAt: Date.now() }));
    await db.write({ putItems: updates, meta: { settings } });
    setState({ settings, items: withUpdates(updates) });
  });
}

export function renameCategory(from: string, to: string): Promise<void> {
  return replaceCategory(from, to, list => list.map(category => (category === from ? to : category)));
}

export function removeCategory(name: string): Promise<void> {
  return replaceCategory(name, FALLBACK_CATEGORY, list => list.filter(category => category !== name));
}

/* ---------------- backup ---------------- */

export async function collectImages(): Promise<ImageMap> {
  const images: ImageMap = {};
  for (const id of new Set(imageIds(state.items))) {
    const dataUrl = await getImageDataUrl(id);
    if (dataUrl) images[id] = dataUrl;
  }
  return images;
}

export type ImportMode = 'merge' | 'replace';

/**
 * Everything is decoded first and then written in a single transaction, so an
 * interrupted restore leaves the current data untouched.
 */
export function importBackup(backup: ParsedBackup, mode: ImportMode, onProgress: (ratio: number) => void = () => {}): Promise<{ total: number; added: number; updated: number }> {
  return serial(async () => {
    const replacing = mode === 'replace';
    const result = replacing
      ? { items: backup.items, added: backup.items.length, updated: 0 }
      : mergeItems(state.items, backup.items);
    const before = new Set(state.items);
    const changed = result.items.filter(item => replacing || !before.has(item));

    const images: db.ImageRecord[] = [];
    for (const [index, item] of changed.entries()) {
      const dataUrl = item.imageId ? backup.images[item.imageId] : undefined;
      if (item.imageId && dataUrl) {
        images.push({ id: item.imageId, blob: await dataUrlToBlob(dataUrl), createdAt: Date.now() });
        if (!item.thumb) item.thumb = await makeThumb(dataUrl).catch(() => null);
      }
      onProgress((index + 1) / changed.length);
    }

    // Merging adds gifts; only a full replace brings the old preferences too.
    // Neither touches this device's lock.
    const settings = replacing
      ? normalizeSettings({ ...(backup.settings ?? state.settings), lock: state.settings.lock, onboarded: true })
      : normalizeSettings({
          ...state.settings,
          onboarded: true,
          categories: [...new Set([...state.settings.categories.filter(category => category !== FALLBACK_CATEGORY), ...(backup.settings?.categories ?? []).filter(category => category !== FALLBACK_CATEGORY), FALLBACK_CATEGORY])]
        });
    const previousImages = imageIds(state.items);
    await db.write({ clear: replacing ? ['items', 'images'] : [], putItems: changed, putImages: images, meta: { settings } });
    forgetImages(replacing ? previousImages : images.map(image => image.id));
    setState({ settings, items: await applySweep(result.items, settings) });
    return { total: result.items.length, added: result.added, updated: result.updated };
  });
}

export function resetAll(): Promise<void> {
  return serial(async () => {
    const settings: Settings = { ...defaultSettings(), onboarded: true };
    const images = imageIds(state.items);
    await db.write({ clear: ['items', 'images', 'meta'], meta: { migratedV1: Date.now(), settings } });
    localStorage.removeItem(LEGACY_ITEMS_KEY);
    localStorage.removeItem(LEGACY_SETTINGS_KEY);
    forgetImages(images);
    setState({ items: [], settings });
  });
}
