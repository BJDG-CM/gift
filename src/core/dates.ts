const DAY_MS = 86400000;
export type Urgency = 'expired' | 'urgent' | 'soon' | 'ok';

export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export function pad(value: number) {
  return String(value).padStart(2, '0');
}

export function parseYmd(value: unknown): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function isValidYmd(value: unknown): value is string {
  return parseYmd(value) !== null;
}

export function toYmd(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayYmd(now = new Date()) {
  return toYmd(now);
}

// Calendar-day difference that is immune to DST and time-of-day.
function ordinal(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

export function daysBetween(from: Date, to: Date): number {
  return ordinal(to) - ordinal(from);
}

export function daysLeft(expiry: string, now = new Date()): number {
  const date = parseYmd(expiry);
  if (!date) return Number.POSITIVE_INFINITY;
  return daysBetween(now, date);
}

export function addDays(value: string, amount: number): string {
  const date = parseYmd(value) || new Date();
  date.setDate(date.getDate() + amount);
  return toYmd(date);
}

export function addMonths(value: string, amount: number): string {
  const date = parseYmd(value) || new Date();
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + amount);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return toYmd(date);
}

export function formatDate(value: string, style: 'dot' | 'long' | 'short' | 'shortDay' = 'dot'): string {
  const date = parseYmd(value);
  if (!date) return '';
  if (style === 'long') {
    return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`;
  }
  if (style === 'short') return `${date.getMonth() + 1}월 ${date.getDate()}일`;
  if (style === 'shortDay') return `${date.getMonth() + 1}월 ${date.getDate()}일 ${WEEKDAYS[date.getDay()]}요일`;
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
}

export function formatTimestamp(timestamp: number | null | undefined): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
}

export function ddayLabel(left: number): string {
  if (left < 0) return '만료';
  if (left === 0) return '오늘';
  if (!Number.isFinite(left)) return '-';
  return `D-${left}`;
}

export function remainingLabel(left: number): string {
  if (left < 0) return `${-left}일 지남`;
  if (left === 0) return '오늘까지';
  if (left === 1) return '내일까지';
  if (left < 14) return `${left}일 남음`;
  if (left < 60) return `${Math.floor(left / 7)}주 남음`;
  if (left < 365) return `${Math.floor(left / 30)}개월 남음`;
  return `${Math.floor(left / 365)}년 이상 남음`;
}

export function urgencyOf(left: number): Urgency {
  if (left < 0) return 'expired';
  if (left <= 3) return 'urgent';
  if (left <= 14) return 'soon';
  return 'ok';
}

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}
