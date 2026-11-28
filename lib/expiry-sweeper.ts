import { listAllServers } from './db';
import { isServerExpired } from './expiry';
import { getServerMetrics, stopServerProcess } from './processes';

const SWEEP_INTERVAL_MS = 60 * 1000;

const globalForExpiry = globalThis as unknown as { __hanzExpiryTimer?: NodeJS.Timeout };

async function sweepExpired(): Promise<void> {
  for (const server of listAllServers()) {
    if (!isServerExpired(server)) continue;
    const status = getServerMetrics(server.id).status;
    if (status === 'stopped' || status === 'stopping') continue;
    try {
      await stopServerProcess(server.id, true);
    } catch {
      // dicoba lagi di putaran berikutnya
    }
  }
}

// Server yang sudah habis dihentikan paksa tiap menit.
export function ensureExpirySweeper(): void {
  if (globalForExpiry.__hanzExpiryTimer) return;
  const timer = setInterval(() => void sweepExpired(), SWEEP_INTERVAL_MS);
  timer.unref?.();
  globalForExpiry.__hanzExpiryTimer = timer;
}
