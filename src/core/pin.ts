export const PIN_LENGTH = 4;

const ITERATIONS = 210_000;
const PREFIX = 'pbkdf2';
const FREE_ATTEMPTS = 5;

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function newSalt(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(16)).buffer);
}

/** Stored as `pbkdf2$<iterations>$<hex>` so the cost can be raised later. */
export async function hashPin(pin: string, salt: string, iterations = ITERATIONS): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations }, key, 256);
  return `${PREFIX}$${iterations}$${toHex(bits)}`;
}

async function legacyHash(pin: string, salt: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pin}`)));
}

/** 2.x stored one round of SHA-256; those are accepted once and upgraded. */
export function isLegacyHash(hash: string): boolean {
  return !hash.startsWith(`${PREFIX}$`);
}

export async function matchesPin(pin: string, salt: string, hash: string): Promise<boolean> {
  if (!hash) return false;
  if (isLegacyHash(hash)) return (await legacyHash(pin, salt)) === hash;
  const iterations = Number(hash.split('$')[1]);
  return (await hashPin(pin, salt, iterations)) === hash;
}

/** How long to wait after this many wrong tries in a row, in milliseconds. */
export function lockoutAfter(failures: number): number {
  if (failures < FREE_ATTEMPTS) return 0;
  const minutes = [1, 5, 15, 60][Math.min(failures - FREE_ATTEMPTS, 3)]!;
  return minutes * 60_000;
}
