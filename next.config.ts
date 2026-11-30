import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [],
    unoptimized: true,
  },
  // Dev opens via 127.0.0.1 while Next binds localhost
  allowedDevOrigins: ["127.0.0.1"],
  // Hosted publish installs a lean tree; don't fail the deploy on lint noise.
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: false },
};

export default nextConfig;
