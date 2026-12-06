import { NextResponse } from "next/server";

/** Returns a standardized JSON error response with the given HTTP status. */
export function jsonError(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

/** Returns a standard 401 authentication-required error response. */
export function authRequiredResponse(): NextResponse {
  return jsonError("Authentication required", 401);
}

/** Returns a standard 403 forbidden error response. */
export function forbiddenResponse(message = "Forbidden"): NextResponse {
  return jsonError(message, 403);
}

/** Returns a standard 429 rate-limit exceeded error response with Retry-After header. */
export function rateLimitedResponse(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { error: "Too many requests. Please slow down and try again shortly." },
    {
      status: 429,
      headers: { "Retry-After": String(Math.max(1, retryAfterSec)) },
    }
  );
}
