import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { crispWidth, encodeBarcode } from '../core/barcode';
import { brandStyle, type BrandStyle } from '../core/brands';
import { daysLeft, formatDate, urgencyOf } from '../core/dates';
import { remainingValue, type BarcodeData, type Gift } from '../core/model';
import { getImageUrl } from '../data/images';
import { useStore } from '../data/store';
import { Icon } from './icons';

export function won(value: number): string {
  return `${Math.round(value).toLocaleString('ko-KR')}원`;
}

export function styleOf(item: Gift): BrandStyle {
  return brandStyle(item.brand, item.category || item.name);
}

export function brandVars(item: Gift): JSX.CSSProperties {
  const { color, ink } = styleOf(item);
  return { '--brand': color, '--brand-ink': ink };
}

/** "오늘까지" in one word, or how many days remain. */
export function daysText(item: Gift): string {
  if (item.status === 'used') return '사용 완료';
  const left = daysLeft(item.expiry);
  if (item.status === 'expired' || left < 0) return '만료';
  if (left === 0) return '오늘까지';
  if (left === 1) return '내일까지';
  return left < 1000 ? `${left}일 남음` : `${Math.floor(left / 365)}년 남음`;
}

/* ---------------- hooks ---------------- */

/**
 * Follows one gift. After it is deleted the last version stays available, so
 * a closing screen doesn't go blank while it animates away.
 */
export function useGift(id: string): Gift | null {
  const item = useStore(state => state.items.find(entry => entry.id === id && !entry.deletedAt) ?? null);
  const last = useRef(item);
  if (item) last.current = item;
  return last.current;
}

export function useImageUrl(id: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    setUrl(null);
    if (id) getImageUrl(id).then(value => { if (current) setUrl(value); }, () => {});
    return () => { current = false; };
  }, [id]);
  return url;
}

function useLongPress(onLongPress: (() => void) | undefined, onClick: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const start = useRef({ x: 0, y: 0 });
  const fired = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => cancel, []);
  return {
    onPointerDown: (event: PointerEvent) => {
      fired.current = false;
      start.current = { x: event.clientX, y: event.clientY };
      cancel();
      if (onLongPress) timer.current = setTimeout(() => { fired.current = true; onLongPress(); }, 450);
    },
    onPointerMove: (event: PointerEvent) => {
      if (Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 8) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (event: Event) => event.preventDefault(),
    onClick: () => { if (fired.current) fired.current = false; else onClick(); }
  };
}

/* ---------------- list items ---------------- */

export function Mono({ item, size }: { item: Gift; size?: number }) {
  const { color, ink, mono } = styleOf(item);
  const box = size ? { width: `${size}px`, height: `${size}px`, fontSize: `${size * (mono.length > 2 ? 0.3 : 0.42)}px` } : {};
  return (
    <span class="mono" style={{ background: color, color: ink, ...box }} aria-hidden="true">
      {item.thumb ? <img src={item.thumb} alt="" loading="lazy" decoding="async" /> : mono}
    </span>
  );
}

interface GiftItemProps {
  item: Gift;
  onOpen: () => void;
  onLongPress?: () => void;
  /** Undefined when the list isn't in selection mode. */
  picked?: boolean;
}

function Pick({ on }: { on: boolean }) {
  return <span class={`pick ${on ? 'on' : ''}`}><Icon name="check" size={15} stroke={3} /></span>;
}

function DaysLabel({ item }: { item: Gift }) {
  const tone = item.status === 'active' ? urgencyOf(daysLeft(item.expiry)) : '';
  return <span class={`gift-days num ${tone}`}>{daysText(item)}</span>;
}

export function GiftRow({ item, onOpen, onLongPress, picked }: GiftItemProps) {
  const press = useLongPress(onLongPress, onOpen);
  const detail = item.status === 'used' && item.usedAt ? `${formatDate(dayOf(item.usedAt), 'short')} 사용` : `${formatDate(item.expiry, 'short')}까지`;
  return (
    <button class={`row gift ${item.status === 'active' ? '' : 'faded'}`} aria-pressed={picked} {...press}>
      {picked !== undefined && <Pick on={picked} />}
      <Mono item={item} size={46} />
      <span class="row-main">
        <span class="gift-name" style={{ display: 'block' }}>{item.name}</span>
        <span class="gift-sub num" style={{ display: 'block' }}>
          {item.favorite && <Icon name="star" size={13} filled />}
          {[item.brand || item.category, item.kind === 'amount' && item.status === 'active' ? won(remainingValue(item)) : detail].join(' · ')}
        </span>
      </span>
      {item.status === 'active' && <DaysLabel item={item} />}
    </button>
  );
}

function dayOf(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function GiftTile({ item, onOpen, onLongPress, picked }: GiftItemProps) {
  const press = useLongPress(onLongPress, onOpen);
  return (
    <button class="gift-tile" aria-pressed={picked} {...press}>
      <Mono item={item} />
      {picked !== undefined && <Pick on={picked} />}
      <span class="gift-name" style={{ display: 'block' }}>{item.name}</span>
      <span class="gift-meta"><span class="gift-sub">{item.brand || item.category}</span><DaysLabel item={item} /></span>
    </button>
  );
}

/** The visible edge of a pass in the wallet stack. */
export function PassStrip({ item, onOpen }: { item: Gift; onOpen: () => void }) {
  return (
    <button class="pass-strip" style={brandVars(item)} onClick={onOpen}>
      <span class="row-main">
        <span class="pass-brand" style={{ display: 'block' }}>{item.brand || item.category}</span>
        <span class="gift-name" style={{ display: 'block' }}>{item.name}</span>
      </span>
      <span class="pass-left num">
        <span class="pass-brand">{item.kind === 'amount' ? won(remainingValue(item)) : formatDate(item.expiry, 'short')}</span>
        <b>{daysText(item)}</b>
      </span>
    </button>
  );
}

/* ---------------- barcode ---------------- */

interface BarcodeViewProps {
  barcode: BarcodeData;
  /** Space the symbol may use, in CSS pixels. */
  width: number;
  height: number;
  /** Turns a linear code sideways to use the long edge of the screen. */
  sideways?: boolean;
}

export function BarcodeView({ barcode, width, height, sideways = false }: BarcodeViewProps) {
  const symbol = useMemo(() => encodeBarcode(barcode), [barcode.value, barcode.format]);
  if (!symbol) return null;
  if (symbol.kind === 'matrix') {
    const size = crispWidth(symbol.size, Math.min(width, height), devicePixelRatio);
    return <svg class="code" width={size} height={size} viewBox={`0 0 ${symbol.size} ${symbol.size}`} shape-rendering="crispEdges" role="img" aria-label="QR 코드"><path d={symbol.path} fill="#000" /></svg>;
  }
  const length = crispWidth(symbol.size, sideways ? height : width, devicePixelRatio);
  const depth = sideways ? width : height;
  return sideways ? (
    <svg class="code" width={depth} height={length} viewBox={`0 0 1 ${symbol.size}`} preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="바코드">
      <path d={symbol.path} fill="#000" transform="matrix(0 1 -1 0 1 0)" />
    </svg>
  ) : (
    <svg class="code" width={length} height={depth} viewBox={`0 0 ${symbol.size} 1`} preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="바코드">
      <path d={symbol.path} fill="#000" />
    </svg>
  );
}

/** Measures an element so a barcode can fill it exactly. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}
