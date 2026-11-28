import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Hanz Panel',
    short_name: 'Hanz Panel',
    description: 'Panel untuk menjalankan dan memantau server Node.js dan Python.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f5f5f7',
    theme_color: '#f5f5f7',
    lang: 'id',
  };
}
