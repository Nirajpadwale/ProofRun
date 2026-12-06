import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  AUTH_COOKIE_NAME,
  hashPassword,
  SESSION_COOKIE_NAME,
  signAuthCookie,
} from "@/lib/auth";
import { companyRegisterSchema } from "@/lib/schemas";
import {
  generateRawApiKey,
  provisionTenantStarterData,
} from "@/lib/services/saas-gateway";
import { WorkflowType } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = companyRegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details" },
        { status: 400 }
      );
    }

    const emailNormalized = parsed.data.email.trim().toLowerCase();
    const existingUser = await prisma.user.findUnique({
      where: { email: emailNormalized },
    });
    if (existingUser) {
      return NextResponse.json(
        { error: "An account with this work email already exists. Please log in instead." },
        { status: 409 }
      );
    }

    const org = await prisma.organization.create({
      data: {
        name: parsed.data.companyName.trim(),
        gstNumber: parsed.data.gstNumber.trim() || "27AAACB1234F1Z5",
        currency: "INR",
        industry: parsed.data.industry.trim() || "Enterprise",
        websiteUrl: parsed.data.websiteUrl.trim(),
        webhookUrl:
          parsed.data.webhookUrl.trim() || "/api/v1/simulator/callback",
        webhookSecret: `whsec_${crypto.randomBytes(12).toString("hex")}`,
        walletBalance: 1000,
        monthlySpend: 0,
        isDemo: false,
      },
    });

    const user = await prisma.user.create({
      data: {
        organizationId: org.id,
        name: parsed.data.adminName.trim(),
        email: emailNormalized,
        passwordHash: hashPassword(parsed.data.password),
        role: "ADMIN",
        isDemoUser: false,
      },
    });

    await provisionTenantStarterData({
      organizationId: org.id,
      selectedModules: parsed.data.modules as WorkflowType[],
      adminName: user.name,
      adminEmail: user.email,
      preloadSampleData: parsed.data.preloadSampleData,
    });

    const keyPair = generateRawApiKey();
    await prisma.apiKey.create({
      data: {
        organizationId: org.id,
        name: `${org.name} Default API Key`,
        keyPrefix: keyPair.keyPrefix,
        keyHash: keyPair.keyHash,
        allowedModulesJson: JSON.stringify(parsed.data.modules),
        status: "ACTIVE",
      },
    });

    const response = NextResponse.json(
      {
        organization: {
          id: org.id,
          name: org.name,
          webhookUrl: org.webhookUrl,
          walletBalance: org.walletBalance,
        },
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          organizationId: org.id,
          organizationName: org.name,
          isAuthenticatedUser: true,
        },
        apiKey: keyPair.rawKey,
      },
      { status: 201 }
    );

    response.cookies.delete(SESSION_COOKIE_NAME);
    response.cookies.set(AUTH_COOKIE_NAME, signAuthCookie(user.id), {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err) {
    console.error("POST /api/auth/register error:", err);
    return NextResponse.json(
      { error: "Failed to register company account." },
      { status: 500 }
    );
  }
}
