import JsBarcode from 'jsbarcode';
import qrcode from 'qrcode-generator';
import type { BarcodeData } from './model';

const LINEAR_FORMATS = new Set(['CODE128', 'CODE39', 'CODE93', 'EAN13', 'EAN8', 'ITF', 'UPC', 'UPCE', 'codabar']);

/** Quiet zone in modules on each side. Scanners need it to find the code. */
const LINEAR_QUIET = 10;
const QR_QUIET = 4;

export interface LinearSymbol {
  kind: 'linear';
  /** Width in modules, including the quiet zone. */
  size: number;
  /** SVG path in module units; one unit tall. */
  path: string;
}

export interface MatrixSymbol {
  kind: 'matrix';
  size: number;
  path: string;
}

export type BarcodeSymbol = LinearSymbol | MatrixSymbol;

function encodeLinear(value: string, format: string): string | null {
  const target: { encodings?: { data: string }[] } = {};
  let valid = true;
  try {
    JsBarcode(target, value, { format, flat: true, valid: (ok: boolean) => { valid = ok; } });
  } catch {
    return null;
  }
  if (!valid || !target.encodings?.length) return null;
  return target.encodings.map(part => part.data).join('');
}

function linearSymbol(bits: string): LinearSymbol {
  let path = '';
  for (let start = 0; start < bits.length;) {
    let end = start + 1;
    while (end < bits.length && bits[end] === bits[start]) end += 1;
    if (bits[start] === '1') path += `M${start + LINEAR_QUIET} 0h${end - start}v1h-${end - start}z`;
    start = end;
  }
  return { kind: 'linear', size: bits.length + LINEAR_QUIET * 2, path };
}

function matrixSymbol(value: string): MatrixSymbol | null {
  try {
    // The library keeps only the low byte of each character by default, which
    // corrupts Korean text. Hand it UTF-8 bytes instead.
    const bytes = Array.from(new TextEncoder().encode(value), byte => String.fromCharCode(byte)).join('');
    const code = qrcode(0, 'M');
    code.addData(bytes, 'Byte');
    code.make();
    const count = code.getModuleCount();
    let path = '';
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (code.isDark(row, col)) path += `M${col + QR_QUIET} ${row + QR_QUIET}h1v1h-1z`;
      }
    }
    return { kind: 'matrix', size: count + QR_QUIET * 2, path };
  } catch {
    return null;
  }
}

/**
 * Turns a stored barcode into a drawable symbol, or null when it can't be
 * redrawn faithfully (PDF417, Data Matrix, …) and the photo must be shown.
 */
export function encodeBarcode(barcode: BarcodeData | null | undefined): BarcodeSymbol | null {
  if (!barcode?.value) return null;
  if (barcode.format === 'QR') return matrixSymbol(barcode.value);
  if (!LINEAR_FORMATS.has(barcode.format)) return null;
  // A mistyped EAN has a wrong check digit; Code 128 can still carry it.
  const bits = encodeLinear(barcode.value, barcode.format) ?? encodeLinear(barcode.value, 'CODE128');
  return bits ? linearSymbol(bits) : null;
}

/**
 * Largest width that gives every module the same whole number of device
 * pixels. Uneven modules are the usual reason a phone screen won't scan.
 */
export function crispWidth(modules: number, available: number, pixelRatio: number): number {
  const perModule = Math.floor((available * pixelRatio) / modules);
  return perModule >= 1 ? (perModule * modules) / pixelRatio : available;
}

export function formatBarcodeValue(value: string): string {
  return /^\d{8,}$/.test(value) ? value.replace(/(\d{4})(?=\d)/g, '$1 ') : value;
}
