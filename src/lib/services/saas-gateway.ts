import crypto from "crypto";
import { prisma } from "@/lib/db";
import { MODULE_PRICING_CATALOG, WorkflowType } from "@/lib/types";

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey.trim()).digest("hex");
}

export function generateRawApiKey(): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const randomPart = crypto.randomBytes(18).toString("hex");
  const rawKey = `pr_live_${randomPart}`;
  return {
    rawKey,
    keyPrefix: rawKey.slice(0, 14),
    keyHash: hashApiKey(rawKey),
  };
}

export async function authenticateApiKey(
  rawKey: string | null | undefined,
  moduleKey: WorkflowType
) {
  const cleanKey = (rawKey || "").replace(/^Bearer\s+/i, "").trim();
  if (!cleanKey) {
    return {
      ok: false as const,
      status: 401,
      error: "Missing ProofRun API key. Pass x-api-key: pr_live_...",
    };
  }

  const keyHash = hashApiKey(cleanKey);
  const apiKey = await prisma.apiKey.findUnique({
    where: { keyHash },
    include: {
      organization: {
        include: {
          moduleSubscriptions: true,
        },
      },
    },
  });

  if (!apiKey || apiKey.status !== "ACTIVE") {
    return {
      ok: false as const,
      status: 401,
      error: "Invalid or revoked ProofRun API key.",
    };
  }

  let allowedModules: string[] = [];
  try {
    allowedModules = JSON.parse(apiKey.allowedModulesJson || "[]");
  } catch {
    allowedModules = [];
  }

  if (allowedModules.length > 0 && !allowedModules.includes(moduleKey)) {
    return {
      ok: false as const,
      status: 403,
      error: `This API key is not scoped for module ${moduleKey}.`,
    };
  }

  const sub = apiKey.organization.moduleSubscriptions.find(
    (m) => m.moduleKey === moduleKey
  );
  if (sub && !sub.enabled) {
    return {
      ok: false as const,
      status: 403,
      error: `Module ${moduleKey} is disabled for ${apiKey.organization.name}. Enable it in API & Billing Portal.`,
    };
  }

  const pricing = MODULE_PRICING_CATALOG.find((m) => m.key === moduleKey);
  const pricePerCallInr = sub?.pricePerCallInr ?? pricing?.pricePerCallInr ?? 5;

  return {
    ok: true as const,
    apiKey,
    organization: apiKey.organization,
    pricePerCallInr,
  };
}

export async function recordUsageCharge(params: {
  organizationId: string;
  apiKeyId?: string | null;
  moduleKey: WorkflowType;
  referenceId: string;
  actionLabel: string;
  amountInr: number;
}) {
  await Promise.all([
    prisma.usageChargeLog.create({
      data: {
        organizationId: params.organizationId,
        apiKeyId: params.apiKeyId ?? null,
        moduleKey: params.moduleKey,
        referenceId: params.referenceId,
        actionLabel: params.actionLabel,
        amountInr: params.amountInr,
        billingStatus: "CHARGED",
      },
    }),
    prisma.organization.update({
      where: { id: params.organizationId },
      data: {
        monthlySpend: { increment: params.amountInr },
        walletBalance: { decrement: params.amountInr },
      },
    }),
    params.apiKeyId
      ? prisma.apiKey.update({
          where: { id: params.apiKeyId },
          data: {
            totalCalls: { increment: 1 },
            lastUsedAt: new Date(),
          },
        })
      : Promise.resolve(),
  ]);
}

function allowExecutionForStatus(status: string): boolean {
  return ["AUTO_APPROVED", "APPROVED", "APPLIED", "SENT"].includes(status);
}

async function deliverWebhookToTarget(params: {
  organizationId: string;
  externalRequestId: string;
  targetUrl: string;
  webhookSecret: string;
  eventType: "verification.completed" | "verification.reviewed";
  payload: Record<string, unknown>;
}) {
  if (!params.targetUrl) return;

  const bodyStr = JSON.stringify({
    event: params.eventType,
    timestamp: new Date().toISOString(),
    ...params.payload,
  });

  const signature = crypto
    .createHmac("sha256", params.webhookSecret || "proofrun-webhook-secret")
    .update(bodyStr)
    .digest("hex");

  // Handle internal/local simulator targets cleanly without self-fetch deadlock
  if (
    params.targetUrl.startsWith("/api/") ||
    params.targetUrl.includes("localhost:3000/api/v1/simulator") ||
    params.targetUrl.startsWith("simulator://")
  ) {
    await prisma.webhookDelivery.create({
      data: {
        organizationId: params.organizationId,
        externalRequestId: params.externalRequestId,
        targetUrl: params.targetUrl,
        eventType: params.eventType,
        payloadJson: bodyStr,
        httpStatus: 200,
        responseSnippet: "Delivered to connected client website callback handler.",
        deliveryStatus: "DELIVERED",
      },
    });
    return;
  }

  let httpStatus = 200;
  let snippet = "Delivered";
  let deliveryStatus = "DELIVERED";

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(params.targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-ProofRun-Signature": signature,
        "X-ProofRun-Event": params.eventType,
      },
      body: bodyStr,
      signal: controller.signal,
    });
    clearTimeout(timer);
    httpStatus = res.status;
    snippet = (await res.text()).slice(0, 240);
    if (!res.ok) deliveryStatus = "FAILED";
  } catch (err) {
    httpStatus = 0;
    snippet =
      err instanceof Error ? err.message.slice(0, 200) : "Callback network unreachable";
    deliveryStatus = "FAILED";
  }

  await prisma.webhookDelivery.create({
    data: {
      organizationId: params.organizationId,
      externalRequestId: params.externalRequestId,
      targetUrl: params.targetUrl,
      eventType: params.eventType,
      payloadJson: bodyStr,
      httpStatus,
      responseSnippet: snippet,
      deliveryStatus,
    },
  });
}

