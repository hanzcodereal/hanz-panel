// Deteksi port localhost dari output proses server (stdout/stderr).

const ANSI_PATTERN = /\u001b\[[0-9;?]*[A-Za-z]/g;

// Port milik database/cache yang sering muncul di log koneksi, bukan web server.
const IGNORED_PORTS = new Set([3306, 5432, 6379, 11211, 27017]);

const LOCAL_URL_PATTERN =
  /(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]|\[::\]):(\d{2,5})\b/gi;

const LISTEN_PHRASE_PATTERN =
  /(?:listening|running|started|serving|live)\b[^\n]{0,40}?\bport\b[^\d\n]{0,6}(\d{2,5})\b/gi;

function addPort(target: Set<number>, raw: string): void {
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 80 || port > 65535) return;
  if (IGNORED_PORTS.has(port)) return;
  target.add(port);
}

export function detectLocalPorts(text: string): number[] {
  if (!text) return [];
  const clean = text.replace(ANSI_PATTERN, '');
  const found = new Set<number>();
  for (const match of clean.matchAll(LOCAL_URL_PATTERN)) addPort(found, match[1]);
  for (const match of clean.matchAll(LISTEN_PHRASE_PATTERN)) addPort(found, match[1]);
  return Array.from(found);
}
