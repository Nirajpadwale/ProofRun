import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const crmUpdate = await prisma.crmUpdateRequest.findUnique({
      where: { id },
      include: {
        account: true,
        contact: true,
        deal: {
          include: {
            account: true,
            primaryContact: true,
            ownerEmployee: true,
          },
        },
        claims: true,
        evidences: true,
        validationResults: true,
        riskAssessment: true,
        approvals: {
          include: { reviewer: true },
          orderBy: { createdAt: "desc" },
        },
        auditEvents: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!crmUpdate) {
      return NextResponse.json(
        { error: "CRM update request not found" },
        { status: 404 }
      );
    }

    const employees = await prisma.crmEmployee.findMany({
      where: { organizationId: crmUpdate.organizationId, status: "ACTIVE" },
      select: { id: true, name: true, roleTitle: true },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ crmUpdate, employees });
  } catch (err) {
    console.error("GET /api/crm/updates/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to fetch CRM update details" },
      { status: 500 }
    );
  }
}
