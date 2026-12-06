import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  AUTH_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  signAuthCookie,
  verifyPassword,
} from "@/lib/auth";
import { companyLoginSchema } from "@/lib/schemas";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = companyLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials" },
        { status: 400 }
      );
    }

    const emailNormalized = parsed.data.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: emailNormalized },
      include: { organization: { select: { id: true, name: true } } },
    });

    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const response = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
        organizationName: user.organization?.name || "ProofRun Organization",
        isAuthenticatedUser: true,
      },
    });

    response.cookies.delete(SESSION_COOKIE_NAME);
    response.cookies.set(AUTH_COOKIE_NAME, signAuthCookie(user.id), {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json(
      { error: "Failed to sign in." },
      { status: 500 }
    );
  }
}
