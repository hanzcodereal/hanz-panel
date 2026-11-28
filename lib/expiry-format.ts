// Teks sisa masa aktif untuk ditampilkan di UI.
export function describeExpiry(expiresAt: string | null | undefined): {
  expired: boolean;
  label: string;
} {
  if (!expiresAt) return { expired: false, label: 'Tanpa batas waktu' };
  const at = Date.parse(expiresAt);
  if (!Number.isFinite(at)) return { expired: false, label: 'Tanpa batas waktu' };

  const date = new Date(at).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const diffMs = at - Date.now();
  if (diffMs <= 0) return { expired: true, label: `Habis sejak ${date}` };

  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return { expired: false, label: `Aktif sampai ${date} (${days} hari lagi)` };
}
