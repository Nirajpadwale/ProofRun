import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getInvoiceAuditTrail } from "@/lib/services/audit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ invoiceId: string }> }
) {
  try {
    const { invoiceId } = await context.params;
    const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
      select: {
        id: true,
        invoiceNumber: true,
        vendorNameRaw: true,
        totalAmount: true,
        currency: true,
        status: true,
        riskScore: true,
        riskLevel: true,
        uploadedAt: true,
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const events = await getInvoiceAuditTrail(invoiceId);
    return NextResponse.json({ invoice, events });
  } catch (err) {
    console.error("GET /api/audit/[invoiceId] error:", err);
    return NextResponse.json(
      { error: "Failed to load audit trail" },
      { status: 500 }
    );
  }
}
