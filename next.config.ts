import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [],
    unoptimized: true,
  },
  // Dev opens via 127.0.0.1 while Next binds localhost
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
