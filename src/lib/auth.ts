import crypto from "crypto";
import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/db";
import { DEMO_USERS, DemoSessionUser, UserRole } from "@/lib/types";

export const SESSION_COOKIE_NAME = "proofrun_user_id";
export const AUTH_COOKIE_NAME = "proofrun_auth_session";

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || "proofrun-multi-tenant-session-secret-2026";
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const actual = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function signAuthCookie(userId: string): string {
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(userId)
    .digest("hex");
  return `${userId}.${sig}`;
}

export function verifyAuthCookie(token: string | undefined): string | null {
  if (!token || !token.includes(".")) return null;
  const [userId, sig] = token.split(".");
  if (!userId || !sig) return null;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(userId)
    .digest("hex");
  try {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expectedSig, "hex");
    if (a.length !== b.length) return null;
    return crypto.timingSafeEqual(a, b) ? userId : null;
  } catch {
    return null;
  }
}

export async function getActiveUser(): Promise<DemoSessionUser> {
  let requestedId: string | undefined;
  let isAuthenticatedUser = false;

  try {
    const hdrs = await headers();
    requestedId = hdrs.get("x-proofrun-user-id") ?? undefined;
  } catch {
    // ignore outside request scope
  }

  if (!requestedId) {
    try {
      const cookieStore = await cookies();
      const authToken = cookieStore.get(AUTH_COOKIE_NAME)?.value;
      const verifiedId = verifyAuthCookie(authToken);
      if (verifiedId) {
        requestedId = verifiedId;
        isAuthenticatedUser = true;
      } else {
        requestedId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      }
    } catch {
      // ignore outside request scope
    }
  }

  const fallback = DEMO_USERS[0];
  const targetId = requestedId || fallback.id;

  // On Vercel frontend-only deployments without DATABASE_URL, skip Prisma and hydrate via Render BACKEND_URL if configured
  if (!process.env.DATABASE_URL) {
    const backendUrl = (
      process.env.BACKEND_URL ||
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      ""
    ).replace(/\/+$/, "");

    if (backendUrl) {
      try {
        const hdrs = await headers();
        const cookieHdr = hdrs.get("cookie") || "";
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2000);
        const res = await fetch(`${backendUrl}/api/session`, {
          headers: cookieHdr ? { cookie: cookieHdr } : undefined,
          cache: "no-store",
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.ok) {
          const json = (await res.json()) as { user?: DemoSessionUser };
          if (json?.user) return json.user;
        }
      } catch {
        // fallback cleanly to client SessionProvider hydration
      }
    }

    return {
      ...(DEMO_USERS.find((u) => u.id === targetId) ?? fallback),
      organizationId: "org-acme",
      organizationName: "Acme Manufacturing Pvt. Ltd.",
      isAuthenticatedUser: false,
    };
  }

  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: targetId },
      include: { organization: { select: { id: true, name: true, isDemo: true } } },
    });
    if (dbUser) {
      return {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        role: (dbUser.role as UserRole) || "FINANCE_REVIEWER",
        organizationId: dbUser.organizationId,
        organizationName: dbUser.organization?.name || "ProofRun Organization",
        isAuthenticatedUser: isAuthenticatedUser || !dbUser.isDemoUser,
      };
    }
  } catch {
    // fall back to static demo user if DB is unavailable
  }

  return {
    ...(DEMO_USERS.find((u) => u.id === targetId) ?? fallback),
    organizationId: "org-acme",
    organizationName: "Acme Manufacturing Pvt. Ltd.",
    isAuthenticatedUser: false,
  };
}

export function canPerformReviewerAction(
  role: UserRole,
  allowedRoles: UserRole[] = ["FINANCE_REVIEWER", "FINANCE_MANAGER", "ADMIN"]
): boolean {
  if (role === "ADMIN" || role === "FINANCE_MANAGER") return true;
  return allowedRoles.includes(role);
}

export function canManagePolicies(role: UserRole): boolean {
  return role === "ADMIN";
}

export function canCreateRefundRequest(role: UserRole): boolean {
  return [
    "SUPPORT_AGENT",
    "SUPPORT_LEAD",
    "FINANCE_MANAGER",
    "FINANCE_REVIEWER",
    "ADMIN",
  ].includes(role);
}

