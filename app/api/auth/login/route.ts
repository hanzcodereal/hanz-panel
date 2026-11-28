import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie, signSessionToken, toPublicUser, verifyPassword } from '@/lib/auth';
import { getUserByUsername } from '@/lib/db';
import { clearFailures, lockedSeconds, recordFailure, throttleKey } from '@/lib/login-throttle';

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || req.headers.get('x-real-ip') || 'unknown';
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Payload tidak valid.' }, { status: 400 });
    }

    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const portal = body.portal === 'admin' ? 'admin' : 'user';
    if (!username || !password) {
      return NextResponse.json({ error: 'Username dan password wajib diisi.' }, { status: 400 });
    }

    const key = throttleKey(clientIp(req), username);
    const wait = lockedSeconds(key);
    if (wait > 0) {
      return NextResponse.json(
        { error: `Terlalu banyak percobaan. Coba lagi dalam ${wait} detik.` },
        { status: 429 }
      );
    }

    const user = getUserByUsername(username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      recordFailure(key);
      return NextResponse.json({ error: 'Username atau password salah.' }, { status: 401 });
    }

    // Pesan ini baru muncul setelah password benar, jadi tidak membocorkan daftar akun.
    if (portal === 'admin' && user.role !== 'admin') {
      return NextResponse.json({ error: 'Akun ini bukan admin.' }, { status: 403 });
    }
    if (portal === 'user' && user.role === 'admin') {
      return NextResponse.json(
        { error: 'Akun admin masuk lewat halaman /admin.' },
        { status: 403 }
      );
    }

    clearFailures(key);
    const token = signSessionToken(user);
    const res = NextResponse.json({ user: toPublicUser(user), token });
    attachSessionCookie(res, token, req);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal masuk ke akun.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
