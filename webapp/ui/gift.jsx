import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import JsBarcode from 'jsbarcode';
import qrcode from 'qrcode-generator';
import { Icon } from './icons.jsx';
import { brandStyle } from '../lib/brands.mjs';
import { daysLeft, ddayLabel, formatDate, remainingLabel, urgencyOf } from '../lib/dates.mjs';
import { getImageUrl } from '../data/images.js';

export function won(value) {
  if (value == null || !Number.isFinite(Number(value))) return '';
  return `${Math.round(Number(value)).toLocaleString('ko-KR')}원`;
}

export function compactWon(value) {
  const amount = Math.round(Number(value) || 0);
  if (amount >= 100000000) return `${(amount / 100000000).toFixed(1).replace(/\.0$/, '')}억원`;
  if (amount >= 10000) {
    const man = amount / 10000;
    return `${man >= 100 ? Math.round(man).toLocaleString('ko-KR') : man.toFixed(1).replace(/\.0$/, '')}만원`;
  }
  return won(amount);
}

export function styleFor(item) {
  return brandStyle(item.brand, item.category || item.name);
}

export function statusOf(item) {
  if (item.status === 'used') return { tone: 'used', label: '사용 완료' };
  const left = daysLeft(item.expiry);
  if (item.status === 'expired' || left < 0) return { tone: 'expired', label: '기간 만료' };
  return { tone: urgencyOf(left), label: ddayLabel(left), left };
}

export function DdayPill({ item, large = false }) {
  const status = statusOf(item);
  return <span class={`dday ${status.tone} ${large ? 'lg' : ''}`}>{status.label}</span>;
}

export function useImageUrl(imageId) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    setUrl(null);
    if (imageId) getImageUrl(imageId).then(value => alive && setUrl(value)).catch(() => {});
    return () => { alive = false; };
  }, [imageId]);
  return url;
}

export function MonoTile({ item, style }) {
  const brand = styleFor(item);
  return (
    <div class={`mono-tile ${brand.mono.length > 2 ? 'long' : ''}`} style={{ background: brand.color, color: brand.ink, ...style }}>
      {brand.mono}
    </div>
  );
}

export function GiftThumb({ item, size = 56, radius }) {
  const [failed, setFailed] = useState(false);
  const showImage = item.thumb && !failed;
  return (
    <div class="thumb" style={{ width: `${size}px`, height: `${size}px`, borderRadius: `${radius ?? Math.round(size * 0.29)}px` }}>
      {showImage ? <img src={item.thumb} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} /> : <MonoTile item={item} style={{ fontSize: `${Math.round(size * 0.34)}px` }} />}
    </div>
  );
}

