import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { paginateItems, parsePaginationParams } from "@/lib/shared/pagination";

export async function GET(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const filter = (searchParams.get("filter") || "all").toLowerCase();
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const { page, limit } = parsePaginationParams(searchParams);

    const invoices = await prisma.invoice.findMany({
      where: { organizationId: user.organizationId },
      include: {
        vendor: true,
        purchaseOrder: true,
        validationResults: true,
      },
      orderBy: { uploadedAt: "desc" },
    });

    const enriched = invoices.map((inv) => {
      const failedChecks = inv.validationResults.filter((v) => v.status === "FAILED");
      const hasDuplicateRisk = failedChecks.some((v) => v.ruleCode === "DUP_INVOICE");
      const hasBankRisk = failedChecks.some((v) => v.ruleCode === "BANK_ACCOUNT");

      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        vendorName: inv.vendor?.name ?? inv.vendorNameRaw,
        totalAmount: inv.totalAmount,
        currency: inv.currency,
        poNumber: inv.purchaseOrder?.poNumber ?? inv.poNumberRaw,
        riskScore: inv.riskScore,
        riskLevel: inv.riskLevel,
        status: inv.status,
        failedCount: failedChecks.length,
        hasDuplicateRisk,
        hasBankRisk,
        isHistorical: inv.isHistorical,
        uploadedAt: inv.uploadedAt,
      };
    });

    const filtered = enriched.filter((item) => {
      if (search) {
        const hay = `${item.invoiceNumber} ${item.vendorName} ${item.poNumber}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }

      switch (filter) {
        case "needs_review":
          return item.status === "NEEDS_REVIEW" || item.status === "CORRECTION_REQUESTED" || item.status === "ESCALATED";
        case "blocked":
          return item.status === "BLOCKED";
        case "auto_approved":
          return item.status === "AUTO_APPROVED";
        case "high_risk":
          return item.riskLevel === "HIGH" || item.riskLevel === "CRITICAL";
        case "duplicate_risk":
          return item.hasDuplicateRisk;
        case "bank_risk":
          return item.hasBankRisk;
        default:
          return true;
      }
    });

    const paginated = paginateItems(filtered, page, limit);
    return NextResponse.json({
      invoices: paginated.items,
      pagination: paginated.pagination,
    });
  } catch (err) {
    console.error("GET /api/invoices error:", err);
    return NextResponse.json(
      { error: "Failed to fetch invoices" },
      { status: 500 }
    );
  }
}
