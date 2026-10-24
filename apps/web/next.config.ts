import path from "node:path";
import type { NextConfig } from "next";
import { JOB_LINK_HEADERS, securityHeaders } from "./lib/security-headers";

// Monorepo root: workspace packages (packages/*) live outside this app folder.
const monorepoRoot = path.join(__dirname, "../..");

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: ["@aangan/ai", "@aangan/config", "@aangan/core", "@aangan/ui"],
  // Next's build-time typecheck uses its own tsconfig, which excludes apps/web/tests. One test
  // (report-picture.test.tsx) imports packages/db's test harness for a throwaway PGlite database;
  // apps/web declares no dependency on @aangan/db, so a host that installs only this app's own
  // dependencies (Netlify's scoped install) never fetches that harness's @electric-sql/pglite
  // devDependency, and `next build`'s whole-project typecheck then fails on a module it can't find.
  // `npm run typecheck` still uses the full tsconfig.json and checks tests, in CI's full install.
  typescript: { tsconfigPath: "./tsconfig.build.json" },
  // Self-contained server bundle for the Cloud Run container (see Dockerfile).
  output: "standalone",
  // Complaint photos are compressed on the phone (≤1600px JPEG) but allow headroom for multipart overhead.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  outputFileTracingRoot: monorepoRoot,
  // The report picture reads its fonts from disk (assets/fonts); tell the bundler to ship them with that route.
  outputFileTracingIncludes: { "/reports/[month]/image": ["./assets/fonts/**"] },
  turbopack: {
    root: monorepoRoot,
  },
  poweredByHeader: false,
  // Landing-page photos (components/marketing/photos.ts) are optimised by next/image and served from
  // our own origin, so the CSP's img-src can stay 'self'.
  images: {
    remotePatterns: [{ protocol: "https", hostname: "images.unsplash.com", pathname: "/photo-**" }],
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    const headers = securityHeaders({
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      dev: process.env.NODE_ENV === "development",
    });
    return [
      { source: "/(.*)", headers },
      { source: "/j/:token*", headers: JOB_LINK_HEADERS },
    ];
  },
};

export default nextConfig;
