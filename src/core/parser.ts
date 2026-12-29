import { findBrandInText } from './brands';
import { pad } from './dates';
import type { GiftKind } from './model';

export interface ParsedGift {
  name: string;
  brand: string;
  expiry: string;
  category: string;
  kind: GiftKind;
  price: number | null;
  barcode: string;
}

const CATEGORY_RULES: [string, RegExp][] = [
  ['카페', /커피|카페|아메리카노|라떼|에스프레소|프라푸치노|콜드\s*브루|음료|티\s*라떼|버블티/i],
  ['편의점', /편의점/i],
  ['디저트', /케이크|도넛|아이스크림|빙수|마카롱|베이커리|쿠키|파이|와플|디저트/i],
  ['치킨·피자', /치킨|피자|순살|윙|콤보/i],
  ['버거·외식', /버거|햄버거|세트|샌드위치|식사권|외식|스테이크|떡볶이/i],
  ['뷰티', /화장품|뷰티|스킨|로션|향수|립스틱|쿠션|앰플|핸드크림/i],
  ['문화', /영화|관람권|예매권|도서|문고/i],
  ['상품권', /상품권|금액권|모바일\s*쿠폰\s*\d|페이\s*포인트|충전권/i]
];

const DATE_KEYWORD = /유효\s*기간|사용\s*기한|교환\s*기간|이용\s*기간|사용\s*기간|만료|까지|expiry|expires|valid/i;
const ISSUE_KEYWORD = /발행|구매|주문|결제|수신|보낸\s*날/i;
const NOISE_LINE = /^(?:교환처|사용처|유효기간|사용기한|교환기간|쿠폰번호|바코드|주문번호|발행일|주의사항|이용안내|유의사항|문의|고객센터|선물하기|상품명|받는\s*분|보내는\s*분)\s*[:：]?\s*$/i;
const PRODUCT_HINT = /아메리카노|라떼|커피|음료|케이크|도넛|아이스크림|빙수|치킨|피자|버거|세트|상품권|금액권|교환권|향수|로션|크림|립|메뉴|콤보|순살|파인트|쿼터|기프트\s*카드|e\s*쿠폰/i;
const AMOUNT_KEYWORD = /금액권|상품권|충전권|기프트\s*카드|모바일\s*쿠폰|e\s*카드|잔액|포인트/i;

function validDate(year: number, month: number, day: number): string | null {
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

function extractDates(line: string, now: Date): string[] {
  const found: string[] = [];
  const patterns = [
    /(?<!\d)(20\d{2}|\d{2})\s*[.\/-]\s*(\d{1,2})\s*[.\/-]\s*(\d{1,2})(?!\d)/g,
    /(?<!\d)(20\d{2}|\d{2})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일?/g,
    /(?<!\d)(20\d{2})(\d{2})(\d{2})(?!\d)/g
  ];

  for (const pattern of patterns) {
    for (const match of line.matchAll(pattern)) {
      let year = Number(match[1]);
      if (year < 100) year += 2000;
      const value = validDate(year, Number(match[2]), Number(match[3]));
      if (value) found.push(value);
    }
  }

  if (!found.length && DATE_KEYWORD.test(line)) {
    const match = line.match(/(?<!\d)(\d{1,2})\s*(?:[.\/-]|월)\s*(\d{1,2})(?!\d)/);
    if (match) {
      const month = Number(match[1]);
      const day = Number(match[2]);
      let value = validDate(now.getFullYear(), month, day);
      if (value && new Date(`${value}T23:59:59`) < now) value = validDate(now.getFullYear() + 1, month, day);
      if (value) found.push(value);
    }
  }
  return [...new Set(found)];
}

function dateOrdinal(value: string): number {
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day, 23, 59, 59).getTime();
}

