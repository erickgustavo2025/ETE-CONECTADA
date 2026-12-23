import type { NextConfig } from 'next';
import path from 'node:path';
import {
  baseSecurityHeaders,
  apiSecurityHeaders,
} from '../../shared/security-headers';

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  outputFileTracingRoot: path.join(__dirname, '../..'),
  devIndicators: false,
  skipTrailingSlashRedirect: true,
  skipProxyUrlNormalize: true,
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: Object.entries(apiSecurityHeaders).map(([key, value]) => ({
          key,
          value,
        })),
      },
      {
        source: '/:path*',
        headers: Object.entries(baseSecurityHeaders).map(([key, value]) => ({
          key,
          value,
        })),
      },
      {
        // Arquivos fixos do site. O nome não muda entre versões, então a cópia vale um dia.
        source: '/:folder(images|video)/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
    ];
  },
  allowedDevOrigins: process.env.NEXT_PUBLIC_LAN_HOST
    ? [process.env.NEXT_PUBLIC_LAN_HOST]
    : [],
};

export default nextConfig;
