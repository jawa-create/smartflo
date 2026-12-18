import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  turbopack: { root: import.meta.dirname },
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  experimental: {
    // Briefly retain full navigation prefetches; mutations still invalidate them.
    staleTimes: { dynamic: 0, static: 30 },
  },
};

export default nextConfig;
