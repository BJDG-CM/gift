import { daysBetween, ddayLabel, parseYmd } from './dates';
import type { Gift, NotifySettings } from './model';

/** The parts of a gift a reminder needs; keeps the planner easy to test. */
export type RemindableGift = Pick<Gift, 'id' | 'name' | 'brand' | 'expiry'> & Partial<Pick<Gift, 'kind' | 'balance'>>;

export interface Reminder {
  at: Date;
  kind: 'expiry' | 'digest' | 'weekly';
  itemIds: string[];
  route: string;
  title: string;
  body: string;
  lines?: string[];
}

interface Entry {
  item: RemindableGift;
  days: number;
}

export const LEAD_DAY_OPTIONS = [60, 30, 14, 7, 3, 1, 0];

export const DEFAULT_NOTIFY: NotifySettings = {
  enabled: true,
  time: '10:00',
  leadDays: [30, 7, 3, 1, 0],
  digest: true,
  weekly: { enabled: true, weekday: 1 }
};

export function leadDayLabel(days: number): string {
  if (days === 0) return '당일';
  if (days === 1) return '하루 전';
  if (days === 7) return '일주일 전';
  if (days === 14) return '2주 전';
  if (days === 30) return '한 달 전';
  if (days === 60) return '두 달 전';
  return `${days}일 전`;
}

export function parseTime(value: string): { hour: number; minute: number } {
  const [rawHour = NaN, rawMinute = NaN] = String(value || '10:00').split(':').map(Number);
  const hour = Number.isInteger(rawHour) && rawHour >= 0 && rawHour <= 23 ? rawHour : 10;
  const minute = Number.isInteger(rawMinute) && rawMinute >= 0 && rawMinute <= 59 ? rawMinute : 0;
  return { hour, minute };
}

function at(date: Date, { hour, minute }: { hour: number; minute: number }) {
  const result = new Date(date);
  result.setHours(hour, minute, 0, 0);
  return result;
}

function shift(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function itemLabel(item: RemindableGift): string {
  const brand = String(item.brand || '').trim();
  const name = String(item.name || '').trim();
  if (!brand || name.startsWith(brand)) return name || brand || '기프티콘';
  return `${brand} ${name}`;
}

function won(value: number): string {
  return `${Math.round(value).toLocaleString('ko-KR')}원`;
}

function whenPhrase(days: number): string {
  if (days === 0) return '오늘 만료돼요';
  if (days === 1) return '내일 만료돼요';
  return `${days}일 뒤 만료돼요`;
}

function singleCopy(item: RemindableGift, days: number) {
  const extra = item.kind === 'amount' && Number(item.balance) > 0 ? ` · 잔액 ${won(item.balance!)}` : '';
  const nudge = days === 0 ? '오늘 안에 사용해 주세요.' : days <= 3 ? '잊기 전에 사용해 보세요.' : '미리 사용 계획을 세워 보세요.';
  return {
    title: whenPhrase(days),
    body: `${itemLabel(item)}${extra}\n${nudge}`
  };
}

function digestCopy(entries: Entry[]) {
  const sorted = entries.slice().sort((a, b) => a.days - b.days);
  const allSame = sorted.every(entry => entry.days === sorted[0]!.days);
  const title = allSame
    ? `기프티콘 ${sorted.length}개가 ${whenPhrase(sorted[0]!.days)}`
    : sorted[0]!.days === 0
      ? `오늘 만료되는 기프티콘을 포함해 ${sorted.length}개가 있어요`
      : `기프티콘 ${sorted.length}개의 만료가 다가와요`;
  return {
    title,
    body: `${itemLabel(sorted[0]!.item)} 외 ${sorted.length - 1}개`,
    lines: sorted.slice(0, 6).map(entry => `${ddayLabel(entry.days)}  ${itemLabel(entry.item)}`)
  };
}

/**
 * Builds the complete list of notifications to schedule from scratch.
 * Items that expire at the same moment are merged into one digest so the
 * notification shade never fills up with a burst of near-identical alerts.
 */
export function buildReminderPlan(items: RemindableGift[], notify: NotifySettings = DEFAULT_NOTIFY, now = new Date(), { limit = 60 } = {}): Reminder[] {
  if (!notify.enabled) return [];
  const time = parseTime(notify.time);
  const leadDays = [...new Set(notify.leadDays.map(Number).filter(day => Number.isInteger(day) && day >= 0))];
  const byMoment = new Map<number, Entry[]>();

  for (const item of items) {
    const expiry = parseYmd(item.expiry);
    if (!expiry) continue;
    for (const days of leadDays) {
      const moment = at(shift(expiry, -days), time);
      if (moment <= now) continue;
      const key = moment.getTime();
      if (!byMoment.has(key)) byMoment.set(key, []);
      byMoment.get(key)!.push({ item, days });
    }
  }

  const plan: Reminder[] = [];
  for (const [key, entries] of byMoment) {
    if (entries.length === 1 || !notify.digest) {
      for (const entry of entries) {
        plan.push({
          at: new Date(key),
          kind: 'expiry',
          itemIds: [entry.item.id],
          route: `item/${entry.item.id}`,
          ...singleCopy(entry.item, entry.days)
        });
      }
    } else {
      plan.push({
        at: new Date(key),
        kind: 'digest',
        itemIds: entries.map(entry => entry.item.id),
        route: 'soon',
        ...digestCopy(entries)
      });
    }
  }

  if (notify.weekly.enabled) {
    const weekday = Number(notify.weekly.weekday ?? 1);
    let cursor = at(now, time);
    while (cursor.getDay() !== weekday || cursor <= now) cursor = shift(cursor, 1);
    for (let week = 0; week < 8; week += 1) {
      const moment = shift(cursor, week * 7);
      if (byMoment.has(moment.getTime())) continue;
      const due = items
        .map(item => {
          const expiry = parseYmd(item.expiry);
          return { item, days: expiry ? daysBetween(moment, expiry) : -1 };
        })
        .filter(entry => entry.days >= 0 && entry.days <= 6)
        .sort((a, b) => a.days - b.days);
      if (!due.length) continue;
      plan.push({
        at: moment,
        kind: 'weekly',
        itemIds: due.map(entry => entry.item.id),
        route: 'soon',
        title: `이번 주 만료 예정 ${due.length}개`,
        body: due.length === 1 ? `${itemLabel(due[0]!.item)} · ${ddayLabel(due[0]!.days)}` : `${itemLabel(due[0]!.item)} 외 ${due.length - 1}개`,
        lines: due.slice(0, 6).map(entry => `${ddayLabel(entry.days)}  ${itemLabel(entry.item)}`)
      });
    }
  }

  return plan.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, limit);
}
