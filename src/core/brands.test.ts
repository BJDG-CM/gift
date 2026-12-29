import assert from 'node:assert/strict';
import { test } from 'vitest';
import { BRANDS, brandStyle, contrast, findBrand } from './brands';

test('text on every brand colour is readable', () => {
  for (const name of [...BRANDS.map(brand => brand.name), '동네 책방', '초록서점', '우리집', '카페', 'x', 'abc', '빵집', '문구점']) {
    const { color, ink } = brandStyle(name);
    assert.ok(contrast(color, ink) >= 4, `${name}: ${color} / ${ink}`);
  }
});

test('finds brands however they are written', () => {
  assert.equal(findBrand('starbucks')?.name, '스타벅스');
  assert.equal(findBrand('이마트 24')?.name, '이마트24');
  assert.equal(findBrand('이마트')?.name, '이마트');
  assert.equal(findBrand('모르는 가게'), null);
});
