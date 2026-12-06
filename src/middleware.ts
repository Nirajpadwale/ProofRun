import { NextRequest, NextResponse } from "next/server";

function getBackendUrl(): string {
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

export function middleware(request: NextRequest) {
  const backendUrl = getBackendUrl();
  if (!backendUrl) {
    return NextResponse.next();
  }

  try {
    const target = new URL(
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
      backendUrl
    );
    if (target.host !== request.nextUrl.host) {
      return NextResponse.rewrite(target);
    }
  } catch {
    // Ignore malformed BACKEND_URL and allow normal route handling
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
