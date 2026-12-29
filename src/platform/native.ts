import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Share, type ShareOptions } from '@capacitor/share';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import type { BarcodeData } from '../core/model';

export const isNative = Capacitor.isNativePlatform();
export const isAndroid = Capacitor.getPlatform() === 'android';

interface RecognizedBarcode extends BarcodeData {
  area?: number;
}

interface GiftOcrPlugin {
  analyze(options: { dataUrl: string }): Promise<{ text?: string; textError?: string; barcodes?: RecognizedBarcode[] }>;
}

export interface WidgetItem {
  id: string;
  name: string;
  brand: string;
  expiry: string;
  color: string;
  ink: string;
  mono: string;
}

interface GiftSystemPlugin {
  setPresentMode(options: { enabled: boolean }): Promise<void>;
  setSecure(options: { enabled: boolean }): Promise<void>;
  contentReady(): Promise<void>;
  saveDocument(options: { path: string; fileName: string; mimeType: string }): Promise<{ saved: boolean }>;
  updateWidget(options: { items: WidgetItem[]; locked: boolean }): Promise<void>;
  biometricStatus(): Promise<{ available: boolean }>;
  authenticate(options: { title: string; subtitle: string; cancel: string }): Promise<{ success: boolean }>;
  openNotificationSettings(): Promise<void>;
  consumeSharedImages(): Promise<{ images: string[]; skipped: number }>;
  addListener(event: 'sharedImages', listener: () => void): Promise<PluginListenerHandle>;
}

const GiftOcr = registerPlugin<GiftOcrPlugin>('GiftOcr');
const GiftSystem = registerPlugin<GiftSystemPlugin>('GiftSystem');

/* ---------------- trips outside the app ---------------- */

let trips = 0;

/** True while the user is in a picker or share sheet that this app opened. */
export function isAwayOnPurpose(): boolean {
  return trips > 0;
}

/** Keeps the app lock from closing on someone who is just choosing a photo. */
async function trip<T>(task: () => Promise<T>): Promise<T> {
  trips += 1;
  try {
    return await task();
  } finally {
    // The "app is active again" event can arrive just after the result.
    setTimeout(() => { trips -= 1; }, 1000);
  }
}

function isCancel(error: unknown): boolean {
  return /cancel/i.test(error instanceof Error ? error.message : String(error));
}

/* ---------------- haptics ---------------- */

export function tap() {
  if (isNative) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}

export function success() {
  if (isNative) Haptics.notification({ type: NotificationType.Success }).catch(() => {});
}

export function warn() {
  if (isNative) Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
}

export function selection() {
  if (isNative) Haptics.selectionChanged().catch(() => {});
}

/* ---------------- present mode ---------------- */

/** Full brightness and no screen timeout while a barcode is being scanned. */
export function setPresentMode(enabled: boolean): void {
  if (isAndroid) GiftSystem.setPresentMode({ enabled }).catch(() => {});
}

/** Blanks the app in the recent-apps list and blocks screenshots. */
export function setSecure(enabled: boolean): void {
  if (isAndroid) GiftSystem.setSecure({ enabled }).catch(() => {});
}

/** Tells Android that the first screen is up, so the launch screen can go. */
export function contentReady(): void {
  if (isAndroid) GiftSystem.contentReady().catch(() => {});
}

/* ---------------- image picking ---------------- */

function pickWithInput({ multiple, capture = false }: { multiple: boolean; capture?: boolean }): Promise<Blob[]> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = multiple;
    if (capture) input.capture = 'environment';
    input.onchange = () => resolve([...(input.files || [])]);
    input.oncancel = () => resolve([]);
    input.click();
  });
}

/** Returns an array of Blobs. */
export async function pickImages({ multiple = true } = {}): Promise<Blob[]> {
  if (!isNative) return pickWithInput({ multiple });
  try {
    const result = await trip(() => Camera.pickImages({ quality: 92, limit: multiple ? 30 : 1 }));
    const blobs: Blob[] = [];
    for (const photo of result.photos) {
      const response = await fetch(photo.webPath);
      blobs.push(await response.blob());
    }
    return blobs;
  } catch (error) {
    if (isCancel(error)) return [];
    throw error;
  }
}

export async function takePhoto(): Promise<Blob[]> {
  if (!isNative) return pickWithInput({ multiple: false, capture: true });
  try {
    const photo = await trip(() => Camera.getPhoto({
      resultType: CameraResultType.Uri,
      source: CameraSource.Camera,
      quality: 90,
      correctOrientation: true
    }));
    const response = await fetch(photo.webPath!);
    return [await response.blob()];
  } catch (error) {
    if (isCancel(error)) return [];
    throw error;
  }
}

/* ---------------- OCR & barcode ---------------- */

const ONE_D = ['CODE128', 'CODE39', 'CODE93', 'EAN13', 'EAN8', 'ITF', 'UPC', 'UPCE', 'codabar'];

