import assert from 'node:assert/strict';
import { test } from 'vitest';
import { crispWidth, encodeBarcode, formatBarcodeValue } from './barcode';

test('encodes the common linear formats with a quiet zone', () => {
  for (const [format, value] of [['CODE128', '980012345678'], ['EAN13', '8801234567893'], ['ITF', '123456'], ['CODE39', 'GIFT-1']] as const) {
    const symbol = encodeBarcode({ format, value });
    assert.equal(symbol?.kind, 'linear', format);
    assert.ok(symbol!.path.startsWith('M10 0h'), format);
  }
});

test('falls back to Code 128 when an EAN check digit is wrong', () => {
  const wrong = encodeBarcode({ format: 'EAN13', value: '8801234567890' });
  assert.deepEqual(wrong, encodeBarcode({ format: 'CODE128', value: '8801234567890' }));
});

test('refuses formats it cannot redraw', () => {
  assert.equal(encodeBarcode({ format: 'PDF417', value: '123' }), null);
  assert.equal(encodeBarcode({ format: 'CODE128', value: '' }), null);
  assert.equal(encodeBarcode(null), null);
});

test('QR codes distinguish Korean characters that share a low byte', () => {
  // 가 (U+AC00) and 관 (U+AD00) collapse to the same byte without UTF-8.
  const a = encodeBarcode({ format: 'QR', value: '가' });
  const b = encodeBarcode({ format: 'QR', value: '관' });
  assert.equal(a?.kind, 'matrix');
  assert.notEqual(a!.path, b!.path);
});

test('module widths land on whole device pixels', () => {
  const width = crispWidth(121, 345, 2.625);
  assert.ok(width <= 345);
  assert.ok(Math.abs((width * 2.625) / 121 - Math.round((width * 2.625) / 121)) < 1e-9);
});

test('groups long numbers for reading aloud', () => {
  assert.equal(formatBarcodeValue('980012345678'), '9800 1234 5678');
  assert.equal(formatBarcodeValue('AB-12'), 'AB-12');
});
