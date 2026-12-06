import type { NextConfig } from "next";

function resolveBackendUrl(): string {
  const raw = (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (!raw) return "";
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse"],
  async rewrites() {
    const backendUrl = resolveBackendUrl();

    if (!backendUrl) {
      return {
        beforeFiles: [],
        afterFiles: [],
        fallback: [],
      };
    }

    // Must use beforeFiles so /api/* proxies to Render BEFORE local Vercel src/app/api/* routes match
    return {
      beforeFiles: [
        {
          source: "/api/:path*",
          destination: `${backendUrl}/api/:path*`,
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
