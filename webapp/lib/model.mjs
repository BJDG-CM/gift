import { DEFAULT_CATEGORIES, categoryForBrand } from './brands.mjs';
import { DEFAULT_NOTIFY } from './notification-schedule.mjs';
import { isValidYmd } from './dates.mjs';

export const SETTINGS_SCHEMA = 2;
export const ITEM_STATUSES = ['active', 'used', 'expired'];
export const ACCENT_KEYS = ['coral', 'indigo', 'emerald', 'rose', 'graphite'];

export function defaultSettings() {
  return {
    schema: SETTINGS_SCHEMA,
    theme: 'system',
    accent: 'coral',
    viewMode: 'list',
    sort: 'expiry',
    notify: structuredClone(DEFAULT_NOTIFY),
    lock: { enabled: false, pinHash: '', salt: '', biometric: false, timeout: 0 },
    categories: DEFAULT_CATEGORIES.slice(),
    onboarded: false,
    whatsNewSeen: '',
    trashDays: 30
  };
}

export function newId(prefix = 'g') {
  const random = globalThis.crypto?.randomUUID?.();
  if (random) return random;
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function toNumberOrNull(value) {
  if (value === '' || value == null) return null;
  const number = Number(String(value).replace(/[^\d.-]/g, ''));
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : null;
}

function cleanText(value, max = 200) {
  return String(value ?? '').trim().slice(0, max);
}

function normalizeBarcode(barcode) {
  if (!barcode) return null;
  if (typeof barcode === 'string') {
    const value = barcode.trim();
    return value ? { value, format: 'CODE128' } : null;
  }
  const value = cleanText(barcode.value, 256);
  if (!value) return null;
  return { value, format: cleanText(barcode.format, 24) || 'CODE128' };
}

function normalizeUsage(usage) {
  if (!Array.isArray(usage)) return [];
  return usage
    .map(entry => ({
      id: cleanText(entry?.id, 64) || newId('u'),
      at: Number(entry?.at) || Date.now(),
      amount: toNumberOrNull(entry?.amount) ?? 0,
      note: cleanText(entry?.note, 100)
    }))
    .filter(entry => entry.amount > 0)
    .sort((a, b) => b.at - a.at);
}

/** Coerces any stored or imported record into the current item shape. */
export function normalizeItem(raw) {
  const now = Date.now();
  const kind = raw?.kind === 'amount' ? 'amount' : 'item';
  const price = toNumberOrNull(raw?.price);
  const usage = normalizeUsage(raw?.usage);
  const spent = usage.reduce((sum, entry) => sum + entry.amount, 0);
  let balance = kind === 'amount' ? toNumberOrNull(raw?.balance) : null;
  if (kind === 'amount' && balance == null && price != null) balance = Math.max(0, price - spent);
  const status = ITEM_STATUSES.includes(raw?.status) ? raw.status : 'active';

  return {
    id: cleanText(raw?.id, 64) || newId(),
    name: cleanText(raw?.name, 80),
    brand: cleanText(raw?.brand, 40),
    category: cleanText(raw?.category, 20) || '기타',
    expiry: isValidYmd(raw?.expiry) ? raw.expiry : '',
    status,
    kind,
    price,
    balance,
    usage,
    barcode: normalizeBarcode(raw?.barcode),
    from: cleanText(raw?.from, 40),
    memo: cleanText(raw?.memo, 500),
    imageId: raw?.imageId ? cleanText(raw.imageId, 64) : null,
    thumb: typeof raw?.thumb === 'string' && raw.thumb.startsWith('data:image/') ? raw.thumb : null,
    favorite: Boolean(raw?.favorite),
    createdAt: Number(raw?.createdAt) || now,
    updatedAt: Number(raw?.updatedAt) || Number(raw?.createdAt) || now,
    usedAt: status === 'used' ? (Number(raw?.usedAt) || Number(raw?.updatedAt) || now) : null,
    deletedAt: Number(raw?.deletedAt) || null,
    source: cleanText(raw?.source, 16) || 'manual',
    notifBase: raw?.notifBase ?? undefined
  };
}

const V1_CATEGORY_MAP = { 치킨: '치킨·피자' };
const V1_ACCENTS = ['coral', 'coral', 'rose', 'coral'];

/**
 * Converts a record written by the 1.x app. The photo is returned separately
 * so the caller can move it out of localStorage into the image store.
 */
export function migrateV1Item(old) {
  const category = V1_CATEGORY_MAP[old?.category] || old?.category || categoryForBrand(old?.brand) || '기타';
  const item = normalizeItem({
    ...old,
    category,
    kind: 'item',
    source: 'v1',
    usedAt: old?.status === 'used' ? (old.updatedAt || old.createdAt) : null
  });
  delete item.notifBase;
  const photo = typeof old?.photo === 'string' && old.photo.startsWith('data:image/') ? old.photo : null;
  return { item, photo };
}

export function migrateV1Settings(old, items = []) {
  const settings = defaultSettings();
  if (!old || typeof old !== 'object') return settings;
  if (old.viewMode === 'grid' || old.viewMode === 'list') settings.viewMode = old.viewMode;
  if (Number.isInteger(old.theme)) settings.accent = V1_ACCENTS[old.theme] || 'coral';
  if (typeof old.notifyTime === 'string' && /^\d{2}:\d{2}$/.test(old.notifyTime)) settings.notify.time = old.notifyTime;
  // Anyone who already used the app has seen the product; skip onboarding.
  settings.onboarded = true;
  const extra = [...new Set(items.map(item => item.category))].filter(category => category && !settings.categories.includes(category));
  settings.categories = [...settings.categories.filter(category => category !== '기타'), ...extra, '기타'];
  return settings;
}

export function normalizeSettings(raw) {
  const base = defaultSettings();
  if (!raw || typeof raw !== 'object') return base;
  const merged = { ...base, ...raw };
  merged.schema = SETTINGS_SCHEMA;
  merged.notify = { ...base.notify, ...(raw.notify || {}), weekly: { ...base.notify.weekly, ...(raw.notify?.weekly || {}) } };
  merged.lock = { ...base.lock, ...(raw.lock || {}) };
  merged.categories = Array.isArray(raw.categories) && raw.categories.length
    ? [...new Set(raw.categories.map(value => cleanText(value, 20)).filter(Boolean))]
    : base.categories;
  if (!merged.categories.includes('기타')) merged.categories.push('기타');
  if (!['system', 'light', 'dark'].includes(merged.theme)) merged.theme = 'system';
  if (!ACCENT_KEYS.includes(merged.accent)) merged.accent = 'coral';
  if (!['list', 'grid'].includes(merged.viewMode)) merged.viewMode = 'list';
  return merged;
}

export function spentAmount(item) {
  return (item.usage || []).reduce((sum, entry) => sum + entry.amount, 0);
}

/** The value a gift represents while it's still usable. */
export function remainingValue(item) {
  if (item.kind === 'amount') return item.balance ?? item.price ?? 0;
  return item.price ?? 0;
}

export function isLive(item) {
  return !item.deletedAt;
}

export function findDuplicate(items, candidate) {
  const code = candidate.barcode?.value?.replace(/\s/g, '');
  if (!code || code.length < 8) return null;
  return items.find(item => item.id !== candidate.id && !item.deletedAt && item.barcode?.value?.replace(/\s/g, '') === code) || null;
}
