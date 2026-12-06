import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AUTH_COOKIE_NAME,
  getActiveUser,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { DEMO_USERS, UserRole } from "@/lib/types";

const sessionSchema = z.object({
  userId: z.string().min(1),
});

export async function GET() {
  const user = await getActiveUser();
  if (user.isAuthenticatedUser && user.organizationId && user.organizationId !== "org-acme") {
    const orgUsers = await prisma.user.findMany({
      where: { organizationId: user.organizationId },
      select: { id: true, name: true, email: true, role: true, organizationId: true },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({
      user,
      availableUsers: orgUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role as UserRole,
        organizationId: u.organizationId,
        organizationName: user.organizationName,
        isAuthenticatedUser: true,
      })),
    });
  }

  return NextResponse.json({ user, availableUsers: DEMO_USERS });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = sessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user selection" }, { status: 400 });
  }

  const demoFound = DEMO_USERS.find((u) => u.id === parsed.data.userId);
  if (demoFound) {
    const response = NextResponse.json({ user: demoFound });
    response.cookies.delete(AUTH_COOKIE_NAME);
    response.cookies.set(SESSION_COOKIE_NAME, demoFound.id, {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  }

  return NextResponse.json({ error: "Unknown demo user" }, { status: 404 });
}
