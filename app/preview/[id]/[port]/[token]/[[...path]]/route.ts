import http from 'node:http';
import { Readable } from 'node:stream';
import { NextRequest } from 'next/server';
import { verifyPreviewToken } from '@/lib/auth';
import { getServerById } from '@/lib/db';
import { isServerExpired } from '@/lib/expiry';
import { getAllowedPreviewPorts, getServerMetrics } from '@/lib/processes';
import { rewriteLocation, rewritePreviewCss, rewritePreviewHtml } from '@/lib/preview-rewrite';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_REWRITE_BYTES = 8 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 60_000;

// Header yang tidak boleh diteruskan ke aplikasi user. Cookie sesi panel sengaja dibuang.
const DROP_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'cookie',
  'authorization',
  'accept-encoding',
  'content-length',
  'forwarded',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-port',
  'x-real-ip',
  'referer',
  'origin',
]);

const DROP_RESPONSE_HEADERS = new Set([
  'connection',
  'keep-alive',
  'transfer-encoding',
  'content-encoding',
  'set-cookie',
  'strict-transport-security',
  'access-control-allow-origin',
  'access-control-allow-credentials',
]);

const SANDBOX_CSP =
  'sandbox allow-scripts allow-forms allow-popups allow-modals allow-downloads allow-pointer-lock allow-presentation';

type RouteContext = { params: Promise<{ id: string; port: string; token: string; path?: string[] }> };

function page(status: number, title: string, message: string): Response {
  const body = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#e4e4e7;font:14px/1.6 system-ui,sans-serif}main{max-width:460px;padding:24px}h1{font-size:18px;margin:0 0 8px}p{margin:0;color:#a1a1aa}</style></head><body><main><h1>${title}</h1><p>${message}</p></main></body></html>`;
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
    },
  });
}

function corsHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS',
    'access-control-expose-headers': '*',
    ...extra,
  };
}

