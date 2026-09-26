const DAY_MS = 86400000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function pad(value) {
  return String(value).padStart(2, '0');
}

export function parseYmd(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function isValidYmd(value) {
  return parseYmd(value) !== null;
}

export function toYmd(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayYmd(now = new Date()) {
  return toYmd(now);
}

// Calendar-day difference that is immune to DST and time-of-day.
function ordinal(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

export function daysBetween(from, to) {
  return ordinal(to) - ordinal(from);
}

export function daysLeft(expiry, now = new Date()) {
  const date = parseYmd(expiry);
  if (!date) return Number.POSITIVE_INFINITY;
  return daysBetween(now, date);
}

export function addDays(value, amount) {
  const date = parseYmd(value) || new Date();
  date.setDate(date.getDate() + amount);
  return toYmd(date);
}

export function addMonths(value, amount) {
  const date = parseYmd(value) || new Date();
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + amount);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return toYmd(date);
}

export function formatDate(value, style = 'dot') {
  const date = parseYmd(value);
  if (!date) return '';
  if (style === 'long') {
    return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`;
  }
  if (style === 'short') return `${date.getMonth() + 1}월 ${date.getDate()}일`;
  if (style === 'shortDay') return `${date.getMonth() + 1}월 ${date.getDate()}일 ${WEEKDAYS[date.getDay()]}요일`;
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
}

export function formatTimestamp(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
}

export function ddayLabel(left) {
  if (left < 0) return '만료';
  if (left === 0) return 'D-DAY';
  if (!Number.isFinite(left)) return '-';
  return `D-${left}`;
}

export function remainingLabel(left) {
  if (left < 0) return `${-left}일 지남`;
  if (left === 0) return '오늘까지';
  if (left === 1) return '내일까지';
  if (left < 14) return `${left}일 남음`;
  if (left < 60) return `${Math.floor(left / 7)}주 남음`;
  if (left < 365) return `${Math.floor(left / 30)}개월 남음`;
  return `${Math.floor(left / 365)}년 이상 남음`;
}

export function urgencyOf(left) {
  if (left < 0) return 'expired';
  if (left <= 3) return 'urgent';
  if (left <= 14) return 'soon';
  return 'ok';
}

export function monthKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export { WEEKDAYS, pad };
