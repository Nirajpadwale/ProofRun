import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canManagePolicies, getActiveUser } from "@/lib/auth";
import { crmPolicyUpdateSchema } from "@/lib/schemas";
import { getOrCreateDefaultCrmPolicy } from "@/lib/services/crm-pipeline";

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
    const policy = await getOrCreateDefaultCrmPolicy(org.id);
    return NextResponse.json({ policy });
  } catch (err) {
    console.error("GET /api/crm/policies error:", err);
    return NextResponse.json({ error: "Failed to load CRM policies" }, { status: 500 });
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
        { error: "Only Admin role can modify CRM Update Guard policy settings." },
        { status: 403 }
      );
    }

    const org = await prisma.organization.findUnique({ where: { id: user.organizationId } });
    if (!org) {
      return NextResponse.json({ error: "No organization configured" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = crmPolicyUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid CRM policy values" },
        { status: 400 }
      );
    }

    const policy = await prisma.crmPolicy.upsert({
      where: { organizationId: org.id },
      update: parsed.data,
      create: {
        organizationId: org.id,
        ...parsed.data,
      },
    });

    return NextResponse.json({ policy });
  } catch (err) {
    console.error("PATCH /api/crm/policies error:", err);
    return NextResponse.json(
      { error: "Failed to update CRM Guard policy settings" },
      { status: 500 }
    );
  }
}
