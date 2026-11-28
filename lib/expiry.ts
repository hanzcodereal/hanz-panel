import type { ServerConfig } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 1000;

export function isServerExpired(server: Pick<ServerConfig, 'expiresAt'>): boolean {
  if (!server.expiresAt) return false;
  const at = Date.parse(server.expiresAt);
  return Number.isFinite(at) && at <= Date.now();
}

export const EXPIRED_MESSAGE =
  'Masa aktif panel ini sudah habis. Minta admin untuk memperpanjang.';

export function addDays(base: string | null | undefined, days: number): string {
  // Perpanjangan dihitung dari tanggal habis kalau belum lewat, kalau sudah lewat dari sekarang.
  const baseMs = base ? Date.parse(base) : NaN;
  const start = Number.isFinite(baseMs) && baseMs > Date.now() ? baseMs : Date.now();
  return new Date(start + days * DAY_MS).toISOString();
}

// Parse input durasi dari admin. Kosong berarti tidak diisi.
export function parseDurationDays(raw: unknown): number | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const days = Number(raw);
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    throw new Error('Durasi harus bilangan bulat 1 sampai 3650 hari.');
  }
  return days;
}