function pickBarcode(barcodes: RecognizedBarcode[] = []): BarcodeData | null {
  // Shops scan the linear code; a QR on the same image is often just a link.
  const score = (code: RecognizedBarcode) => (code.area ?? 0) + (ONE_D.includes(code.format) ? 1e9 : 0) - (/^https?:/i.test(code.value) ? 2e9 : 0);
  const best = barcodes.filter(code => code.value).sort((a, b) => score(b) - score(a))[0];
  return best ? { value: best.value, format: best.format } : null;
}

export interface Recognition {
  text: string;
  barcode: BarcodeData | null;
  /** The text model is still being downloaded by Google Play services. */
  preparing: boolean;
}

export async function analyzeImage(dataUrl: string): Promise<Recognition> {
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('OCR_TIMEOUT')), 20_000));
  const result = await Promise.race([GiftOcr.analyze({ dataUrl }), timeout]);
  return { text: result.text ?? '', barcode: pickBarcode(result.barcodes), preparing: result.textError === 'OCR_MODEL_DOWNLOADING' };
}

/* ---------------- files ---------------- */

const CHUNK = 512 * 1024;

async function writeCacheFile(fileName: string, data: string, { base64 = false } = {}): Promise<string> {
  const path = `exports/${fileName}`;
  const options = { path, directory: Directory.Cache, recursive: true, ...(base64 ? {} : { encoding: Encoding.UTF8 }) };
  if (base64 || data.length <= CHUNK) {
    const result = await Filesystem.writeFile({ ...options, data });
    return result.uri;
  }
  const first = await Filesystem.writeFile({ ...options, data: data.slice(0, CHUNK) });
  for (let offset = CHUNK; offset < data.length; offset += CHUNK) {
    await Filesystem.appendFile({ path, directory: Directory.Cache, encoding: Encoding.UTF8, data: data.slice(offset, offset + CHUNK) });
  }
  return first.uri;
}

function downloadInBrowser(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function share(options: ShareOptions): Promise<boolean> {
  try {
    await trip(() => Share.share(options));
    return true;
  } catch (error) {
    if (isCancel(error)) return false;
    throw error;
  }
}

/** Exports hold every barcode, so none is left in the cache for long. */
export async function clearExports(): Promise<void> {
  if (isNative) await Filesystem.rmdir({ path: 'exports', directory: Directory.Cache, recursive: true }).catch(() => {});
}

export type ExportMode = 'save' | 'share';

/** Resolves to false when the user backed out. */
export async function exportTextFile({ fileName, text, mimeType, mode }: { fileName: string; text: string; mimeType: string; mode: ExportMode }): Promise<boolean> {
  if (!isNative) {
    downloadInBrowser(fileName, new Blob([text], { type: mimeType }));
    return true;
  }
  const uri = await writeCacheFile(fileName, text);
  if (mode === 'share') return share({ title: fileName, files: [uri], dialogTitle: '내보내기' });
  const { saved } = await trip(() => GiftSystem.saveDocument({ path: uri, fileName, mimeType }));
  await clearExports();
  return saved;
}

export async function shareImage({ dataUrl, fileName, text }: { dataUrl: string; fileName: string; text: string }): Promise<void> {
  if (!isNative) {
    downloadInBrowser(fileName, await (await fetch(dataUrl)).blob());
    return;
  }
  const uri = await writeCacheFile(fileName, dataUrl.slice(dataUrl.indexOf(',') + 1), { base64: true });
  await share({ title: text, text, files: [uri], dialogTitle: '기프티콘 공유' });
}

export async function shareText(text: string): Promise<void> {
  if (isNative) await share({ text, dialogTitle: '공유' });
  else await copyText(text);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export function openMapSearch(query: string): void {
  window.open(`https://map.naver.com/p/search/${encodeURIComponent(query)}`, '_blank', 'noopener');
}

/* ---------------- widget ---------------- */

/** A locked app keeps its gifts off the home screen as well. */
export function updateWidget(items: WidgetItem[], locked: boolean): void {
  if (isAndroid) GiftSystem.updateWidget({ items: locked ? [] : items, locked }).catch(() => {});
}

/* ---------------- biometrics ---------------- */

export async function hasBiometrics(): Promise<boolean> {
  if (!isAndroid) return false;
  return GiftSystem.biometricStatus().then(status => status.available, () => false);
}

export async function authenticateBiometric(): Promise<boolean> {
  if (!isAndroid) return false;
  return GiftSystem.authenticate({ title: '기프티콘 관리 잠금 해제', subtitle: '', cancel: 'PIN 입력' }).then(result => result.success, () => false);
}

/* ---------------- system ---------------- */

export function openNotificationSettings(): void {
  if (isAndroid) GiftSystem.openNotificationSettings().catch(() => {});
}

export async function consumeSharedImages(): Promise<{ images: string[]; skipped: number }> {
  if (!isAndroid) return { images: [], skipped: 0 };
  return GiftSystem.consumeSharedImages().catch(() => ({ images: [], skipped: 0 }));
}

export function onSharedImages(listener: () => void): void {
  if (isAndroid) void GiftSystem.addListener('sharedImages', listener);
}
