'use client';

import React, { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch, setAuthToken } from '@/lib/api';
import { useThemeMode } from '@/lib/theme';
import { showSuccessToast } from '@/lib/alerts';
import type { PublicUser } from '@/lib/types';
import { BrandMark, EyeIcon, KeyIcon, LockIcon, UserIcon } from './brand';

interface AuthScreenProps {
  portal?: 'user' | 'admin';
}

function getSafeNextPath(portal: 'user' | 'admin'): string {
  const fallback = portal === 'admin' ? '/admin/user' : '/';
  if (typeof window === 'undefined') return fallback;
  try {
    const nextParam = new URLSearchParams(window.location.search).get('next');
    if (!nextParam || !nextParam.startsWith('/') || nextParam.startsWith('//')) return fallback;
    // Pintu admin cuma boleh mengarah ke halaman admin, dan sebaliknya.
    const isAdminPath = nextParam === '/admin' || nextParam.startsWith('/admin/');
    if (portal === 'admin' && !isAdminPath) return fallback;
    if (portal === 'user' && isAdminPath) return fallback;
    return nextParam === '/admin' ? fallback : nextParam;
  } catch {
    return fallback;
  }
}

export default function AuthScreen({ portal = 'user' }: AuthScreenProps) {
  const router = useRouter();
  useThemeMode();

  const isAdmin = portal === 'admin';
  const usernameId = useId();
  const passwordId = useId();
  const errorId = useId();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function checkExistingSession() {
      try {
        const res = await apiFetch<{ user: PublicUser | null }>('/api/auth/me');
        if (!active || !res.user) return;
        const goesToAdmin = res.user.role === 'admin';
        if (isAdmin && goesToAdmin) router.replace(getSafeNextPath('admin'));
        if (!isAdmin && !goesToAdmin) router.replace(getSafeNextPath('user'));
      } catch {
        // Belum login, biarkan form tampil.
      }
    }
    void checkExistingSession();
    return () => {
      active = false;
    };
  }, [isAdmin, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password, portal }),
      });
      setAuthToken(data.token);
      void showSuccessToast('Berhasil masuk', `Selamat datang, ${data.user.name}`);
      router.replace(getSafeNextPath(portal));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tidak bisa masuk. Coba lagi.');
      setLoading(false);
    }
  }

  // Pintu admin selalu gelap supaya langsung terbaca beda dari pintu user.
  const wrapperTone = isAdmin ? 'dark' : '';

  return (
    <div
      className={`${wrapperTone} min-h-screen flex flex-col bg-zinc-100 dark:bg-black text-zinc-900 dark:text-zinc-100`}
    >
      <header className="h-11 bg-black text-white">
        <div className="h-full max-w-5xl mx-auto px-5 flex items-center justify-between">
          <Link href={isAdmin ? '/admin' : '/login'} className="inline-flex items-center gap-2 text-xs font-semibold">
            <BrandMark className="w-5 h-5" />
            Hanz Panel
          </Link>
          <Link
            href={isAdmin ? '/login' : '/admin'}
            className="text-xs text-zinc-300 hover:text-white transition-colors"
          >
            {isAdmin ? 'Masuk sebagai user' : 'Masuk sebagai admin'}
          </Link>
        </div>
      </header>

      <main id="main" className="flex-1 flex items-center justify-center px-5 py-16">
        <div className="w-full max-w-[420px]">
          <BrandMark className="w-16 h-16 mx-auto" />
          <h1 className="mt-7 text-center text-[34px] leading-[1.1] font-semibold tracking-[-0.374px]">
            {isAdmin ? 'Masuk admin' : 'Masuk ke Hanz Panel'}
          </h1>
          <p className="mt-3 text-center text-[17px] leading-[1.47] text-zinc-500">
            {isAdmin
              ? 'Kelola user dan server dari satu tempat.'
              : 'Pakai username dan password yang diberikan admin.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-10 space-y-4" noValidate>
            <div className="auth-group rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 divide-y divide-zinc-200 dark:divide-zinc-700 overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-2.5">
                <UserIcon className="w-5 h-5 shrink-0 text-zinc-500" />
                <div className="flex-1 min-w-0">
                  <label htmlFor={usernameId} className="block text-xs text-zinc-500">
                    Username
                  </label>
                  <input
                    id={usernameId}
                    type="text"
                    name="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    className="w-full bg-transparent text-[17px] tracking-[-0.374px] text-zinc-900 dark:text-zinc-100 outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 px-4 py-2.5">
                {isAdmin ? (
                  <KeyIcon className="w-5 h-5 shrink-0 text-zinc-500" />
                ) : (
                  <LockIcon className="w-5 h-5 shrink-0 text-zinc-500 [--hole:#fff] dark:[--hole:#1d1d1f]" />
                )}
                <div className="flex-1 min-w-0">
                  <label htmlFor={passwordId} className="block text-xs text-zinc-500">
                    Password
                  </label>
                  <input
                    id={passwordId}
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    className="w-full bg-transparent text-[17px] tracking-[-0.374px] text-zinc-900 dark:text-zinc-100 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  aria-pressed={showPassword}
                  className="w-11 h-11 -mr-3 shrink-0 rounded-full inline-flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors"
                >
                  <EyeIcon className="w-5 h-5" off={showPassword} />
                </button>
              </div>
            </div>

            <div id={errorId} role="alert" aria-live="polite" className="min-h-5 text-sm text-red-600 dark:text-red-400">
              {error}
            </div>

            <button
              type="submit"
              disabled={loading || !username.trim() || !password}
              className="w-full h-11 btn-primary text-[17px] font-normal"
            >
              {loading ? 'Memproses...' : 'Masuk'}
            </button>
          </form>

          <p className="mt-8 text-center text-xs leading-[1.5] text-zinc-500">
            {isAdmin
              ? 'Baru memasang panel? Username dan password awal ada di log server dan di file data/admin-login.txt.'
              : 'Belum punya akun? Pendaftaran mandiri tidak ada. Minta username dan password ke admin panel.'}
          </p>
        </div>
      </main>
    </div>
  );
}