export function useLongPress(onLongPress, onClick, { delay = 420 } = {}) {
  const timer = useRef(null);
  const fired = useRef(false);
  const start = useRef(null);
  const clear = () => { clearTimeout(timer.current); timer.current = null; };
  return {
    onPointerDown: event => {
      fired.current = false;
      start.current = { x: event.clientX, y: event.clientY };
      clear();
      timer.current = setTimeout(() => { fired.current = true; onLongPress?.(); }, delay);
    },
    onPointerMove: event => {
      if (!start.current) return;
      if (Math.abs(event.clientX - start.current.x) > 8 || Math.abs(event.clientY - start.current.y) > 8) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu: event => event.preventDefault(),
    onClick: event => {
      if (fired.current) { event.preventDefault(); fired.current = false; return; }
      onClick?.(event);
    }
  };
}

function subLine(item) {
  if (item.status === 'used') return `${formatDate(item.expiry)}까지 · 사용 완료`;
  const left = daysLeft(item.expiry);
  if (item.status === 'expired' || left < 0) return `${formatDate(item.expiry)} 만료`;
  return `${formatDate(item.expiry)}까지 · ${remainingLabel(left)}`;
}

export function GiftRow({ item, onOpen, onLongPress, selecting = false, selected = false, trailing }) {
  const press = useLongPress(onLongPress, onOpen);
  const brandText = [item.brand, item.category].filter(Boolean).join(' · ');
  return (
    <button class={`gift-row ${selected ? 'selected' : ''} ${selecting ? 'selecting' : ''}`} {...press}>
      {selecting && (
        <span class={`select-mark ${selected ? 'on' : ''}`} aria-hidden="true">
          <Icon name="check" size={15} stroke={3} />
        </span>
      )}
      <GiftThumb item={item} />
      <div class="gift-row-main">
        <div class="gift-row-brand">
          {item.favorite && <Icon name="star" size={12} stroke={0} fill="currentColor" class="fav-star" />}
          <span>{brandText || '기프티콘'}</span>
        </div>
        <div class="gift-row-name">{item.name || '이름 없는 기프티콘'}</div>
        <div class="gift-row-meta">
          {item.kind === 'amount' && item.balance != null
            ? <><b class="num">{won(item.balance)}</b><span> 남음 · {formatDate(item.expiry)}</span></>
            : subLine(item)}
        </div>
      </div>
      {trailing ?? <DdayPill item={item} />}
    </button>
  );
}

export function GiftGridCard({ item, onOpen, onLongPress, selecting = false, selected = false }) {
  const press = useLongPress(onLongPress, onOpen);
  const brand = styleFor(item);
  return (
    <button class={`gift-card ${selected ? 'selected' : ''}`} {...press}>
      <div class="gift-card-art" style={{ background: brand.color, color: brand.ink }}>
        {item.thumb ? <img src={item.thumb} alt="" loading="lazy" decoding="async" /> : <span class="gift-card-mono">{brand.mono}</span>}
        <span class="gift-card-dday"><DdayPill item={item} /></span>
        {selecting && <span class={`select-mark floating ${selected ? 'on' : ''}`}><Icon name="check" size={15} stroke={3} /></span>}
      </div>
      <div class="gift-card-body">
        <div class="gift-card-brand">{item.brand || item.category}</div>
        <div class="gift-card-name">{item.name}</div>
        {item.kind === 'amount' && item.balance != null && <div class="gift-card-balance num">{won(item.balance)}</div>}
      </div>
    </button>
  );
}

/** Brand-coloured pass used in carousels and on the detail hero. */
export function WalletCard({ item, onOpen, compact = false }) {
  const brand = styleFor(item);
  const left = daysLeft(item.expiry);
  return (
    <button
      class={`wallet-card ${compact ? 'compact' : ''}`}
      style={{ '--brand': brand.color, '--brand-ink': brand.ink }}
      onClick={onOpen}
    >
      <div class="wc-top">
        <span class="wc-mono">{brand.mono}</span>
        <span class="wc-dday num">{ddayLabel(left)}</span>
      </div>
      <div class="wc-name">{item.name}</div>
      <div class="wc-foot">
        <span>{item.brand || item.category}</span>
        <span class="num">{item.kind === 'amount' && item.balance != null ? won(item.balance) : formatDate(item.expiry, 'short')}</span>
      </div>
    </button>
  );
}

/* ---------------- barcode rendering ---------------- */

const ONE_D = { CODE128: 'CODE128', CODE39: 'CODE39', CODE93: 'CODE93', EAN13: 'EAN13', EAN8: 'EAN8', ITF: 'ITF', UPC: 'UPC', UPCE: 'UPCE', codabar: 'codabar' };

export function canRenderBarcode(barcode) {
  if (!barcode?.value) return false;
  return barcode.format === 'QR' || Boolean(ONE_D[barcode.format]) || !barcode.format;
}

export function Barcode({ value, format = 'CODE128', height = 96, color = '#000000' }) {
  const svgRef = useRef(null);
  const [qr, setQr] = useState(null);

  useLayoutEffect(() => {
    if (format === 'QR') {
      try {
        const code = qrcode(0, 'M');
        code.addData(value);
        code.make();
        const count = code.getModuleCount();
        const cells = [];
        for (let row = 0; row < count; row += 1) {
          for (let col = 0; col < count; col += 1) {
            if (code.isDark(row, col)) cells.push(`M${col} ${row}h1v1h-1z`);
          }
        }
        setQr({ count, path: cells.join('') });
      } catch {
        setQr(null);
      }
      return;
    }
    if (!svgRef.current) return;
    const options = { format: ONE_D[format] || 'CODE128', displayValue: false, margin: 14, height, width: 2.4, background: 'transparent', lineColor: color };
    try {
      JsBarcode(svgRef.current, value, options);
    } catch {
      try { JsBarcode(svgRef.current, value, { ...options, format: 'CODE128' }); } catch { /* unrenderable */ }
    }
    const svg = svgRef.current;
    const width = svg.getAttribute('width');
    const h = svg.getAttribute('height');
    if (width && h) {
      svg.setAttribute('viewBox', `0 0 ${parseFloat(width)} ${parseFloat(h)}`);
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.removeAttribute('width');
      svg.removeAttribute('height');
    }
  }, [value, format, height, color]);

  if (format === 'QR') {
    if (!qr) return null;
    return (
      <svg class="qr" viewBox={`-2 -2 ${qr.count + 4} ${qr.count + 4}`} shape-rendering="crispEdges">
        <path d={qr.path} fill={color} />
      </svg>
    );
  }
  return <svg ref={svgRef} class="barcode-svg" style={{ height: `${height}px` }} shape-rendering="crispEdges" />;
}

export function formatBarcodeValue(value) {
  const text = String(value || '');
  if (/^\d{8,}$/.test(text)) return text.replace(/(\d{4})(?=\d)/g, '$1 ');
  return text;
}

/* ---------------- illustrations ---------------- */

export function EmptyArt({ variant = 'wallet', size = 148 }) {
  if (variant === 'check') {
    return (
      <svg class="art" width={size} height={size} viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="80" r="62" fill="var(--green-soft)" />
        <circle cx="80" cy="80" r="40" fill="var(--green)" opacity="0.9" />
        <path d="m62 81 12 12 25-26" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    );
  }
  if (variant === 'search') {
    return (
      <svg class="art" width={size} height={size} viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="80" r="62" fill="var(--surface-2)" />
        <circle cx="72" cy="72" r="26" fill="var(--surface)" stroke="var(--faint)" stroke-width="7" />
        <path d="m92 92 20 20" stroke="var(--faint)" stroke-width="9" stroke-linecap="round" />
      </svg>
    );
  }
  if (variant === 'box') {
    return (
      <svg class="art" width={size} height={size} viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="80" r="62" fill="var(--surface-2)" />
        <rect x="44" y="62" width="72" height="50" rx="10" fill="var(--surface)" stroke="var(--line-strong)" stroke-width="2" />
        <rect x="38" y="50" width="84" height="18" rx="7" fill="var(--surface-3)" />
        <rect x="68" y="80" width="24" height="7" rx="3.5" fill="var(--faint)" />
      </svg>
    );
  }
  return (
    <svg class="art" width={size} height={size} viewBox="0 0 160 160" aria-hidden="true">
      <circle cx="80" cy="80" r="64" fill="var(--accent-softer)" />
      <g transform="rotate(-9 80 80)">
        <rect x="30" y="58" width="96" height="58" rx="12" fill="var(--surface-3)" />
      </g>
      <g transform="rotate(5 80 80)">
        <path d="M40 50h80a10 10 0 0 1 10 10v10a8 8 0 0 0 0 16v10a10 10 0 0 1-10 10H40a10 10 0 0 1-10-10V86a8 8 0 0 0 0-16V60a10 10 0 0 1 10-10Z" fill="var(--surface)" stroke="var(--line-strong)" stroke-width="1.5" />
        <path d="M60 56v44" stroke="var(--accent)" stroke-opacity="0.35" stroke-width="2.5" stroke-dasharray="1 6" stroke-linecap="round" />
        <rect x="72" y="68" width="40" height="8" rx="4" fill="var(--accent)" />
        <rect x="72" y="82" width="24" height="8" rx="4" fill="var(--accent)" opacity="0.3" />
        <path d="M46 50c-6-13-18-12-17-4 1 6 9 6 17 4Zm0 0c6-13 18-12 17-4-1 6-9 6-17 4Z" fill="var(--accent)" />
        <circle cx="46" cy="50" r="4" fill="var(--accent)" />
      </g>
    </svg>
  );
}
