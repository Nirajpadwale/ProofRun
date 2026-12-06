import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canManagePolicies, getActiveUser, hashPassword } from "@/lib/auth";
import { teamMemberCreateSchema } from "@/lib/schemas";

export async function POST(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!canManagePolicies(user.role)) {
      return NextResponse.json(
        { error: "Only Admin users can add company authorities." },
        { status: 403 }
      );
    }

    const orgId = user.organizationId;
    const body = await request.json().catch(() => null);
    const parsed = teamMemberCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid team member payload" },
        { status: 400 }
      );
    }

    const emailNormalized = parsed.data.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({
      where: { email: emailNormalized },
    });
    if (existing) {
      return NextResponse.json(
        { error: "A user with this email already exists." },
        { status: 409 }
      );
    }

    const created = await prisma.user.create({
      data: {
        organizationId: orgId,
        name: parsed.data.name.trim(),
        email: emailNormalized,
        passwordHash: hashPassword(parsed.data.password),
        role: parsed.data.role,
        isDemoUser: false,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ member: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/portal/team error:", err);
    return NextResponse.json(
      { error: "Failed to create authority account" },
      { status: 500 }
    );
  }
}
