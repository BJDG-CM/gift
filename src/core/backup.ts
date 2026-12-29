import { daysLeft, formatTimestamp } from './dates';
import { migrateV1Item, normalizeItem, normalizeSettings, type Gift, type GiftStatus, type Settings } from './model';

export type ImageMap = Record<string, string>;

export interface ParsedBackup {
  items: Gift[];
  settings: Settings | null;
  images: ImageMap;
  exportedAt?: string;
}

export const BACKUP_APP = 'gifticon-keeper';
export const BACKUP_FORMAT = 2;

export function buildBackup({ items, settings, images, appVersion, now = new Date() }: {
  items: Gift[];
  settings: Settings;
  images: ImageMap;
  appVersion: string;
  now?: Date;
}) {
  // The PIN stays on this device; a backup file may travel anywhere.
  const { lock: _lock, ...portableSettings } = settings;
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    appVersion,
    exportedAt: now.toISOString(),
    counts: { items: items.length, images: Object.keys(images).length },
    settings: portableSettings,
    items,
    images
  };
}

export class BackupError extends Error {}

/** Accepts current backups as well as a raw 1.x item array. */
export function parseBackup(text: string): ParsedBackup {
  let data: any;
  try {
    data = JSON.parse(String(text).replace(/^﻿/, ''));
  } catch {
    throw new BackupError('백업 파일을 읽을 수 없어요. 파일이 손상되지 않았는지 확인해 주세요.');
  }

  if (Array.isArray(data)) {
    const images: ImageMap = {};
    const items = data.map(old => {
      const { item, photo } = migrateV1Item(old);
      if (photo) {
        item.imageId = `img-${item.id}`;
        images[item.imageId] = photo;
      }
      return item;
    });
    return { items, settings: null, images };
  }

  if (!data || data.app !== BACKUP_APP || !Array.isArray(data.items)) {
    throw new BackupError('기프티콘 관리의 백업 파일이 아니에요.');
  }
  if (Number(data.format) > BACKUP_FORMAT) {
    throw new BackupError('더 최신 버전의 앱에서 만든 백업이에요. 앱을 업데이트한 뒤 다시 시도해 주세요.');
  }

  const images: ImageMap = {};
  for (const [id, value] of Object.entries(data.images || {})) {
    if (typeof value === 'string' && value.startsWith('data:image/')) images[id] = value;
  }
  const items = data.items.map(normalizeItem).map((item: Gift) => (item.imageId && !images[item.imageId] ? { ...item, imageId: null } : item));
  return {
    items,
    settings: data.settings ? normalizeSettings(data.settings) : null,
    images,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : undefined
  };
}

/**
 * Merges imported items into the existing set: unknown ids are added and
 * duplicates keep whichever copy was edited most recently.
 */
export function mergeItems(existing: Gift[], incoming: Gift[]) {
  const byId = new Map(existing.map(item => [item.id, item]));
  let added = 0;
  let updated = 0;
  for (const item of incoming) {
    const current = byId.get(item.id);
    if (!current) {
      byId.set(item.id, item);
      added += 1;
    } else if ((item.updatedAt || 0) > (current.updatedAt || 0)) {
      byId.set(item.id, { ...item, imageId: item.imageId || current.imageId, thumb: item.thumb || current.thumb });
      updated += 1;
    }
  }
  return { items: [...byId.values()], added, updated };
}

const STATUS_LABEL: Record<GiftStatus, string> = { active: '사용 가능', used: '사용 완료', expired: '기간 만료' };

function csvCell(value: unknown): string {
  const text = String(value ?? '');
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(items: Gift[], now = new Date()): string {
  const header = ['상태', '상품명', '브랜드', '카테고리', '종류', '금액', '잔액', '유효기간', '남은 일수', '바코드', '보낸 사람', '메모', '등록일', '사용일'];
  const rows = items
    .filter(item => !item.deletedAt)
    .sort((a, b) => a.expiry.localeCompare(b.expiry))
    .map(item => [
      STATUS_LABEL[item.status],
      item.name,
      item.brand,
      item.category,
      item.kind === 'amount' ? '금액권' : '교환권',
      item.price ?? '',
      item.kind === 'amount' ? item.balance ?? '' : '',
      item.expiry,
      item.status === 'active' ? daysLeft(item.expiry, now) : '',
      item.barcode?.value || '',
      item.from,
      item.memo,
      formatTimestamp(item.createdAt),
      formatTimestamp(item.usedAt)
    ]);
  return `﻿${[header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
