import path from "node:path";
import type { NextConfig } from "next";

const root = path.resolve(__dirname);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true },
  eslint: { ignoreDuringBuilds: true },
  // Keep Next.js inside this folder, even if a parent folder has extra lockfiles.
  outputFileTracingRoot: root,
  turbopack: { root },
};

export default nextConfig;
