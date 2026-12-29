import { isValidYmd } from '../../core/dates';
import { FALLBACK_CATEGORY, type Gift, type GiftKind } from '../../core/model';
import type { ImageInput } from '../../data/store';

export type DraftField = 'name' | 'brand' | 'expiry' | 'barcode' | 'price';

export interface ScanState {
  state: 'idle' | 'scanning' | 'done' | 'failed';
  message: string;
  /** Fields that came from the photo and deserve a second look. */
  filled: DraftField[];
}

/** What the form edits. Numbers stay text until the draft is saved. */
export interface Draft {
  key: string;
  name: string;
  brand: string;
  expiry: string;
  category: string;
  categoryTouched: boolean;
  kind: GiftKind;
  price: string;
  balance: string;
  barcodeValue: string;
  barcodeFormat: string;
  from: string;
  memo: string;
  /** A newly picked photo; `null` when unchanged or removed. */
  image: ImageInput | null;
  removeImage: boolean;
  scan: ScanState;
  duplicateOf: string | null;
}

export type DraftErrors = Partial<Record<'name' | 'expiry' | 'price', string>>;

export const IDLE: ScanState = { state: 'idle', message: '', filled: [] };
export const SCANNING: ScanState = { state: 'scanning', message: '사진에서 정보를 읽는 중…', filled: [] };

export function emptyDraft(): Draft {
  return {
    key: crypto.randomUUID(), name: '', brand: '', expiry: '', category: FALLBACK_CATEGORY, categoryTouched: false, kind: 'item',
    price: '', balance: '', barcodeValue: '', barcodeFormat: 'CODE128', from: '', memo: '',
    image: null, removeImage: false, scan: IDLE, duplicateOf: null
  };
}

export function draftFromGift(item: Gift): Draft {
  return {
    ...emptyDraft(),
    name: item.name,
    brand: item.brand,
    expiry: item.expiry,
    category: item.category,
    categoryTouched: true,
    kind: item.kind,
    price: item.price?.toString() ?? '',
    balance: item.balance?.toString() ?? '',
    barcodeValue: item.barcode?.value ?? '',
    barcodeFormat: item.barcode?.format ?? 'CODE128',
    from: item.from,
    memo: item.memo
  };
}

export function digits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 9);
}

/** Printed numbers are spaced out for reading; other codes keep their spaces. */
export function cleanBarcode(value: string): string {
  return /^[\d\s-]+$/.test(value) ? value.replace(/[\s-]/g, '') : value.trim();
}

export function validateDraft(draft: Draft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.name.trim()) errors.name = '이름을 입력해 주세요.';
  if (!isValidYmd(draft.expiry)) errors.expiry = '유효기간을 입력해 주세요.';
  if (draft.kind === 'amount' && !Number(draft.price)) errors.price = '금액을 입력해 주세요.';
  return errors;
}

export function isComplete(draft: Draft): boolean {
  return Object.keys(validateDraft(draft)).length === 0;
}

export function draftToFields(draft: Draft) {
  const price = Number(draft.price) || null;
  const barcode = cleanBarcode(draft.barcodeValue);
  return {
    name: draft.name.trim(),
    brand: draft.brand.trim(),
    expiry: draft.expiry,
    category: draft.category,
    kind: draft.kind,
    price,
    balance: draft.kind !== 'amount' ? null : draft.balance === '' ? price : Number(draft.balance),
    barcode: barcode ? { value: barcode, format: draft.barcodeFormat } : null,
    from: draft.from.trim(),
    memo: draft.memo.trim()
  } satisfies Partial<Gift>;
}