function pickExpiry(lines: string[], now: Date): string {
  const candidates: { value: string; score: number }[] = [];
  lines.forEach((line, index) => {
    const nearby = `${lines[index - 1] || ''} ${line}`;
    extractDates(line, now).forEach((value, position, all) => {
      const future = dateOrdinal(value) >= now.getTime();
      let score = future ? 4 : -5;
      if (DATE_KEYWORD.test(line)) score += 10;
      else if (DATE_KEYWORD.test(nearby)) score += 6;
      if (ISSUE_KEYWORD.test(line)) score -= 8;
      // "2026.01.01 ~ 2026.03.31" style ranges end with the expiry.
      if (all.length > 1 && position === all.length - 1) score += 2;
      candidates.push({ value, score: score - index * 0.001 });
    });
  });
  candidates.sort((a, b) => b.score - a.score || dateOrdinal(b.value) - dateOrdinal(a.value));
  return candidates[0]?.value || '';
}

function extractAmount(text: string): number | null {
  const values: number[] = [];
  for (const match of text.matchAll(/(\d{1,3}(?:,\d{3})+|\d{3,7})\s*원/g)) {
    const value = Number(match[1]!.replace(/,/g, ''));
    if (value >= 500 && value <= 5000000) values.push(value);
  }
  for (const match of text.matchAll(/(\d{1,3})\s*만\s*원/g)) {
    values.push(Number(match[1]) * 10000);
  }
  if (!values.length) return null;
  return Math.max(...values);
}

function extractBarcodeNumber(lines: string[]): string {
  let best = '';
  for (const line of lines) {
    if (DATE_KEYWORD.test(line) || /전화|tel|문의|\d{2,4}-\d{3,4}-\d{4}/i.test(line)) continue;
    const compact = line.replace(/[\s-]/g, '');
    const match = compact.match(/(?<!\d)\d{10,20}(?!\d)/);
    if (match && match[0].length > best.length && !/^20\d{6}$/.test(match[0])) best = match[0];
  }
  return best;
}

function cleanProductLine(line: string): string {
  return line
    .replace(/^[\s·•*\-–—>\[\]]+|[\s·•*\-–—<\[\]]+$/g, '')
    .replace(/^(?:상품명|상품|메뉴)\s*[:：]\s*/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function productScore(line: string, brandName: string): number {
  if (line.length < 2 || line.length > 60) return -100;
  if (NOISE_LINE.test(line) || DATE_KEYWORD.test(line) || ISSUE_KEYWORD.test(line)) return -100;
  if (/https?:|www\.|\d{8,}|^[\d\s\-:.\/,원]+$|copyright|고객센터|문의|kakao|카카오톡|선물이\s*도착/i.test(line)) return -100;
  const compactLine = line.replace(/\s/g, '').toLowerCase();
  if (brandName && compactLine === brandName.replace(/\s/g, '').toLowerCase()) return -50;
  let score = 0;
  if (PRODUCT_HINT.test(line)) score += 8;
  if (/[가-힣]/.test(line)) score += 3;
  if (/\d|[A-Za-z]/.test(line)) score += 1;
  if (line.length >= 4 && line.length <= 32) score += 2;
  if (/선물|축하|감사|메시지|gift/i.test(line)) score -= 4;
  if (/^[A-Za-z\s]+$/.test(line)) score -= 2;
  return score;
}

export function inferCategory(text: string): string {
  const brand = findBrandInText(text);
  if (brand) return brand.category;
  for (const [category, pattern] of CATEGORY_RULES) {
    if (pattern.test(text)) return category;
  }
  return '기타';
}

export function parseGiftText(rawText: string, now = new Date()): ParsedGift {
  const text = String(rawText || '').replace(/\r/g, '\n');
  const lines = text.split(/\n+/).map(cleanProductLine).filter(Boolean);
  const brand = findBrandInText(text);
  const brandName = brand?.name || '';
  const expiry = pickExpiry(lines, now);
  const ranked = lines
    .map((line, index) => ({ line, index, score: productScore(line, brandName) }))
    .filter(candidate => candidate.score > -50)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const name = ranked[0]?.line || '';
  const category = brand?.category || inferCategory(`${name}\n${text}`);
  const amount = extractAmount(text);
  const isAmountCard = AMOUNT_KEYWORD.test(`${name}\n${text}`) && amount != null;

  return {
    name,
    brand: brandName,
    expiry,
    category,
    kind: isAmountCard ? 'amount' : 'item',
    price: amount,
    barcode: extractBarcodeNumber(lines)
  };
}
