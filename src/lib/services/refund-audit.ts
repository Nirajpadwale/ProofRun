import { clearCache } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { ActorType } from "@/lib/types";

export async function logRefundAuditEvent(params: {
  refundRequestId: string;
  actorType: ActorType;
  actorName: string;
  action: string;
  result: string;
  evidenceReference?: string;
  details?: Record<string, unknown>;
}) {
  clearCache();
  return prisma.refundAuditEvent.create({
    data: {
      refundRequestId: params.refundRequestId,
      actorType: params.actorType,
      actorName: params.actorName,
      action: params.action,
      result: params.result,
      evidenceReference: params.evidenceReference ?? "",
      detailsJson: JSON.stringify(params.details ?? {}),
    },
  });
}

export async function getRefundAuditTrail(refundRequestId: string) {
  return prisma.refundAuditEvent.findMany({
    where: { refundRequestId },
    orderBy: { createdAt: "asc" },
  });
}
