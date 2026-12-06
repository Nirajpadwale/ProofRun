import { clearCache } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { ActorType } from "@/lib/types";

export async function logReplyAuditEvent(params: {
  customerReplyId: string;
  actorType: ActorType;
  actorName: string;
  action: string;
  result: string;
  evidenceReference?: string;
  details?: Record<string, unknown>;
}) {
  clearCache();
  return prisma.replyAuditEvent.create({
    data: {
      customerReplyId: params.customerReplyId,
      actorType: params.actorType,
      actorName: params.actorName,
      action: params.action,
      result: params.result,
      evidenceReference: params.evidenceReference ?? "",
      detailsJson: JSON.stringify(params.details ?? {}),
    },
  });
}

export async function getReplyAuditTrail(customerReplyId: string) {
  return prisma.replyAuditEvent.findMany({
    where: { customerReplyId },
    orderBy: { createdAt: "asc" },
  });
}
