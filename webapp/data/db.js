const DB_NAME = 'gifticon-keeper';
const DB_VERSION = 1;

let dbPromise = null;

function promisify(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function done(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || new Error('Transaction aborted'));
    transaction.onerror = () => reject(transaction.error);
  });
}

export function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('images')) db.createObjectStore('images', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('데이터베이스가 다른 곳에서 사용 중이에요.'));
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

export async function getAll(storeName) {
  const db = await openDb();
  return promisify(db.transaction(storeName).objectStore(storeName).getAll());
}

export async function getAllKeys(storeName) {
  const db = await openDb();
  return promisify(db.transaction(storeName).objectStore(storeName).getAllKeys());
}

export async function get(storeName, key) {
  const db = await openDb();
  return promisify(db.transaction(storeName).objectStore(storeName).get(key));
}

export async function putMany(storeName, values) {
  if (!values.length) return;
  const db = await openDb();
  const transaction = db.transaction(storeName, 'readwrite');
  const store = transaction.objectStore(storeName);
  for (const value of values) store.put(value);
  await done(transaction);
}

export function put(storeName, value) {
  return putMany(storeName, [value]);
}

export async function removeMany(storeName, keys) {
  if (!keys.length) return;
  const db = await openDb();
  const transaction = db.transaction(storeName, 'readwrite');
  const store = transaction.objectStore(storeName);
  for (const key of keys) store.delete(key);
  await done(transaction);
}

export function remove(storeName, key) {
  return removeMany(storeName, [key]);
}

export async function clearAll() {
  const db = await openDb();
  const transaction = db.transaction(['items', 'images', 'meta'], 'readwrite');
  for (const name of ['items', 'images', 'meta']) transaction.objectStore(name).clear();
  await done(transaction);
}

export async function getMeta(key, fallback = null) {
  const record = await get('meta', key);
  return record ? record.value : fallback;
}

export function setMeta(key, value) {
  return put('meta', { key, value });
}