async function handle(req: NextRequest, context: RouteContext): Promise<Response> {
  const { id, port: portRaw, token } = await context.params;
  const port = Number(portRaw);

  if (!Number.isInteger(port) || !verifyPreviewToken(token, id, port)) {
    return page(403, 'Link tidak valid', 'Link localhost ini tidak valid atau sudah kedaluwarsa. Buka lagi dari konsol server di panel.');
  }

  const server = getServerById(id);
  if (!server) return page(404, 'Server tidak ditemukan', 'Server ini sudah dihapus.');
  if (isServerExpired(server)) {
    return page(403, 'Masa aktif habis', 'Masa aktif server ini sudah habis, hubungi admin untuk memperpanjang.');
  }
  if (!getAllowedPreviewPorts(id).includes(port)) {
    return page(403, 'Port tidak diizinkan', `Port ${port} tidak termasuk port yang boleh dibuka dari server ini.`);
  }

  const method = req.method.toUpperCase();
  if (method === 'OPTIONS') {
    const requested = req.headers.get('access-control-request-headers');
    return new Response(null, {
      status: 204,
      headers: corsHeaders({
        'access-control-allow-headers': requested || '*',
        'access-control-max-age': '600',
      }),
    });
  }

  const prefix = `/preview/${id}/${portRaw}/${token}`;
  const rawPath = req.nextUrl.pathname;
  const rest = rawPath.startsWith(prefix) ? rawPath.slice(prefix.length) : '/';
  const upstreamPath = `${rest.startsWith('/') ? rest : `/${rest}`}${req.nextUrl.search}`;

  const headers: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (DROP_REQUEST_HEADERS.has(lower)) return;
    headers[lower] = value;
  });
  headers.host = `127.0.0.1:${port}`;
  headers['accept-encoding'] = 'identity';
  headers['x-forwarded-prefix'] = prefix;
  if (req.headers.get('origin')) headers.origin = `http://127.0.0.1:${port}`;

  let body: Buffer | undefined;
  if (method !== 'GET' && method !== 'HEAD') {
    body = Buffer.from(await req.arrayBuffer());
    headers['content-length'] = String(body.length);
  }

  let upstream: http.IncomingMessage;
  try {
    upstream = await new Promise<http.IncomingMessage>((resolve, reject) => {
      const upstreamReq = http.request(
        { host: '127.0.0.1', port, method, path: upstreamPath, headers, timeout: UPSTREAM_TIMEOUT_MS },
        resolve
      );
      upstreamReq.on('timeout', () => {
        upstreamReq.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }));
      });
      upstreamReq.on('error', reject);
      req.signal.addEventListener('abort', () => upstreamReq.destroy(), { once: true });
      if (body) upstreamReq.write(body);
      upstreamReq.end();
    });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ECONNREFUSED') {
      const status = getServerMetrics(id).status;
      const hint =
        status === 'running'
          ? `Server sedang jalan, tapi belum ada yang mendengarkan di port ${port}. Pastikan kode memakai port dari <code>process.env.PORT</code> (Node.js) atau <code>os.environ["PORT"]</code> (Python), dan ikat ke <code>0.0.0.0</code> atau <code>localhost</code>.`
          : 'Server belum berjalan. Jalankan server dulu dari konsol, lalu muat ulang halaman ini.';
      return page(502, `localhost:${port} belum bisa dibuka`, hint);
    }
    if (code === 'ETIMEDOUT') {
      return page(504, 'Waktu habis', `Aplikasi di port ${port} tidak merespons dalam 60 detik.`);
    }
    return page(502, 'Gagal terhubung', `Tidak bisa menghubungi aplikasi di port ${port}.`);
  }

  const status = upstream.statusCode ?? 502;
  const resHeaders = new Headers();
  for (const [key, value] of Object.entries(upstream.headers)) {
    const lower = key.toLowerCase();
    if (DROP_RESPONSE_HEADERS.has(lower) || value === undefined) continue;
    if (lower === 'location' && typeof value === 'string') {
      resHeaders.set('location', rewriteLocation(value, prefix, port));
      continue;
    }
    if (Array.isArray(value)) value.forEach((v) => resHeaders.append(key, v));
    else resHeaders.set(key, value);
  }
  // Halaman user berjalan di origin buram (sandbox) supaya skripnya tidak bisa memakai sesi panel.
  resHeaders.append('content-security-policy', SANDBOX_CSP);
  resHeaders.set('referrer-policy', 'no-referrer');
  resHeaders.set('x-content-type-options', 'nosniff');
  for (const [key, value] of Object.entries(corsHeaders())) resHeaders.set(key, value);

  const noBody = method === 'HEAD' || status === 204 || status === 205 || status === 304;
  if (noBody) {
    upstream.resume();
    return new Response(null, { status, headers: resHeaders });
  }

  const contentType = String(upstream.headers['content-type'] || '').toLowerCase();
  const declaredLength = Number(upstream.headers['content-length'] || 0);
  const isHtml = contentType.includes('text/html');
  const isCss = contentType.includes('text/css');

  if ((isHtml || isCss) && declaredLength <= MAX_REWRITE_BYTES) {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of upstream) {
      const buf = chunk as Buffer;
      total += buf.length;
      if (total > MAX_REWRITE_BYTES) {
        upstream.destroy();
        return page(502, 'Respons terlalu besar', 'Halaman dari aplikasi melebihi batas 8 MB untuk ditampilkan lewat panel.');
      }
      chunks.push(buf);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    const rewritten = isHtml ? rewritePreviewHtml(text, prefix) : rewritePreviewCss(text, prefix);
    const out = Buffer.from(rewritten, 'utf8');
    resHeaders.set('content-length', String(out.length));
    return new Response(new Uint8Array(out), { status, headers: resHeaders });
  }

  return new Response(Readable.toWeb(upstream) as unknown as ReadableStream, {
    status,
    headers: resHeaders,
  });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const HEAD = handle;
export const OPTIONS = handle;
