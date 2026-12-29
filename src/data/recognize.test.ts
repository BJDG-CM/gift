import assert from 'node:assert/strict';
import { test, vi } from 'vitest';

vi.mock('../platform/native', () => ({ isAndroid: false, analyzeImage: async () => null }));
const { applyRecognition } = await import('./recognize');
const { emptyDraft } = await import('../features/compose/draft');

const text = '스타벅스\n아이스 카페 아메리카노 T\n유효기간 2030.12.31';
const barcode = { value: '980012345678', format: 'CODE128' };

test('fills an empty draft', () => {
  const patch = applyRecognition(emptyDraft(), { text, barcode, preparing: false }, ['카페', '기타']);
  assert.equal(patch.name, '아이스 카페 아메리카노 T');
  assert.equal(patch.category, '카페');
  assert.equal(patch.barcodeValue, '980012345678');
  assert.deepEqual(patch.scan.filled, ['name', 'brand', 'expiry', 'barcode']);
});

test('never replaces what the user typed', () => {
  const draft = { ...emptyDraft(), name: '내 커피', expiry: '2031-01-01', category: '기타', categoryTouched: true };
  const patch = applyRecognition(draft, { text, barcode: null, preparing: false }, ['카페', '기타']);
  assert.equal('name' in patch, false);
  assert.equal('expiry' in patch, false);
  assert.equal('category' in patch, false);
  assert.equal(patch.brand, '스타벅스');
});

test('explains why nothing was found', () => {
  assert.match(applyRecognition(emptyDraft(), { text: '', barcode: null, preparing: true }, []).scan.message, /내려받는 중/);
  assert.equal(applyRecognition(emptyDraft(), { text: '', barcode: null, preparing: false }, []).scan.state, 'failed');
});
