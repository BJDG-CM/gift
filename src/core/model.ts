import { DEFAULT_CATEGORIES, categoryForBrand } from './brands';
import { DEFAULT_NOTIFY } from './reminders';
import { isValidYmd } from './dates';

/* ---------------- types ---------------- */

export type GiftStatus = 'active' | 'used' | 'expired';
/** `item` is exchanged once; `amount` carries a balance that is spent down. */
export type GiftKind = 'item' | 'amount';
export type Theme = 'system' | 'light' | 'dark';
export type SortKey = 'expiry' | 'recent' | 'name' | 'value';

export interface BarcodeData {
  value: string;
  format: string;
}

export interface UsageEntry {
  id: string;
  at: number;
  amount: number;
  note: string;
}

export interface Gift {
  id: string;
  name: string;
  brand: string;
  category: string;
  /** Local calendar day, `YYYY-MM-DD`. Usable through the end of that day. */
  expiry: string;
  status: GiftStatus;
  kind: GiftKind;
  price: number | null;
  balance: number | null;
  usage: UsageEntry[];
  barcode: BarcodeData | null;
  from: string;
  memo: string;
  imageId: string | null;
  thumb: string | null;
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
  usedAt: number | null;
  deletedAt: number | null;
  source: string;
}

export interface NotifySettings {
  enabled: boolean;
  time: string;
  leadDays: number[];
  digest: boolean;
  weekly: { enabled: boolean; weekday: number };
}

export interface LockSettings {
  enabled: boolean;
  pinHash: string;
  salt: string;
  biometric: boolean;
  /** Seconds in the background before the app locks. */
  timeout: number;
}

export interface Settings {
  schema: number;
  theme: Theme;
  accent: string;
  viewMode: 'list' | 'grid';
  sort: SortKey;
  notify: NotifySettings;
  lock: LockSettings;
  categories: string[];
  onboarded: boolean;
  whatsNewSeen: string;
  trashDays: number;
}

export const SETTINGS_SCHEMA = 3;
export const FALLBACK_CATEGORY = '기타';
export const ACCENT_KEYS = ['blue', 'coral', 'indigo', 'emerald', 'rose', 'graphite'];
const STATUSES: GiftStatus[] = ['active', 'used', 'expired'];
const SORT_KEYS: SortKey[] = ['expiry', 'recent', 'name', 'value'];

