import * as db from './db.js';
import { newId } from '../lib/model.mjs';

const FULL_MAX = 1600;
const THUMB_MAX = 360;
const urlCache = new Map();

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl) {
  const response = await fetch(dataUrl);
  return response.blob();
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('이미지를 열 수 없어요.'));
    image.src = src;
  });
}

function fit(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

function draw(image, max) {
  const [width, height] = fit(image.naturalWidth, image.naturalHeight, max);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

function canvasToBlob(canvas, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/**
 * Normalizes any picked image into a stored full-size JPEG plus a small
 * inline thumbnail so lists never have to decode full images.
 */
export async function prepareImage(source) {
  const isBlob = source instanceof Blob;
  const src = isBlob ? URL.createObjectURL(source) : source;
  try {
    const image = await loadImage(src);
    const fullCanvas = draw(image, FULL_MAX);
    const blob = await canvasToBlob(fullCanvas, 0.88);
    const thumb = draw(image, THUMB_MAX).toDataURL('image/jpeg', 0.76);
    const dataUrl = fullCanvas.toDataURL('image/jpeg', 0.9);
    return { blob, thumb, dataUrl };
  } finally {
    if (isBlob) URL.revokeObjectURL(src);
  }
}

export async function makeThumb(dataUrl) {
  const image = await loadImage(dataUrl);
  return draw(image, THUMB_MAX).toDataURL('image/jpeg', 0.76);
}

export async function saveImage(blob, id = newId('img')) {
  await db.put('images', { id, blob, createdAt: Date.now() });
  return id;
}

export async function getImageBlob(id) {
  if (!id) return null;
  const record = await db.get('images', id);
  return record?.blob || null;
}

export async function getImageUrl(id) {
  if (!id) return null;
  if (urlCache.has(id)) return urlCache.get(id);
  const blob = await getImageBlob(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(id, url);
  return url;
}

export async function getImageDataUrl(id) {
  const blob = await getImageBlob(id);
  return blob ? blobToDataUrl(blob) : null;
}

export async function deleteImages(ids) {
  const list = ids.filter(Boolean);
  for (const id of list) {
    const url = urlCache.get(id);
    if (url) URL.revokeObjectURL(url);
    urlCache.delete(id);
  }
  await db.removeMany('images', list);
}

export async function storageUsage() {
  try {
    const estimate = await navigator.storage?.estimate?.();
    return estimate?.usage ?? null;
  } catch {
    return null;
  }
}
