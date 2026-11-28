import React from 'react';

interface IconProps {
  className?: string;
}

// Huruf H dari dua tiang dan satu palang. Titik hijau di palang menandakan server hidup.
// Ini ikon sementara, ganti dengan logo asli kalau sudah ada.
export function BrandMark({ className }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#0066cc" />
      <path d="M10.5 8v16M21.5 8v16" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="10.5" y="14.4" width="11" height="3.2" fill="#fff" />
      <circle cx="16" cy="16" r="1.7" fill="#34c759" />
    </svg>
  );
}

export function UserIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false" fill="currentColor">
      <circle cx="12" cy="8" r="4.2" />
      <path d="M3.8 19.6c0-3.7 3.7-6 8.2-6s8.2 2.3 8.2 6c0 .7-.5 1.1-1.1 1.1H4.9c-.6 0-1.1-.4-1.1-1.1Z" />
    </svg>
  );
}

export function LockIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <path d="M7.6 11V8.2a4.4 4.4 0 0 1 8.8 0V11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <rect x="4.8" y="10.6" width="14.4" height="10.4" rx="2.8" fill="currentColor" />
      <circle cx="12" cy="15.2" r="1.5" fill="var(--hole, #fff)" />
    </svg>
  );
}

export function KeyIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="15.5" r="4.2" />
      <path d="M11.2 12.4 20 3.6M16.6 7l2.8 2.8M13.6 10l2 2" />
    </svg>
  );
}

export function EyeIcon({ className, off = false }: IconProps & { off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.2 12S5.6 5.2 12 5.2 21.8 12 21.8 12 18.4 18.8 12 18.8 2.2 12 2.2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  );
}
