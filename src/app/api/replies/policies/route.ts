import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canManagePolicies, getActiveUser } from "@/lib/auth";
import { replyPolicyUpdateSchema } from "@/lib/schemas";
import { getOrCreateDefaultReplyPolicy } from "@/lib/services/reply-pipeline";

export async function GET() {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const org = await prisma.organization.findUnique({ where: { id: user.organizationId } });
    if (!org) {
      return NextResponse.json({ error: "No organization configured" }, { status: 404 });
    }
    const policy = await getOrCreateDefaultReplyPolicy(org.id);
    return NextResponse.json({ policy });
  } catch (err) {
    console.error("GET /api/replies/policies error:", err);
    return NextResponse.json({ error: "Failed to load reply policies" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!canManagePolicies(user.role)) {
      return NextResponse.json(
        { error: "Only Admin role can modify Customer Reply Guard policy settings." },
        { status: 403 }
      );
    }

    const org = await prisma.organization.findUnique({ where: { id: user.organizationId } });
    if (!org) {
      return NextResponse.json({ error: "No organization configured" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = replyPolicyUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid policy values" },
        { status: 400 }
      );
    }

    const policy = await prisma.replyPolicy.upsert({
      where: { organizationId: org.id },
      update: parsed.data,
      create: {
        organizationId: org.id,
        ...parsed.data,
      },
    });

    return NextResponse.json({ policy });
  } catch (err) {
    console.error("PATCH /api/replies/policies error:", err);
    return NextResponse.json(
      { error: "Failed to update Customer Reply Guard policy settings" },
      { status: 500 }
    );
  }
}
