import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { getCachedOrCompute } from "@/lib/cache";
import { prisma } from "@/lib/db";

export async function GET() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      {
        error:
          "Backend database is not connected on this frontend host. Set BACKEND_URL to your Render service URL in Vercel Environment Variables and redeploy.",
      },
      { status: 503 }
    );
  }

  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const orgFilter = { organizationId: user.organizationId };

    const payload = await getCachedOrCompute(
      `dashboard:${user.organizationId}:invoices`,
      async () => {
        const [invoices, recentEvents] = await Promise.all([
          prisma.invoice.findMany({
            where: orgFilter,
            select: {
              id: true,
              status: true,
              totalAmount: true,
              uploadedAt: true,
              reviewedAt: true,
            },
          }),
          prisma.auditEvent.findMany({
            where: orgFilter ? { invoice: orgFilter } : undefined,
            take: 14,
            orderBy: { createdAt: "desc" },
            include: {
              invoice: {
                select: {
                  id: true,
                  invoiceNumber: true,
                  vendorNameRaw: true,
                  status: true,
                  totalAmount: true,
                },
              },
            },
          }),
        ]);

        const totalProcessed = invoices.length;
        const autoApproved = invoices.filter((i) => i.status === "AUTO_APPROVED").length;
        const pendingReview = invoices.filter(
          (i) => i.status === "NEEDS_REVIEW" || i.status === "CORRECTION_REQUESTED"
        ).length;
        const blocked = invoices.filter((i) => i.status === "BLOCKED").length;
        const approvedByHuman = invoices.filter((i) => i.status === "APPROVED").length;
        const rejected = invoices.filter((i) => i.status === "REJECTED").length;
        const escalated = invoices.filter((i) => i.status === "ESCALATED").length;

        const errorsPreventedAmount = invoices
          .filter((i) =>
            ["BLOCKED", "REJECTED", "CORRECTION_REQUESTED"].includes(i.status)
          )
          .reduce((acc, i) => acc + i.totalAmount, 0);

        const reviewedInvoices = invoices.filter((i) => i.reviewedAt !== null);
        let avgReviewTimeMinutes = 14;
        if (reviewedInvoices.length > 0) {
          const totalMins = reviewedInvoices.reduce((acc, i) => {
            const diffMs = Math.max(
              60000,
              (i.reviewedAt?.getTime() ?? i.uploadedAt.getTime()) - i.uploadedAt.getTime()
            );
            return acc + diffMs / 60000;
          }, 0);
          avgReviewTimeMinutes = Math.max(1, Math.round(totalMins / reviewedInvoices.length));
        }

        const outcomeChartData = [
          { name: "Auto-approved", value: autoApproved, color: "#16A34A" },
          { name: "Needs review", value: pendingReview, color: "#F59E0B" },
          { name: "Blocked", value: blocked, color: "#DC2626" },
          { name: "Approved", value: approvedByHuman, color: "#2563EB" },
          { name: "Escalated", value: escalated, color: "#7C3AED" },
          { name: "Rejected", value: rejected, color: "#64748B" },
        ].filter((d) => d.value > 0);

        return {
          kpis: {
            totalProcessed,
            autoApproved,
            pendingReview,
            blocked,
            approvedByHuman,
            rejected,
            escalated,
            errorsPreventedAmount,
            avgReviewTimeMinutes,
          },
          outcomeChartData,
          recentActivity: recentEvents.map((ev) => ({
            id: ev.id,
            invoiceId: ev.invoiceId,
            invoiceNumber: ev.invoice?.invoiceNumber ?? "N/A",
            vendorName: ev.invoice?.vendorNameRaw ?? "Unknown Vendor",
            invoiceStatus: ev.invoice?.status ?? "NEEDS_REVIEW",
            totalAmount: ev.invoice?.totalAmount ?? 0,
            actorType: ev.actorType,
            actorName: ev.actorName,
            action: ev.action,
            result: ev.result,
            evidenceReference: ev.evidenceReference,
            createdAt: ev.createdAt,
          })),
        };
      }
    );

    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/dashboard/stats error:", err);
    return NextResponse.json(
      { error: "Failed to load dashboard stats" },
      { status: 500 }
    );
  }
}
