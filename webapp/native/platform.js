import { Capacitor, registerPlugin } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';

export const isNative = Capacitor.isNativePlatform();
export const isAndroid = Capacitor.getPlatform() === 'android';

export const GiftOcr = registerPlugin('GiftOcr');
export const GiftSystem = registerPlugin('GiftSystem');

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

export function setPresentMode(enabled) {
  if (!isAndroid) return Promise.resolve();
  return GiftSystem.setPresentMode({ enabled }).catch(() => {});
}

/* ---------------- image picking ---------------- */

function pickWithInput({ multiple, capture }) {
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
export async function pickImages({ multiple = true } = {}) {
  if (!isNative) return pickWithInput({ multiple });
  try {
    const result = await Camera.pickImages({ quality: 92, limit: multiple ? 30 : 1 });
    const blobs = [];
    for (const photo of result.photos) {
      const response = await fetch(photo.webPath);
      blobs.push(await response.blob());
    }
    return blobs;
  } catch (error) {
    if (/cancel/i.test(String(error?.message))) return [];
    throw error;
  }
}

export async function takePhoto() {
  if (!isNative) return pickWithInput({ multiple: false, capture: true });
  try {
    const photo = await Camera.getPhoto({
      resultType: CameraResultType.Uri,
      source: CameraSource.Camera,
      quality: 90,
      correctOrientation: true
    });
    const response = await fetch(photo.webPath);
    return [await response.blob()];
  } catch (error) {
    if (/cancel/i.test(String(error?.message))) return [];
    throw error;
  }
}

/* ---------------- OCR & barcode ---------------- */

const ONE_D = ['CODE128', 'CODE39', 'CODE93', 'EAN13', 'EAN8', 'ITF', 'UPC', 'UPCE', 'codabar'];

function pickBarcode(barcodes) {
  if (!barcodes?.length) return null;
  const ranked = barcodes
    .filter(code => code.value)
    .map(code => {
      let score = code.area || 0;
      if (ONE_D.includes(code.format)) score += 1e9;
      if (/^https?:/i.test(code.value)) score -= 2e9;
      return { ...code, score };
    })
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  return best ? { value: best.value, format: best.format } : null;
}

export async function analyzeImage(dataUrl) {
  if (!isAndroid) return { text: '', barcode: null, unsupported: true };
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('OCR_TIMEOUT')), 20000));
  const result = await Promise.race([GiftOcr.analyze({ dataUrl }), timeout]);
  return { text: result.text || '', barcode: pickBarcode(result.barcodes), textError: result.textError || null };
}

/* ---------------- files ---------------- */

const CHUNK = 512 * 1024;

async function writeCacheFile(fileName, data, { base64 = false } = {}) {
  const path = `exports/${fileName}`;
  const options = { path, directory: Directory.Cache, recursive: true };
  if (!base64) options.encoding = Encoding.UTF8;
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

function downloadInBrowser(fileName, blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * mode: 'save' opens the system "save as" picker, 'share' opens the share sheet.
 * Returns true when the user completed the action.
 */
export async function exportTextFile({ fileName, text, mimeType, mode = 'save' }) {
  if (!isNative) {
    downloadInBrowser(fileName, new Blob([text], { type: mimeType }));
    return true;
  }
  const uri = await writeCacheFile(fileName, text);
  if (mode === 'share') {
    try {
      await Share.share({ title: fileName, files: [uri], dialogTitle: '내보내기' });
      return true;
    } catch (error) {
      if (/cancel/i.test(String(error?.message))) return false;
      throw error;
    }
  }
  const result = await GiftSystem.saveDocument({ path: uri, fileName, mimeType });
  return Boolean(result?.saved);
}

export async function shareImage({ dataUrl, fileName = 'gifticon.jpg', text }) {
  if (!isNative) {
    const blob = await (await fetch(dataUrl)).blob();
    downloadInBrowser(fileName, blob);
    return;
  }
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const uri = await writeCacheFile(fileName, base64, { base64: true });
  try {
    await Share.share({ title: text || fileName, text, files: [uri], dialogTitle: '기프티콘 공유' });
  } catch (error) {
    if (!/cancel/i.test(String(error?.message))) throw error;
  }
}

export async function shareText(text) {
  if (!isNative) {
    await navigator.clipboard?.writeText(text);
    return;
  }
  await Share.share({ text, dialogTitle: '공유' }).catch(() => {});
}

export async function copyText(text) {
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

export function openExternal(url) {
  window.open(url, '_blank', 'noopener');
}

export function openMapSearch(query) {
  openExternal(`https://map.naver.com/p/search/${encodeURIComponent(query)}`);
}

/* ---------------- widget ---------------- */

export function updateWidget(items, summary) {
  if (!isAndroid) return;
  GiftSystem.updateWidget({ items, summary }).catch(() => {});
}

/* ---------------- biometrics ---------------- */

export async function biometricStatus() {
  if (!isAndroid) return { available: false };
  try { return await GiftSystem.biometricStatus(); } catch { return { available: false }; }
}

export async function authenticateBiometric() {
  if (!isAndroid) return false;
  try {
    const result = await GiftSystem.authenticate({ title: '기프티콘 관리 잠금 해제', subtitle: '생체 인증으로 잠금을 해제해요', cancel: 'PIN 입력' });
    return Boolean(result?.success);
  } catch {
    return false;
  }
}

export function openNotificationSettings() {
  if (!isAndroid) return;
  GiftSystem.openNotificationSettings().catch(() => {});
}

/* ---------------- shared images ---------------- */

export async function consumeSharedImages() {
  if (!isAndroid) return { images: [], pending: false };
  try { return await GiftSystem.consumeSharedImages(); } catch { return { images: [], pending: false }; }
}

export function onSharedImages(listener) {
  if (!isAndroid) return () => {};
  const handle = GiftSystem.addListener('sharedImages', listener);
  return () => handle.then(h => h.remove());
}
