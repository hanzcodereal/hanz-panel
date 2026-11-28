import type { Metadata, Viewport } from 'next';
import './globals.css';

function resolveAppUrl(): string {
  const candidate =
    process.env.APP_URL?.trim() ||
    (process.env.RAILWAY_PUBLIC_DOMAIN?.trim()
      ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim()}`
      : '') ||
    'http://localhost:3000';
  const normalized = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  try {
    return new URL(normalized).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

const siteTitle = 'Hanz Panel';
const siteDescription = 'Panel untuk menjalankan dan memantau server Node.js dan Python.';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
    { media: '(prefers-color-scheme: light)', color: '#f5f5f7' },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(resolveAppUrl()),
  applicationName: siteTitle,
  title: {
    default: siteTitle,
    template: '%s | Hanz Panel',
  },
  description: siteDescription,
  // Panel privat, jangan masuk hasil pencarian.
  robots: { index: false, follow: false },
};

// Pasang kelas tema sebelum cat pertama supaya tidak berkedip terang ke gelap.
const themeBootScript = `(function(){try{var m=localStorage.getItem('hanz_theme')||'system';var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body
        className="font-sans antialiased bg-zinc-100 text-zinc-900 dark:bg-black dark:text-zinc-100 selection:bg-action selection:text-white"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