export function canReviewRefundAction(params: {
  role: UserRole;
  decision: "APPROVE" | "REJECT" | "REQUEST_INFORMATION" | "ESCALATE";
  requestedAmount: number;
  maxNoManagerAmount: number;
}): { allowed: boolean; reason?: string } {
  const { role, decision, requestedAmount, maxNoManagerAmount } = params;

  if (role === "SUPPORT_AGENT") {
    return {
      allowed: false,
      reason:
        "Support Agents can submit and view refund cases, but cannot approve, reject, or escalate decisions. Switch to Support Lead, Finance Manager, or Admin.",
    };
  }

  if (
    decision === "APPROVE" &&
    role === "SUPPORT_LEAD" &&
    requestedAmount > maxNoManagerAmount
  ) {
    return {
      allowed: false,
      reason: `Support Lead approval limit is ₹${maxNoManagerAmount.toLocaleString(
        "en-IN"
      )}. Refunds above this threshold require Finance Manager or Admin approval.`,
    };
  }

  if (
    decision === "APPROVE" &&
    role === "FINANCE_REVIEWER" &&
    requestedAmount > maxNoManagerAmount
  ) {
    return {
      allowed: false,
      reason: `Refunds above ₹${maxNoManagerAmount.toLocaleString(
        "en-IN"
      )} require Finance Manager or Admin approval.`,
    };
  }

  return { allowed: true };
}

export function canCreateReplyRequest(role: UserRole): boolean {
  return [
    "SUPPORT_AGENT",
    "SUPPORT_LEAD",
    "FINANCE_MANAGER",
    "FINANCE_REVIEWER",
    "ADMIN",
  ].includes(role);
}

export function canReviewReplyAction(params: {
  role: UserRole;
  decision: "APPROVE_SEND" | "EDIT_SEND" | "REJECT" | "REQUEST_REVISION" | "ESCALATE";
  hasUnapprovedPromise: boolean;
}): { allowed: boolean; reason?: string } {
  const { role, decision, hasUnapprovedPromise } = params;

  if (role === "COMPLIANCE_OFFICER") {
    return {
      allowed: false,
      reason:
        "Compliance Officers have read-only access to reply audit trails and policy settings. Switch to Support Lead or Admin to send or edit replies.",
    };
  }

  if (
    role === "SUPPORT_AGENT" &&
    (decision === "APPROVE_SEND" || decision === "EDIT_SEND") &&
    hasUnapprovedPromise
  ) {
    return {
      allowed: false,
      reason:
        "Support Agents cannot approve or send replies containing an unapproved refund, discount, replacement, or delivery-date promise. Edit to remove the promise or switch to Support Lead / Admin.",
    };
  }

  if (
    role === "SUPPORT_AGENT" &&
    (decision === "APPROVE_SEND" || decision === "EDIT_SEND")
  ) {
    return {
      allowed: false,
      reason:
        "Support Agents can create reply cases and view assigned items, while Support Lead or Admin approves and sends reviewed replies.",
    };
  }

  return { allowed: true };
}

export function canCreateCrmUpdateRequest(role: UserRole): boolean {
  return [
    "SALES_REPRESENTATIVE",
    "SALES_MANAGER",
    "SALES_DIRECTOR",
    "ADMIN",
    "SUPPORT_LEAD",
    "FINANCE_MANAGER",
  ].includes(role);
}

export function canReviewCrmUpdateAction(params: {
  role: UserRole;
  decision: "APPROVE" | "EDIT_APPLY" | "REJECT" | "REQUEST_REVISION" | "ESCALATE";
  dealValue: number;
  percentChange: number;
  maxChangePercent: number;
  managerLimit: number;
  directorLimit: number;
  isWonOrHighRisk?: boolean;
}): { allowed: boolean; reason?: string } {
  const {
    role,
    decision,
    dealValue,
    percentChange,
    maxChangePercent,
    managerLimit,
    directorLimit,
    isWonOrHighRisk,
  } = params;

  if (role === "COMPLIANCE_OFFICER" || role === "SUPPORT_AGENT" || role === "FINANCE_REVIEWER") {
    return {
      allowed: false,
      reason:
        "This role cannot approve or apply CRM revenue updates. Switch to Sales Manager, Sales Director, or Admin.",
    };
  }

  if (
    role === "SALES_REPRESENTATIVE" &&
    (decision === "APPROVE" || decision === "EDIT_APPLY")
  ) {
    if (percentChange > maxChangePercent) {
      return {
        allowed: false,
        reason: `Sales Representatives cannot approve a deal-value change above ${maxChangePercent}% (proposed ${Math.round(
          percentChange
        )}%). Switch to Sales Manager, Sales Director, or Admin.`,
      };
    }
    if (dealValue > managerLimit || isWonOrHighRisk) {
      return {
        allowed: false,
        reason: `Deals above ₹${managerLimit.toLocaleString(
          "en-IN"
        )} or sensitive stage changes require Sales Manager, Sales Director, or Admin approval.`,
      };
    }
    return {
      allowed: false,
      reason:
        "Sales Representatives can create CRM update requests, while Sales Manager, Sales Director, or Admin reviews flagged changes.",
    };
  }

  if (
    role === "SALES_MANAGER" &&
    (decision === "APPROVE" || decision === "EDIT_APPLY") &&
    dealValue > directorLimit
  ) {
    return {
      allowed: false,
      reason: `Deals above ₹${directorLimit.toLocaleString(
        "en-IN"
      )} require Sales Director or Admin approval.`,
    };
  }

  return { allowed: true };
}
