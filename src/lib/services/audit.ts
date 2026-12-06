import { clearCache } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { ActorType } from "@/lib/types";

/**
 * Appends an immutable invoice audit trail event and invalidates org dashboard cache.
 */
export async function logAuditEvent(params: {
  invoiceId: string;
  actorType: ActorType;
  actorName: string;
  action: string;
  result: string;
  evidenceReference?: string;
  details?: Record<string, unknown>;
}) {
  clearCache();
  return prisma.auditEvent.create({
    data: {
      invoiceId: params.invoiceId,
      actorType: params.actorType,
      actorName: params.actorName,
      action: params.action,
      result: params.result,
      evidenceReference: params.evidenceReference ?? "",
      detailsJson: JSON.stringify(params.details ?? {}),
    },
  });
}

export async function getInvoiceAuditTrail(invoiceId: string) {
  return prisma.auditEvent.findMany({
    where: { invoiceId },
    orderBy: { createdAt: "asc" },
  });
}
