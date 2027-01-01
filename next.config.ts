import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: { root: process.cwd() },
  ...(process.env.PLAYWRIGHT_TEST === '1' && { devIndicators: false }),
  async rewrites() {
    return [{ source: '/:locale(en|zh-TW|ja|th)', destination: '/' }]
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
    ],
  },
};

export default nextConfig;
