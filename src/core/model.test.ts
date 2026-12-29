import assert from 'node:assert/strict';
import { test } from 'vitest';
import { defaultSettings, findDuplicate, migrateV1Item, migrateV1Settings, normalizeItem, normalizeSettings } from './model';
import { buildBackup, mergeItems, parseBackup, toCsv } from './backup';
import { computeStats } from './stats';

const v1Item = {
  id: 'abc',
  name: '허니콤보',
  brand: '교촌치킨',
  memo: '생일 선물',
  category: '치킨',
  expiry: '2026-12-01',
  photo: 'data:image/jpeg;base64,AAAA',
  status: 'used',
  createdAt: 1700000000000,
  updatedAt: 1700000500000,
  notifBase: 1040
};

test('migrates a 1.x item without losing fields', () => {
  const { item, photo } = migrateV1Item(v1Item);
  assert.equal(item.id, 'abc');
  assert.equal(item.name, '허니콤보');
  assert.equal(item.brand, '교촌치킨');
  assert.equal(item.memo, '생일 선물');
  assert.equal(item.category, '치킨·피자');
  assert.equal(item.expiry, '2026-12-01');
  assert.equal(item.status, 'used');
  assert.equal(item.usedAt, 1700000500000);
  assert.equal(item.createdAt, 1700000000000);
  assert.equal(item.kind, 'item');
  assert.equal(photo, 'data:image/jpeg;base64,AAAA');
  assert.equal('photo' in item, false);
});

test('migrates 1.x settings and keeps the reminder time', () => {
  const settings = migrateV1Settings({ viewMode: 'grid', theme: 2, notifyTime: '08:30', tiers: {} }, [{ category: '문구' }]);
  assert.equal(settings.viewMode, 'grid');
  assert.equal(settings.accent, 'rose');
  assert.equal(settings.notify.time, '08:30');
  assert.equal(settings.onboarded, true);
  assert.ok(settings.categories.includes('문구'));
  assert.equal(settings.categories.at(-1), '기타');
});

test('amount cards derive their balance from usage history', () => {
  const item = normalizeItem({ kind: 'amount', price: 10000, usage: [{ amount: 3000, at: 1 }], expiry: '2026-01-01' });
  assert.equal(item.balance, 7000);
});

test('backup round-trips items, images and settings', () => {
  const item = normalizeItem({ id: 'x', name: '라떼', expiry: '2026-10-10', imageId: 'img1' });
  const backup = buildBackup({ items: [item], settings: { ...defaultSettings(), theme: 'dark', lock: { ...defaultSettings().lock, pinHash: 'secret' } }, images: { img1: 'data:image/jpeg;base64,BBBB' }, appVersion: '2.0.0' });
  assert.equal('lock' in backup.settings, false);
  const parsed = parseBackup(JSON.stringify(backup));
  assert.equal(parsed.items[0]!.name, '라떼');
  assert.equal(parsed.images.img1, 'data:image/jpeg;base64,BBBB');
  assert.equal(parsed.settings?.theme, 'dark');
});

test('imports a raw 1.x item array', () => {
  const parsed = parseBackup(JSON.stringify([v1Item]));
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0]!.imageId, 'img-abc');
  assert.ok(parsed.images['img-abc']);
});

test('rejects unrelated JSON', () => {
  assert.throws(() => parseBackup('{"hello":1}'), /백업 파일이 아니에요/);
  assert.throws(() => parseBackup('not json'), /읽을 수 없어요/);
});

test('merge keeps the most recently edited copy', () => {
  const a = normalizeItem({ id: '1', name: 'old', updatedAt: 10, expiry: '2026-01-01' });
  const b = normalizeItem({ id: '1', name: 'new', updatedAt: 20, expiry: '2026-01-01' });
  const c = normalizeItem({ id: '2', name: 'other', expiry: '2026-01-01' });
  const result = mergeItems([a], [b, c]);
  assert.equal(result.added, 1);
  assert.equal(result.updated, 1);
  assert.equal(result.items.find(item => item.id === '1')?.name, 'new');
});

test('CSV neutralises spreadsheet formulas and escapes quotes', () => {
  const csv = toCsv([normalizeItem({ name: '=SUM(A1)', memo: 'say "hi"', expiry: '2026-01-01' })], new Date(2025, 11, 30));
  assert.ok(csv.startsWith('﻿'));
  assert.ok(csv.includes("'=SUM(A1)"));
  assert.ok(csv.includes('"say ""hi"""'));
});

test('stats add up saved and wasted value', () => {
  const now = new Date(2026, 5, 15);
  const items = [
    normalizeItem({ status: 'used', price: 5000, usedAt: new Date(2026, 5, 2).getTime(), expiry: '2026-07-01' }),
    normalizeItem({ status: 'expired', price: 3000, expiry: '2026-05-01' }),
    normalizeItem({ kind: 'amount', price: 10000, usage: [{ amount: 4000, at: new Date(2026, 4, 3).getTime() }], expiry: '2026-06-17' })
  ];
  const stats = computeStats(items, now);
  assert.equal(stats.savedValue, 9000);
  assert.equal(stats.wastedValue, 3000);
  assert.equal(stats.activeValue, 6000);
  assert.equal(stats.usageRate, 0.5);
  assert.equal(stats.urgency.urgent, 1);
  assert.equal(stats.monthly.at(-1)!.value, 5000);
  assert.equal(stats.monthly.at(-2)!.value, 4000);
});

test('detects duplicate barcodes', () => {
  const existing = [normalizeItem({ id: 'a', barcode: { value: '1234 5678 9012', format: 'CODE128' }, expiry: '2026-01-01' })];
  assert.equal(findDuplicate(existing, { barcode: { value: '123456789012' } })?.id, 'a');
  assert.equal(findDuplicate(existing, { barcode: { value: '999' } }), null);
});

test('moves the old default accent to the new one exactly once', () => {
  assert.equal(normalizeSettings({ schema: 2, accent: 'coral' }).accent, 'blue');
  assert.equal(normalizeSettings({ schema: 2, accent: 'emerald' }).accent, 'emerald');
  assert.equal(normalizeSettings({ schema: 3, accent: 'coral' }).accent, 'coral');
});

test('damaged settings fall back field by field', () => {
  const settings = normalizeSettings({ theme: 'neon', sort: 'random', viewMode: 1, categories: ['문구', '문구', ''] });
  assert.equal(settings.theme, 'system');
  assert.equal(settings.sort, 'expiry');
  assert.equal(settings.viewMode, 'list');
  assert.deepEqual(settings.categories, ['문구', '기타']);
});
