import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cleanBarcode, draftFromGift, draftToFields, emptyDraft, isComplete, validateDraft } from './draft';
import { normalizeItem } from '../../core/model';

test('editing a gift without changes keeps every field', () => {
  const gift = normalizeItem({ name: '금액권', brand: '스타벅스', category: '카페', kind: 'amount', price: 30000, balance: 0, expiry: '2030-01-31', barcode: { value: 'A B', format: 'QR' }, from: '지민', memo: '메모' });
  const fields = draftToFields(draftFromGift(gift));
  for (const [key, value] of Object.entries(fields)) assert.deepEqual(value, gift[key as keyof typeof gift], key);
});

test('a new amount card starts with a full balance', () => {
  assert.equal(draftToFields({ ...emptyDraft(), kind: 'amount', price: '10000' }).balance, 10000);
});

test('requires a name, a real date and an amount', () => {
  assert.deepEqual(Object.keys(validateDraft({ ...emptyDraft(), kind: 'amount', expiry: '2026-02-30' })), ['name', 'expiry', 'price']);
  assert.equal(isComplete({ ...emptyDraft(), name: '커피', expiry: '2026-02-28' }), true);
});

test('only strips spacing from printed numbers', () => {
  assert.equal(cleanBarcode('9800 1234-5678'), '980012345678');
  assert.equal(cleanBarcode(' https://a.b/c d '), 'https://a.b/c d');
});
