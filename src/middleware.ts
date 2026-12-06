import { NextRequest, NextResponse } from "next/server";

const AUTH_COOKIE_NAME = "proofrun_auth_session";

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
  const { pathname, search } = request.nextUrl;

  // 1. Proxy all /api/* traffic to Render when BACKEND_URL is configured
  if (pathname.startsWith("/api/")) {
    const backendUrl = getBackendUrl();
    if (backendUrl) {
      try {
        const target = new URL(`${pathname}${search}`, backendUrl);
        if (target.host !== request.nextUrl.host) {
          return NextResponse.rewrite(target);
        }
      } catch {
        // Ignore malformed BACKEND_URL and continue
      }
    }
    return NextResponse.next();
  }

  // 2. Allow static assets and public auth routes
  if (
    pathname.startsWith("/_next") ||
    pathname === "/login" ||
    pathname === "/register" ||
    /\.(png|jpg|jpeg|gif|svg|ico|webp|pdf|css|js|woff2?|map)$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  // 3. Require authenticated company session
  if (!request.cookies.has(AUTH_COOKIE_NAME)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    } else {
      loginUrl.search = "";
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
