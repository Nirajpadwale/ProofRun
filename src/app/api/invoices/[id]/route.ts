import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        vendor: true,
        purchaseOrder: true,
        lineItems: true,
        extractedClaims: { orderBy: { createdAt: "asc" } },
        evidenceLinks: { orderBy: { createdAt: "asc" } },
        validationResults: { orderBy: { createdAt: "asc" } },
        riskAssessment: true,
        approvalRequests: { orderBy: { createdAt: "desc" } },
        approvals: {
          include: { reviewer: true },
          orderBy: { createdAt: "desc" },
        },
        workflowRuns: { orderBy: { startedAt: "desc" }, take: 1 },
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    return NextResponse.json({ invoice });
  } catch (err) {
    console.error("GET /api/invoices/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to fetch invoice details" },
      { status: 500 }
    );
  }
}
