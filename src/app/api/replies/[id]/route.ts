import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const reply = await prisma.customerReply.findUnique({
      where: { id },
      include: {
        customerMessage: true,
        customer: true,
        order: {
          include: {
            refundRequests: {
              orderBy: { createdAt: "desc" },
              take: 3,
            },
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

    if (!reply) {
      return NextResponse.json({ error: "Customer reply not found" }, { status: 404 });
    }

    return NextResponse.json({ reply });
  } catch (err) {
    console.error("GET /api/replies/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load customer reply details" },
      { status: 500 }
    );
  }
}
