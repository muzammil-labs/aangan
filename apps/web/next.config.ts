import path from "node:path";
import type { NextConfig } from "next";

// Monorepo root: workspace packages (packages/*) live outside this app folder.
const monorepoRoot = path.join(__dirname, "../..");

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: ["@aangan/ai", "@aangan/config", "@aangan/core", "@aangan/ui"],
  // Self-contained server bundle for the Cloud Run container (see Dockerfile).
  output: "standalone",
  // Complaint photos are compressed on the phone (≤1600px JPEG) but allow headroom for multipart overhead.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  outputFileTracingRoot: monorepoRoot,
  turbopack: {
    root: monorepoRoot,
  },
};

export default nextConfig;
