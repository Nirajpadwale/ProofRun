import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/auth";
import { DEMO_USERS } from "@/lib/types";

export async function POST() {
  const response = NextResponse.json({
    ok: true,
    user: DEMO_USERS[0],
  });
  response.cookies.delete(AUTH_COOKIE_NAME);
  response.cookies.set(SESSION_COOKIE_NAME, DEMO_USERS[0].id, {
    path: "/",
    httpOnly: false,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}
