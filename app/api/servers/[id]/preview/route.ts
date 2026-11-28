import { NextRequest, NextResponse } from 'next/server';
import { signPreviewToken } from '@/lib/auth';
import { requireServerAccess } from '@/lib/guards';
import { EXPIRED_MESSAGE, isServerExpired } from '@/lib/expiry';
import { getAllowedPreviewPorts, getServerMetrics } from '@/lib/processes';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const access = requireServerAccess(req, id);
  if (access.error) return access.error;

  if (isServerExpired(access.server)) {
    return NextResponse.json({ error: EXPIRED_MESSAGE }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as { port?: unknown; path?: unknown };
  const allowed = getAllowedPreviewPorts(id);
  if (allowed.length === 0) {
    return NextResponse.json({ error: 'Tidak ada port yang bisa dibuka untuk server ini.' }, { status: 400 });
  }

  let port: number;
  if (body.port !== undefined && body.port !== null && body.port !== '') {
    port = Number(body.port);
    if (!Number.isInteger(port) || !allowed.includes(port)) {
      return NextResponse.json({ error: 'Port tersebut tidak diizinkan untuk dibuka.' }, { status: 400 });
    }
  } else {
    const detected = getServerMetrics(id).previewPorts.filter((p) => allowed.includes(p));
    port = detected.length > 0 ? detected[detected.length - 1] : access.server.port;
  }

  const subPath =
    typeof body.path === 'string' && body.path.length <= 500 && /^\/(?!\/)[^\s]*$/.test(body.path)
      ? body.path
      : '/';

  const { token, expiresAt } = signPreviewToken(id, port);
  return NextResponse.json({
    port,
    ports: allowed,
    path: `/preview/${id}/${port}/${token}${subPath}`,
    expiresAt: new Date(expiresAt * 1000).toISOString(),
  });
}
