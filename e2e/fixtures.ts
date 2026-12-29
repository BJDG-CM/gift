import { test as base, expect, type Page } from '@playwright/test';

/** Local date, `days` from today. */
export function day(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(date);
}

export function gift(id: string, patch: Record<string, unknown> = {}) {
  return {
    id, name: `기프티콘 ${id}`, brand: '스타벅스', category: '카페', expiry: day(60), status: 'active', kind: 'item',
    price: null, balance: null, usage: [], barcode: { value: '980012345678', format: 'CODE128' }, from: '', memo: '',
    imageId: null, thumb: null, favorite: false, createdAt: 1, updatedAt: 1, usedAt: null, deletedAt: null, source: 'manual', ...patch
  };
}

/** Replaces the stored data and reloads the app. */
export async function seed(page: Page, items: object[], settings: object = {}): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: '시작하기' }).waitFor();
  await page.evaluate(({ items, settings }) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('gifticon-keeper');
    request.onsuccess = () => {
      const transaction = request.result.transaction(['items', 'meta'], 'readwrite');
      for (const item of items) transaction.objectStore('items').put(item);
      transaction.objectStore('meta').put({ key: 'settings', value: settings });
      transaction.oncomplete = () => { request.result.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
  }), { items, settings: { onboarded: true, whatsNewSeen: '3.0', ...settings } });
  await page.reload();
}

export const test = base.extend<{ noErrors: void }>({
  noErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await use();
    expect(errors).toEqual([]);
  }, { auto: true }]
});
export { expect };
