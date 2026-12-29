import type { Gift } from '../core/model';

// Name and version are shared with 2.x: updating must open the same data.
const DB_NAME = 'gifticon-keeper';
const DB_VERSION = 1;

export interface ImageRecord {
  id: string;
  blob: Blob;
  createdAt: number;
}

interface Stores {
  items: Gift;
  images: ImageRecord;
  meta: { key: string; value: unknown };
}

type StoreName = keyof Stores;
const STORE_NAMES: StoreName[] = ['items', 'images', 'meta'];

/** One batch of writes. It is stored completely or not at all. */
export interface Changes {
  putItems?: Gift[];
  deleteItems?: string[];
  putImages?: ImageRecord[];
  deleteImages?: string[];
  meta?: Record<string, unknown>;
  /** Empties these stores before the writes above are applied. */
  clear?: StoreName[];
}

let dbPromise: Promise<IDBDatabase> | null = null;

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of STORE_NAMES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: name === 'meta' ? 'key' : 'id' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      const forget = () => { dbPromise = null; };
      db.onversionchange = () => { db.close(); forget(); };
      db.onclose = forget;
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('다른 창에서 앱이 열려 있어요. 닫고 다시 시도해 주세요.'));
  });
}

export function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = open();
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

async function store<N extends StoreName>(name: N): Promise<IDBObjectStore> {
  return (await openDb()).transaction(name).objectStore(name);
}

export async function getAll<N extends StoreName>(name: N): Promise<Stores[N][]> {
  return promisify((await store(name)).getAll());
}

export async function getImage(id: string): Promise<ImageRecord | undefined> {
  return promisify((await store('images')).get(id));
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const record = await promisify((await store('meta')).get(key));
  return record ? (record.value as T) : fallback;
}

export async function write(changes: Changes): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction(STORE_NAMES, 'readwrite');
  const finished = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('저장이 중단됐어요.'));
  });
  const items = transaction.objectStore('items');
  const images = transaction.objectStore('images');
  const meta = transaction.objectStore('meta');
  for (const name of changes.clear ?? []) transaction.objectStore(name).clear();
  for (const id of changes.deleteItems ?? []) items.delete(id);
  for (const id of changes.deleteImages ?? []) images.delete(id);
  for (const item of changes.putItems ?? []) items.put(item);
  for (const image of changes.putImages ?? []) images.put(image);
  for (const [key, value] of Object.entries(changes.meta ?? {})) meta.put({ key, value });
  return finished;
}
