import type { MetadataRoute } from 'next';

// Bloqueamos todo rastreo: los links de participantes son secretos.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        disallow: '/',
      },
    ],
  };
}
