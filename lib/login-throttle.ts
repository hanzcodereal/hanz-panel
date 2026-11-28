// Pembatas percobaan login di memori. Cukup untuk satu instance panel;
// kalau panel dijalankan multi-instance, pindahkan ke storage bersama.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILS = 6;
const LOCK_MS = 5 * 60 * 1000;

interface Entry {
  fails: number;
  firstAt: number;
  lockedUntil: number;
}

const globalForThrottle = globalThis as unknown as { __hanzLoginThrottle?: Map<string, Entry> };

function store(): Map<string, Entry> {
  if (!globalForThrottle.__hanzLoginThrottle) {
    globalForThrottle.__hanzLoginThrottle = new Map();
  }
  return globalForThrottle.__hanzLoginThrottle;
}

export function throttleKey(ip: string, username: string): string {
  return `${ip}|${username.trim().toLowerCase()}`;
}

// Mengembalikan sisa detik penguncian, atau 0 kalau boleh mencoba.
export function lockedSeconds(key: string): number {
  const entry = store().get(key);
  if (!entry) return 0;
  const now = Date.now();
  if (entry.lockedUntil > now) return Math.ceil((entry.lockedUntil - now) / 1000);
  if (now - entry.firstAt > WINDOW_MS) store().delete(key);
  return 0;
}

export function recordFailure(key: string): void {
  const map = store();
  const now = Date.now();
  const entry = map.get(key);
  if (!entry || now - entry.firstAt > WINDOW_MS) {
    map.set(key, { fails: 1, firstAt: now, lockedUntil: 0 });
    return;
  }
  entry.fails += 1;
  if (entry.fails >= MAX_FAILS) {
    entry.lockedUntil = now + LOCK_MS;
    entry.fails = 0;
    entry.firstAt = now;
  }
}

export function clearFailures(key: string): void {
  store().delete(key);
}