export function defaultSettings(): Settings {
  return {
    schema: SETTINGS_SCHEMA,
    theme: 'system',
    accent: 'blue',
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

export function newId(): string {
  return crypto.randomUUID();
}

/* ---------------- items ---------------- */

function toNumberOrNull(value: unknown): number | null {
  if (value === '' || value == null) return null;
  const number = Number(String(value).replace(/[^\d.-]/g, ''));
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : null;
}

function cleanText(value: unknown, max = 200): string {
  return String(value ?? '').trim().slice(0, max);
}

function normalizeBarcode(barcode: any): BarcodeData | null {
  if (!barcode) return null;
  if (typeof barcode === 'string') {
    const value = barcode.trim();
    return value ? { value, format: 'CODE128' } : null;
  }
  const value = cleanText(barcode.value, 256);
  if (!value) return null;
  return { value, format: cleanText(barcode.format, 24) || 'CODE128' };
}

function normalizeUsage(usage: unknown): UsageEntry[] {
  if (!Array.isArray(usage)) return [];
  return usage
    .map(entry => ({
      id: cleanText(entry?.id, 64) || newId(),
      at: Number(entry?.at) || Date.now(),
      amount: toNumberOrNull(entry?.amount) ?? 0,
      note: cleanText(entry?.note, 100)
    }))
    .filter(entry => entry.amount > 0)
    .sort((a, b) => b.at - a.at);
}

/** Coerces any stored or imported record into the current item shape. */
export function normalizeItem(raw: any): Gift {
  const now = Date.now();
  const kind: GiftKind = raw?.kind === 'amount' ? 'amount' : 'item';
  const price = toNumberOrNull(raw?.price);
  const usage = normalizeUsage(raw?.usage);
  const spent = usage.reduce((sum, entry) => sum + entry.amount, 0);
  let balance = kind === 'amount' ? toNumberOrNull(raw?.balance) : null;
  if (kind === 'amount' && balance == null && price != null) balance = Math.max(0, price - spent);
  const status: GiftStatus = STATUSES.includes(raw?.status) ? raw.status : 'active';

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
    source: cleanText(raw?.source, 16) || 'manual'
  };
}

/* ---------------- 1.x migration ---------------- */

const V1_CATEGORY_MAP: Record<string, string> = { 치킨: '치킨·피자' };
const V1_ACCENTS = ['blue', 'coral', 'rose', 'coral'];

/**
 * Converts a record written by the 1.x app. The photo is returned separately
 * so the caller can move it out of localStorage into the image store.
 */
export function migrateV1Item(old: any): { item: Gift; photo: string | null } {
  const category = V1_CATEGORY_MAP[old?.category] || old?.category || categoryForBrand(old?.brand) || '기타';
  const item = normalizeItem({
    ...old,
    category,
    kind: 'item',
    source: 'v1',
    usedAt: old?.status === 'used' ? (old.updatedAt || old.createdAt) : null
  });
  const photo = typeof old?.photo === 'string' && old.photo.startsWith('data:image/') ? old.photo : null;
  return { item, photo };
}

export function migrateV1Settings(old: any, items: Pick<Gift, 'category'>[] = []): Settings {
  const settings = defaultSettings();
  if (!old || typeof old !== 'object') return settings;
  if (old.viewMode === 'grid' || old.viewMode === 'list') settings.viewMode = old.viewMode;
  if (Number.isInteger(old.theme)) settings.accent = V1_ACCENTS[old.theme] || 'blue';
  if (typeof old.notifyTime === 'string' && /^\d{2}:\d{2}$/.test(old.notifyTime)) settings.notify.time = old.notifyTime;
  // Anyone who already used the app has seen the product; skip onboarding.
  settings.onboarded = true;
  const extra = [...new Set(items.map(item => item.category))].filter(category => category && !settings.categories.includes(category));
  settings.categories = [...settings.categories.filter(category => category !== FALLBACK_CATEGORY), ...extra, FALLBACK_CATEGORY];
  return settings;
}

/* ---------------- settings ---------------- */

export function normalizeSettings(raw: any): Settings {
  const base = defaultSettings();
  if (!raw || typeof raw !== 'object') return base;
  const merged: Settings = { ...base, ...raw };
  // Coral was the 2.x default. Move everyone to the new default once; anyone
  // who liked it can pick it again.
  if ((Number(raw.schema) || 0) < 3 && raw.accent === 'coral') merged.accent = 'blue';
  merged.schema = SETTINGS_SCHEMA;
  merged.notify = { ...base.notify, ...(raw.notify || {}), weekly: { ...base.notify.weekly, ...(raw.notify?.weekly || {}) } };
  merged.lock = { ...base.lock, ...(raw.lock || {}) };
  merged.categories = Array.isArray(raw.categories) && raw.categories.length
    ? [...new Set<string>(raw.categories.map((value: unknown) => cleanText(value, 20)).filter(Boolean))]
    : base.categories;
  if (!merged.categories.includes(FALLBACK_CATEGORY)) merged.categories.push(FALLBACK_CATEGORY);
  if (!['system', 'light', 'dark'].includes(merged.theme)) merged.theme = 'system';
  if (!ACCENT_KEYS.includes(merged.accent)) merged.accent = 'blue';
  if (!['list', 'grid'].includes(merged.viewMode)) merged.viewMode = 'list';
  if (!SORT_KEYS.includes(merged.sort)) merged.sort = 'expiry';
  return merged;
}

/* ---------------- derived values ---------------- */

/** The value a gift represents while it's still usable. */
export function remainingValue(item: Gift): number {
  if (item.kind === 'amount') return item.balance ?? item.price ?? 0;
  return item.price ?? 0;
}

export function isUsable(item: Gift): boolean {
  return item.status === 'active' && !item.deletedAt;
}

export function findDuplicate(items: Gift[], candidate: { id?: string; barcode?: { value: string } | null }): Gift | null {
  const code = candidate.barcode?.value.replace(/\s/g, '');
  if (!code || code.length < 8) return null;
  return items.find(item => item.id !== candidate.id && !item.deletedAt && item.barcode?.value.replace(/\s/g, '') === code) || null;
}
