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

    const dbWhereMap: Record<string, Record<string, unknown>> = {
      all: { organizationId: user.organizationId },
      needs_review: {
        organizationId: user.organizationId,
        status: { in: ["NEEDS_REVIEW", "CORRECTION_REQUESTED", "ESCALATED"] },
      },
      blocked: { organizationId: user.organizationId, status: "BLOCKED" },
      auto_approved: { organizationId: user.organizationId, status: "AUTO_APPROVED" },
      high_risk: {
        organizationId: user.organizationId,
        riskLevel: { in: ["HIGH", "CRITICAL"] },
      },
    };
    const dbWhere = !search ? dbWhereMap[filter] : undefined;

    const [invoices, dbTotal] = dbWhere
      ? await Promise.all([
          prisma.invoice.findMany({
            where: dbWhere,
            include: {
              vendor: true,
              purchaseOrder: true,
              validationResults: true,
            },
            orderBy: { uploadedAt: "desc" },
            skip: (page - 1) * limit,
            take: limit,
          }),
          prisma.invoice.count({ where: dbWhere }),
        ])
      : [
          await prisma.invoice.findMany({
            where: { organizationId: user.organizationId },
            include: {
              vendor: true,
              purchaseOrder: true,
              validationResults: true,
            },
            orderBy: { uploadedAt: "desc" },
          }),
          0,
        ];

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

    if (dbWhere) {
      const totalPages = Math.max(1, Math.ceil(dbTotal / limit));
      return NextResponse.json({
        invoices: enriched,
        pagination: { page: Math.min(page, totalPages), limit, total: dbTotal, totalPages },
      });
    }

    const filtered = enriched.filter((item) => {
      if (search) {
        const hay = `${item.invoiceNumber} ${item.vendorName} ${item.poNumber}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }

      switch (filter) {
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
    return NextResponse.json({ error: "Failed to fetch invoices" }, { status: 500 });
  }
}
