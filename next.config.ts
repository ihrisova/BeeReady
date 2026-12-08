import type { NextConfig } from "next";

// The NestJS backend (server/). The browser only ever talks to same-origin /api/*.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // The /api rewrite proxy gives up after 30s by default. Bibi reading a dense timetable
    // photo can take longer (the backend allows up to two 100s attempts).
    proxyTimeout: 240_000,
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
