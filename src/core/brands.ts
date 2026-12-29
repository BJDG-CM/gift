export const DEFAULT_CATEGORIES = ['카페', '편의점', '디저트', '치킨·피자', '버거·외식', '뷰티', '문화', '상품권', '기타'];

export interface Brand {
  name: string;
  pattern: RegExp;
  category: string;
  color: string;
  ink: string;
}

export interface BrandStyle {
  color: string;
  ink: string;
  mono: string;
}

// Each entry: [display name, match pattern, category, brand color, text color on brand color]
const CATALOG: [string, RegExp, string, string, string][] = [
  ['스타벅스', /스타벅스|starbucks/i, '카페', '#00704A', '#FFFFFF'],
  ['투썸플레이스', /투썸|a\s*twosome/i, '카페', '#1A1A1A', '#FFFFFF'],
  ['메가MGC커피', /메가\s*(?:mgc)?\s*커피|mega\s*(?:mgc\s*)?coffee/i, '카페', '#FFD400', '#231815'],
  ['컴포즈커피', /컴포즈\s*커피|compose\s*coffee/i, '카페', '#FFD43B', '#1C1C1C'],
  ['이디야커피', /이디야|ediya/i, '카페', '#1B2A6B', '#FFFFFF'],
  ['빽다방', /빽다방|paik'?s\s*coffee/i, '카페', '#FFE000', '#0B2A5B'],
  ['할리스', /할리스|hollys/i, '카페', '#C8102E', '#FFFFFF'],
  ['폴바셋', /폴\s*바셋|paul\s*bassett/i, '카페', '#2B2B2B', '#FFFFFF'],
  ['커피빈', /커피빈|coffee\s*bean/i, '카페', '#4B2E83', '#FFFFFF'],
  ['블루보틀', /블루\s*보틀|blue\s*bottle/i, '카페', '#1F8DD6', '#FFFFFF'],
  ['공차', /공차|gong\s*cha/i, '카페', '#B5121B', '#FFFFFF'],
  ['파스쿠찌', /파스쿠찌|pascucci/i, '카페', '#7A1E2B', '#FFFFFF'],
  ['더벤티', /더\s*벤티|the\s*venti/i, '카페', '#4A2C82', '#FFFFFF'],
  ['CU', /(?:^|[^a-z])cu(?:[^a-z]|$)|씨유/i, '편의점', '#652F8D', '#FFFFFF'],
  ['GS25', /gs\s*25|지에스\s*25/i, '편의점', '#0A8FD0', '#FFFFFF'],
  ['세븐일레븐', /세븐\s*일레븐|7\s*-?\s*eleven/i, '편의점', '#00843D', '#FFFFFF'],
  ['이마트24', /이마트\s*24|emart\s*24/i, '편의점', '#FFB81C', '#2B2B2B'],
  ['파리바게뜨', /파리\s*바게뜨|paris\s*baguette/i, '디저트', '#0D2C6C', '#FFFFFF'],
  ['뚜레쥬르', /뚜레쥬르|tous\s*les\s*jours/i, '디저트', '#00754A', '#FFFFFF'],
  ['배스킨라빈스', /배스킨\s*라빈스|baskin\s*robbins|배라/i, '디저트', '#E4007F', '#FFFFFF'],
  ['던킨', /던킨|dunkin/i, '디저트', '#FF671F', '#FFFFFF'],
  ['설빙', /설빙|sulbing/i, '디저트', '#E9E4DC', '#3A2E25'],
  ['크리스피크림', /크리스피\s*크림|krispy\s*kreme/i, '디저트', '#00693E', '#FFFFFF'],
  ['교촌치킨', /교촌|kyochon/i, '치킨·피자', '#1F1A17', '#F2C14E'],
  ['BHC', /(?:^|[^a-z])bhc(?:[^a-z]|$)/i, '치킨·피자', '#E60012', '#FFFFFF'],
  ['BBQ', /(?:^|[^a-z])bbq(?:[^a-z]|$)|비비큐/i, '치킨·피자', '#D71920', '#FFFFFF'],
  ['굽네치킨', /굽네|goobne/i, '치킨·피자', '#C8102E', '#FFFFFF'],
  ['네네치킨', /네네\s*치킨/i, '치킨·피자', '#FDB913', '#3A2A00'],
  ['처갓집', /처갓집/i, '치킨·피자', '#E30613', '#FFFFFF'],
  ['도미노피자', /도미노|domino/i, '치킨·피자', '#006491', '#FFFFFF'],
  ['피자헛', /피자헛|pizza\s*hut/i, '치킨·피자', '#C8102E', '#FFFFFF'],
  ['맘스터치', /맘스터치|mom'?s\s*touch/i, '버거·외식', '#E4002B', '#FFFFFF'],
  ['롯데리아', /롯데리아|lotteria/i, '버거·외식', '#E60012', '#FFFFFF'],
  ['버거킹', /버거킹|burger\s*king/i, '버거·외식', '#D62300', '#FFF5E6'],
  ['맥도날드', /맥도날드|mcdonald/i, '버거·외식', '#DA291C', '#FFC72C'],
  ['KFC', /(?:^|[^a-z])kfc(?:[^a-z]|$)/i, '버거·외식', '#A3080C', '#FFFFFF'],
  ['서브웨이', /서브웨이|subway/i, '버거·외식', '#008938', '#FFC20E'],
  ['아웃백', /아웃백|outback/i, '버거·외식', '#6B1E1E', '#FFFFFF'],
  ['배달의민족', /배달의\s*민족|배민/i, '버거·외식', '#2AC1BC', '#FFFFFF'],
  ['요기요', /요기요|yogiyo/i, '버거·외식', '#FA0050', '#FFFFFF'],
  ['올리브영', /올리브\s*영|olive\s*young/i, '뷰티', '#9BC53D', '#1D2B0F'],
  ['이니스프리', /이니스프리|innisfree/i, '뷰티', '#1E6B3A', '#FFFFFF'],
  ['CGV', /(?:^|[^a-z])cgv(?:[^a-z]|$)/i, '문화', '#E71A0F', '#FFFFFF'],
  ['메가박스', /메가박스|megabox/i, '문화', '#351F66', '#FFFFFF'],
  ['롯데시네마', /롯데\s*시네마|lotte\s*cinema/i, '문화', '#ED1C24', '#FFFFFF'],
  ['교보문고', /교보\s*문고|kyobo/i, '문화', '#4F2D7F', '#FFFFFF'],
  ['YES24', /yes\s*24|예스\s*24/i, '문화', '#1D7FC4', '#FFFFFF'],
  ['신세계상품권', /신세계\s*(?:모바일\s*)?상품권/i, '상품권', '#1C1C1C', '#E6C86E'],
  ['롯데상품권', /롯데\s*(?:모바일\s*)?상품권/i, '상품권', '#DA291C', '#FFFFFF'],
  ['컬쳐랜드', /컬쳐\s*랜드|culture\s*land|문화\s*상품권/i, '상품권', '#F39800', '#FFFFFF'],
  ['해피머니', /해피\s*머니|happy\s*money/i, '상품권', '#E6007E', '#FFFFFF'],
  ['네이버페이', /네이버\s*페이|naver\s*pay/i, '상품권', '#03C75A', '#FFFFFF'],
  ['이마트', /이마트(?!\s*24)|e-?mart(?!\s*24)/i, '상품권', '#FFB81C', '#2B2B2B'],
  ['다이소', /다이소|daiso/i, '상품권', '#E60012', '#FFFFFF']
];

export const BRANDS: Brand[] = CATALOG.map(([name, pattern, category, color, ink]) => ({ name, pattern, category, color, ink }));

export function findBrandInText(text: string): Brand | null {
  return BRANDS.find(brand => brand.pattern.test(text)) || null;
}

export function findBrand(name: string | null | undefined): Brand | null {
  const value = String(name || '').trim();
  if (!value) return null;
  const compact = value.replace(/\s/g, '').toLowerCase();
  return BRANDS.find(brand => brand.name.replace(/\s/g, '').toLowerCase() === compact)
    || BRANDS.find(brand => brand.pattern.test(value))
    || null;
}

const FALLBACK_PALETTE: [string, string][] = [
  ['#C2452D', '#FFFFFF'], ['#3D5AFE', '#FFFFFF'], ['#0C7D72', '#FFFFFF'], ['#C93A40', '#FFFFFF'],
  ['#8E4EC6', '#FFFFFF'], ['#A85B00', '#FFFFFF'], ['#0070C9', '#FFFFFF'], ['#22804F', '#FFFFFF'],
  ['#C2298A', '#FFFFFF'], ['#397D47', '#FFFFFF'], ['#8D6240', '#FFFFFF'], ['#3A3A3C', '#FFFFFF']
];

function hashString(value: string): number {
  let hash = 2166136261;
  for (const char of value) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function monogramOf(label: string): string {
  const value = String(label || '').trim();
  if (!value) return 'G';
  const latin = value.match(/^[A-Za-z0-9]+/);
  if (latin) return latin[0].slice(0, 4).toUpperCase();
  return Array.from(value)[0]!;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(start => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** Uses the brand's own text colour unless it would be hard to read. */
function readableInk(color: string, ink: string): string {
  if (contrast(color, ink) >= 4) return ink;
  return contrast(color, '#FFFFFF') >= contrast(color, '#111111') ? '#FFFFFF' : '#111111';
}

export function brandStyle(brandName: string, fallbackKey = ''): BrandStyle {
  const brand = findBrand(brandName);
  if (brand) return { color: brand.color, ink: readableInk(brand.color, brand.ink), mono: monogramOf(brand.name) };
  const key = brandName || fallbackKey || 'gift';
  const [color, ink] = FALLBACK_PALETTE[hashString(key) % FALLBACK_PALETTE.length]!;
  return { color, ink: readableInk(color, ink), mono: monogramOf(brandName || fallbackKey) };
}

export function categoryForBrand(brandName: string | null | undefined): string | null {
  return findBrand(brandName)?.category || null;
}
