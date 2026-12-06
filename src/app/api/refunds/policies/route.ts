import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canManagePolicies, getActiveUser } from "@/lib/auth";
import { refundPolicyUpdateSchema } from "@/lib/schemas";

export async function GET() {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const org = await prisma.organization.findUnique({
      where: { id: user.organizationId },
      include: { refundPolicy: true },
    });

    if (!org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const policy =
      org.refundPolicy ??
      (await prisma.refundPolicy.create({ data: { organizationId: org.id } }));

    return NextResponse.json({
      organizationName: org.name,
      policy,
    });
  } catch (err) {
    console.error("GET /api/refunds/policies error:", err);
    return NextResponse.json(
      { error: "Failed to load refund policies" },
      { status: 500 }
    );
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
        { error: "Only Admins can modify refund policies." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = refundPolicyUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid refund policy settings", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const org = user.organizationId
      ? await prisma.organization.findUnique({ where: { id: user.organizationId } })
      : await prisma.organization.findFirst();
    if (!org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const updated = await prisma.refundPolicy.upsert({
      where: { organizationId: org.id },
      update: parsed.data,
      create: {
        organizationId: org.id,
        ...parsed.data,
      },
    });

    return NextResponse.json({
      policy: updated,
      message: "Refund Guard policy settings saved successfully.",
    });
  } catch (err) {
    console.error("PATCH /api/refunds/policies error:", err);
    return NextResponse.json(
      { error: "Failed to update refund policies" },
      { status: 500 }
    );
  }
}
