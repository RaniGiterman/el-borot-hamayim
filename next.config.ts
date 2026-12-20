import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this project so a stray lockfile in a parent directory isn't picked up.
  outputFileTracingRoot: path.resolve(__dirname),
};

export default nextConfig;
