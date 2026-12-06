import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canManagePolicies, getActiveUser } from "@/lib/auth";
import { MODULE_PRICING_CATALOG } from "@/lib/types";

const portalPatchSchema = z.object({
  webhookUrl: z.string().trim().max(500).optional(),
  websiteUrl: z.string().trim().max(500).optional(),
  topUpAmountInr: z.number().finite().positive().max(1_000_000).optional(),
  toggleModule: z
    .object({
      moduleKey: z.string().min(1),
      enabled: z.boolean(),
    })
    .optional(),
});

export async function GET() {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const orgId = user.organizationId;

    const [org, modules, apiKeys, teamMembers, usageLogs, externalRequests, webhookDeliveries] =
      await Promise.all([
        prisma.organization.findUnique({ where: { id: orgId } }),
        prisma.organizationModule.findMany({ where: { organizationId: orgId } }),
        prisma.apiKey.findMany({
          where: { organizationId: orgId },
          orderBy: { createdAt: "desc" },
        }),
        prisma.user.findMany({
          where: { organizationId: orgId },
          select: { id: true, name: true, email: true, role: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        }),
        prisma.usageChargeLog.findMany({
          where: { organizationId: orgId },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
        prisma.externalVerificationRequest.findMany({
          where: { organizationId: orgId },
          orderBy: { createdAt: "desc" },
          take: 25,
        }),
        prisma.webhookDelivery.findMany({
          where: { organizationId: orgId },
          orderBy: { createdAt: "desc" },
          take: 25,
        }),
      ]);

    if (!org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const mergedModules = MODULE_PRICING_CATALOG.map((catalog) => {
      const sub = modules.find((m) => m.moduleKey === catalog.key);
      return {
        ...catalog,
        enabled: sub ? sub.enabled : org.isDemo,
        pricePerCallInr: sub?.pricePerCallInr ?? catalog.pricePerCallInr,
      };
    });

    return NextResponse.json({
      organization: {
        id: org.id,
        name: org.name,
        gstNumber: org.gstNumber,
        industry: org.industry,
        websiteUrl: org.websiteUrl,
        webhookUrl: org.webhookUrl,
        webhookSecret: org.webhookSecret,
        walletBalance: org.walletBalance,
        monthlySpend: org.monthlySpend,
        isDemo: org.isDemo,
      },
      modules: mergedModules,
      apiKeys: apiKeys.map((k) => ({
        id: k.id,
        name: k.name,
        keyPrefix: k.keyPrefix,
        allowedModules: JSON.parse(k.allowedModulesJson || "[]"),
        status: k.status,
        totalCalls: k.totalCalls,
        lastUsedAt: k.lastUsedAt,
        createdAt: k.createdAt,
      })),
      teamMembers,
      usageLogs,
      externalRequests,
      webhookDeliveries,
    });
  } catch (err) {
    console.error("GET /api/portal error:", err);
    return NextResponse.json(
      { error: "Failed to load API & Billing portal data" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!canManagePolicies(user.role)) {
      return NextResponse.json(
        { error: "Only Admin role can modify modules, webhooks, or billing settings." },
        { status: 403 }
      );
    }

    const orgId = user.organizationId;
    const rawBody = await request.json().catch(() => ({}));
    const parsed = portalPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid organization update payload" },
        { status: 400 }
      );
    }
    const body = parsed.data;

    if (body.toggleModule) {
      const catalog = MODULE_PRICING_CATALOG.find(
        (m) => m.key === body.toggleModule!.moduleKey
      );
      if (!catalog) {
        return NextResponse.json({ error: "Unknown module key" }, { status: 400 });
      }
      await prisma.organizationModule.upsert({
        where: {
          organizationId_moduleKey: {
            organizationId: orgId,
            moduleKey: catalog.key,
          },
        },
        update: { enabled: Boolean(body.toggleModule.enabled) },
        create: {
          organizationId: orgId,
          moduleKey: catalog.key,
          enabled: Boolean(body.toggleModule.enabled),
          pricePerCallInr: catalog.pricePerCallInr,
        },
      });
    }

    const orgUpdate: Record<string, unknown> = {};
    if (typeof body.webhookUrl === "string") orgUpdate.webhookUrl = body.webhookUrl.trim();
    if (typeof body.websiteUrl === "string") orgUpdate.websiteUrl = body.websiteUrl.trim();
    if (
      typeof body.topUpAmountInr === "number" &&
      Number.isFinite(body.topUpAmountInr) &&
      body.topUpAmountInr > 0
    ) {
      orgUpdate.walletBalance = { increment: body.topUpAmountInr };
    }

    if (Object.keys(orgUpdate).length > 0) {
      await prisma.organization.update({
        where: { id: orgId },
        data: orgUpdate,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PATCH /api/portal error:", err);
    return NextResponse.json(
      { error: "Failed to update organization settings" },
      { status: 500 }
    );
  }
}
