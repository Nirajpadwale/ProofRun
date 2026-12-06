import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canManagePolicies, getActiveUser } from "@/lib/auth";
import { policyUpdateSchema } from "@/lib/schemas";

export async function GET() {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const org = await prisma.organization.findUnique({
      where: { id: user.organizationId },
      include: { policy: true },
    });

    if (!org || !org.policy) {
      return NextResponse.json({ error: "Policy not found" }, { status: 404 });
    }

    return NextResponse.json({
      organizationName: org.name,
      policy: {
        ...org.policy,
        approvalRoles: JSON.parse(org.policy.approvalRolesJson),
      },
    });
  } catch (err) {
    console.error("GET /api/policies error:", err);
    return NextResponse.json(
      { error: "Failed to load policies" },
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
        { error: "Only Admins can modify verification policies." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = policyUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid policy settings", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const org = user.organizationId
      ? await prisma.organization.findUnique({ where: { id: user.organizationId } })
      : await prisma.organization.findFirst();
    if (!org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const updated = await prisma.policy.update({
      where: { organizationId: org.id },
      data: {
        maxAutoApprovalAmount: parsed.data.maxAutoApprovalAmount,
        humanApprovalThreshold: parsed.data.humanApprovalThreshold,
        blockDuplicateInvoices: parsed.data.blockDuplicateInvoices,
        blockChangedBankAccounts: parsed.data.blockChangedBankAccounts,
        requirePoMatching: parsed.data.requirePoMatching,
        requireGstValidation: parsed.data.requireGstValidation,
        approvalRolesJson: JSON.stringify(parsed.data.approvalRoles),
      },
    });

    return NextResponse.json({
      policy: {
        ...updated,
        approvalRoles: parsed.data.approvalRoles,
      },
      message: "Policy settings saved successfully.",
    });
  } catch (err) {
    console.error("PATCH /api/policies error:", err);
    return NextResponse.json(
      { error: "Failed to update policies" },
      { status: 500 }
    );
  }
}
