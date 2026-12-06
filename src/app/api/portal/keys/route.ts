import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canManagePolicies, getActiveUser } from "@/lib/auth";
import { apiKeyCreateSchema } from "@/lib/schemas";
import { generateRawApiKey } from "@/lib/services/saas-gateway";

export async function POST(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!canManagePolicies(user.role)) {
      return NextResponse.json(
        { error: "Only Admin users can generate API keys." },
        { status: 403 }
      );
    }

    const orgId = user.organizationId;
    const body = await request.json().catch(() => null);
    const parsed = apiKeyCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid API key request" },
        { status: 400 }
      );
    }

    const pair = generateRawApiKey();
    const created = await prisma.apiKey.create({
      data: {
        organizationId: orgId,
        name: parsed.data.name.trim(),
        keyPrefix: pair.keyPrefix,
        keyHash: pair.keyHash,
        allowedModulesJson: JSON.stringify(parsed.data.allowedModules),
        status: "ACTIVE",
      },
    });

    return NextResponse.json(
      {
        apiKey: {
          id: created.id,
          name: created.name,
          keyPrefix: created.keyPrefix,
          allowedModules: parsed.data.allowedModules,
          status: created.status,
          createdAt: created.createdAt,
        },
        rawKey: pair.rawKey,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/portal/keys error:", err);
    return NextResponse.json(
      { error: "Failed to generate API key" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!canManagePolicies(user.role)) {
      return NextResponse.json(
        { error: "Only Admin users can revoke API keys." },
        { status: 403 }
      );
    }

    const orgId = user.organizationId;
    const { searchParams } = new URL(request.url);
    const keyId = searchParams.get("keyId");
    if (!keyId) {
      return NextResponse.json({ error: "Missing keyId" }, { status: 400 });
    }

    const existing = await prisma.apiKey.findFirst({
      where: { id: keyId, organizationId: orgId },
    });
    if (!existing) {
      return NextResponse.json({ error: "API key not found" }, { status: 404 });
    }

    await prisma.apiKey.update({
      where: { id: keyId },
      data: { status: "REVOKED", revokedAt: new Date() },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/portal/keys error:", err);
    return NextResponse.json(
      { error: "Failed to revoke API key" },
      { status: 500 }
    );
  }
}
