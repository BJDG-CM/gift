import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNotificationPlan, DEFAULT_NOTIFY } from './notification-schedule.mjs';

const noWeekly = { ...DEFAULT_NOTIFY, weekly: { enabled: false, weekday: 1 } };
const coffee = { id: 'a', name: '아메리카노', brand: '스타벅스', expiry: '2026-08-18' };
const chicken = { id: 'b', name: '허니콤보', brand: '교촌치킨', expiry: '2026-08-18' };

test('schedules one reminder per lead day at the chosen time', () => {
  const now = new Date(2026, 6, 1, 8, 0, 0);
  const plan = buildNotificationPlan([coffee], noWeekly, now);
  assert.deepEqual(plan.map(entry => `${entry.at.getMonth() + 1}/${entry.at.getDate()}`), ['7/19', '8/11', '8/15', '8/17', '8/18']);
  assert.ok(plan.every(entry => entry.at.getHours() === 10 && entry.at.getMinutes() === 0));
  assert.equal(plan.at(-1).title, '오늘 만료돼요');
  assert.equal(plan.at(-1).route, 'item/a');
});

test('skips reminders that are already in the past', () => {
  const now = new Date(2026, 7, 17, 12, 0, 0);
  const plan = buildNotificationPlan([coffee], noWeekly, now);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].at.getDate(), 18);
});

test('merges simultaneous reminders into one digest', () => {
  const now = new Date(2026, 7, 16, 12, 0, 0);
  const plan = buildNotificationPlan([coffee, chicken], noWeekly, now);
  assert.equal(plan.length, 2);
  assert.equal(plan[0].kind, 'digest');
  assert.equal(plan[0].title, '기프티콘 2개가 내일 만료돼요');
  assert.deepEqual(plan[0].itemIds.sort(), ['a', 'b']);
  assert.equal(plan[0].lines.length, 2);
});

test('keeps separate reminders when digest is off', () => {
  const now = new Date(2026, 7, 16, 12, 0, 0);
  const plan = buildNotificationPlan([coffee, chicken], { ...noWeekly, digest: false }, now);
  assert.equal(plan.length, 4);
});

test('weekly summary lists items due within the week', () => {
  const now = new Date(2026, 7, 12, 12, 0, 0); // Wednesday
  const plan = buildNotificationPlan([coffee], { ...DEFAULT_NOTIFY, leadDays: [] }, now);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].kind, 'weekly');
  assert.equal(plan[0].at.getDay(), 1);
  assert.equal(plan[0].at.getDate(), 17);
  assert.match(plan[0].body, /D-1/);
});

test('returns nothing when notifications are disabled', () => {
  assert.deepEqual(buildNotificationPlan([coffee], { ...DEFAULT_NOTIFY, enabled: false }, new Date(2026, 0, 1)), []);
});