export async function recordExternalRequestAndDispatch(params: {
  organizationId: string;
  apiKeyId?: string | null;
  workflowType: WorkflowType;
  entityId: string;
  externalRefId?: string;
  sourceSiteUrl?: string;
  callbackUrl?: string;
  webhookSecret?: string;
  status: string;
  decisionPayload: Record<string, unknown>;
}) {
  const allowExecution = allowExecutionForStatus(params.status);
  const now = new Date();

  const ext = await prisma.externalVerificationRequest.upsert({
    where: {
      workflowType_entityId: {
        workflowType: params.workflowType,
        entityId: params.entityId,
      },
    },
    update: {
      status: params.status,
      allowExecution,
      initialDecisionJson: JSON.stringify(params.decisionPayload),
      finalDecisionJson: allowExecution
        ? JSON.stringify(params.decisionPayload)
        : "{}",
      revertedAt: allowExecution ? now : null,
    },
    create: {
      organizationId: params.organizationId,
      apiKeyId: params.apiKeyId ?? null,
      workflowType: params.workflowType,
      entityId: params.entityId,
      externalRefId: params.externalRefId ?? "",
      sourceSiteUrl: params.sourceSiteUrl ?? "",
      callbackUrl: params.callbackUrl ?? "",
      status: params.status,
      allowExecution,
      initialDecisionJson: JSON.stringify(params.decisionPayload),
      finalDecisionJson: allowExecution
        ? JSON.stringify(params.decisionPayload)
        : "{}",
      revertedAt: allowExecution ? now : null,
    },
  });

  if (params.callbackUrl) {
    await deliverWebhookToTarget({
      organizationId: params.organizationId,
      externalRequestId: ext.id,
      targetUrl: params.callbackUrl,
      webhookSecret: params.webhookSecret ?? "",
      eventType: "verification.completed",
      payload: {
        requestId: ext.id,
        workflowType: params.workflowType,
        entityId: params.entityId,
        externalRefId: params.externalRefId ?? "",
        status: params.status,
        allowExecution,
        revertedToClient: allowExecution,
        ...params.decisionPayload,
      },
    });
  }

  return ext;
}

export async function revertExternalDecisionOnReview(params: {
  workflowType: WorkflowType;
  entityId: string;
  newStatus: string;
  reviewerName: string;
  comment?: string;
  appliedDetails?: Record<string, unknown>;
}) {
  const ext = await prisma.externalVerificationRequest.findUnique({
    where: {
      workflowType_entityId: {
        workflowType: params.workflowType,
        entityId: params.entityId,
      },
    },
    include: {
      organization: {
        select: { id: true, webhookUrl: true, webhookSecret: true },
      },
    },
  });

  if (!ext) return null;

  const allowExecution = allowExecutionForStatus(params.newStatus);
  const now = new Date();
  const finalPayload = {
    requestId: ext.id,
    workflowType: ext.workflowType,
    entityId: ext.entityId,
    externalRefId: ext.externalRefId,
    status: params.newStatus,
    allowExecution,
    revertedToClient: true,
    reviewedBy: params.reviewerName,
    reviewerComment: params.comment ?? "",
    reviewedAt: now.toISOString(),
    ...(params.appliedDetails ?? {}),
  };

  const updated = await prisma.externalVerificationRequest.update({
    where: { id: ext.id },
    data: {
      status: params.newStatus,
      allowExecution,
      finalDecisionJson: JSON.stringify(finalPayload),
      revertedAt: now,
    },
  });

  const targetUrl = ext.callbackUrl || ext.organization.webhookUrl;
  if (targetUrl) {
    await deliverWebhookToTarget({
      organizationId: ext.organizationId,
      externalRequestId: ext.id,
      targetUrl,
      webhookSecret: ext.organization.webhookSecret,
      eventType: "verification.reviewed",
      payload: finalPayload,
    });
  }

  return updated;
}

export async function provisionTenantStarterData(params: {
  organizationId: string;
  selectedModules: WorkflowType[];
  adminName: string;
  adminEmail: string;
}) {
  const { organizationId, selectedModules, adminName, adminEmail } = params;

  // 1. Subscribed modules
  await Promise.all(
    MODULE_PRICING_CATALOG.map((mod) =>
      prisma.organizationModule.upsert({
        where: {
          organizationId_moduleKey: {
            organizationId,
            moduleKey: mod.key,
          },
        },
        update: {
          enabled: selectedModules.includes(mod.key),
        },
        create: {
          organizationId,
          moduleKey: mod.key,
          enabled: selectedModules.includes(mod.key),
          pricePerCallInr: mod.pricePerCallInr,
        },
      })
    )
  );

  // 2. Default policies for all 4 modules
  await Promise.all([
    prisma.policy.upsert({
      where: { organizationId },
      update: {},
      create: { organizationId },
    }),
    prisma.refundPolicy.upsert({
      where: { organizationId },
      update: {},
      create: { organizationId },
    }),
    prisma.replyPolicy.upsert({
      where: { organizationId },
      update: {},
      create: { organizationId },
    }),
    prisma.crmPolicy.upsert({
      where: { organizationId },
      update: {},
      create: { organizationId },
    }),
  ]);

  // 3. Register the primary company admin as an active CRM owner employee
  await prisma.crmEmployee.create({
    data: {
      organizationId,
      employeeCode: "EMP-01",
      name: adminName,
      email: adminEmail,
      roleTitle: "Company Admin",
      status: "ACTIVE",
    },
  });
}
