import * as db from './db';

const FULL_MAX = 1600;
const THUMB_MAX = 360;
const urlCache = new Map<string, string>();

export interface PreparedImage {
  blob: Blob;
  thumb: string;
  dataUrl: string;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('이미지를 열 수 없어요.'));
    image.src = src;
  });
}

function draw(image: HTMLImageElement, max: number): HTMLCanvasElement {
  const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function toThumb(image: HTMLImageElement): string {
  return draw(image, THUMB_MAX).toDataURL('image/jpeg', 0.76);
}

/**
 * Normalises a picked image into a full-size JPEG plus a small inline
 * thumbnail, so lists never decode full images.
 */
export async function prepareImage(source: Blob | string): Promise<PreparedImage> {
  const src = typeof source === 'string' ? source : URL.createObjectURL(source);
  try {
    const image = await loadImage(src);
    const canvas = draw(image, FULL_MAX);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!blob) throw new Error('이미지를 변환하지 못했어요.');
    return { blob, thumb: toThumb(image), dataUrl: canvas.toDataURL('image/jpeg', 0.9) };
  } finally {
    if (typeof source !== 'string') URL.revokeObjectURL(src);
  }
}

export async function makeThumb(dataUrl: string): Promise<string> {
  return toThumb(await loadImage(dataUrl));
}

export async function getImageBlob(id: string | null): Promise<Blob | null> {
  if (!id) return null;
  return (await db.getImage(id))?.blob ?? null;
}

export async function getImageUrl(id: string): Promise<string | null> {
  const cached = urlCache.get(id);
  if (cached) return cached;
  const blob = await getImageBlob(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(id, url);
  return url;
}

export async function getImageDataUrl(id: string | null): Promise<string | null> {
  const blob = await getImageBlob(id);
  return blob ? blobToDataUrl(blob) : null;
}

/** Frees the object URLs of images that no longer exist. */
export function forgetImages(ids: string[]): void {
  for (const id of ids) {
    const url = urlCache.get(id);
    if (url) URL.revokeObjectURL(url);
    urlCache.delete(id);
  }
}

export async function storageUsage(): Promise<number | null> {
  try {
    return (await navigator.storage.estimate()).usage ?? null;
  } catch {
    return null;
  }
}
