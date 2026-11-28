import type { MetadataRoute } from 'next';

// Panel ini privat, tidak ada halaman publik yang perlu diindeks.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', disallow: '/' }],
  };
}
