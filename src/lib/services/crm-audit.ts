import { clearCache } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { ActorType } from "@/lib/types";

export async function logCrmAuditEvent(params: {
  crmUpdateRequestId: string;
  actorType: ActorType;
  actorName: string;
  action: string;
  result: string;
  evidenceReference?: string;
  details?: Record<string, unknown>;
}) {
  clearCache();
  return prisma.crmUpdateAuditEvent.create({
    data: {
      crmUpdateRequestId: params.crmUpdateRequestId,
      actorType: params.actorType,
      actorName: params.actorName,
      action: params.action,
      result: params.result,
      evidenceReference: params.evidenceReference ?? "",
      detailsJson: JSON.stringify(params.details ?? {}),
    },
  });
}

export async function getCrmAuditTrail(crmUpdateRequestId: string) {
  return prisma.crmUpdateAuditEvent.findMany({
    where: { crmUpdateRequestId },
    orderBy: { createdAt: "asc" },
  });
}
