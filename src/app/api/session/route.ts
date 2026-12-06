import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { UserRole } from "@/lib/types";

export async function GET() {
  const user = await getActiveUser();
  if (!user) {
    return NextResponse.json({ user: null, availableUsers: [] });
  }

  if (process.env.DATABASE_URL && user.organizationId) {
    try {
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
    } catch {
      // fall through
    }
  }

  return NextResponse.json({ user, availableUsers: [user] });
}
