// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from "vitest";

const { mockGetActiveUser, mockPrisma } = vi.hoisted(() => ({
  mockGetActiveUser: vi.fn(),
  mockPrisma: {
    invoice: { findFirst: vi.fn() },
    refundRequest: { findFirst: vi.fn() },
    customerMessage: { findFirst: vi.fn() },
  },
}));

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return { ...actual, getActiveUser: mockGetActiveUser };
});
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

import { GET as getUploadedFile } from "@/app/api/files/[...path]/route";
import { POST as uploadInvoice } from "@/app/api/invoices/upload/route";
import { POST as createRefund } from "@/app/api/refunds/route";
import { POST as createReply } from "@/app/api/replies/route";

describe("Security & Schema Validation Route Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks unauthenticated file access (401), traversal (403), and cross-tenant IDOR (404)", async () => {
    mockGetActiveUser.mockResolvedValueOnce(null);
    const r401 = await getUploadedFile(
      new Request("http://localhost/api/files/uploads/a.pdf"),
      {
        params: Promise.resolve({ path: ["uploads", "a.pdf"] }),
      }
    );
    expect(r401.status).toBe(401);

    mockGetActiveUser.mockResolvedValue({
      id: "u1",
      name: "Admin",
      email: "a@b.c",
      role: "ADMIN",
      organizationId: "org-1",
      organizationName: "Org 1",
      isAuthenticatedUser: true,
    });

    const r403 = await getUploadedFile(new Request("http://localhost/api/files/etc/passwd"), {
      params: Promise.resolve({ path: ["etc", "passwd"] }),
    });
    expect(r403.status).toBe(403);

    mockPrisma.invoice.findFirst.mockResolvedValueOnce(null);
    mockPrisma.refundRequest.findFirst.mockResolvedValueOnce(null);
    mockPrisma.customerMessage.findFirst.mockResolvedValueOnce(null);
    const r404 = await getUploadedFile(
      new Request("http://localhost/api/files/uploads/other-org.pdf"),
      {
        params: Promise.resolve({ path: ["uploads", "other-org.pdf"] }),
      }
    );
    expect(r404.status).toBe(404);
  });

  it("rejects unauthorized roles on invoice upload (403) and invalid Zod payloads on refunds/replies (400)", async () => {
    mockGetActiveUser.mockResolvedValueOnce({
      id: "u2",
      name: "Agent",
      email: "agent@b.c",
      role: "SUPPORT_AGENT",
      organizationId: "org-1",
      organizationName: "Org 1",
      isAuthenticatedUser: true,
    });
    const inv403 = await uploadInvoice(
      new Request("http://localhost/api/invoices/upload", {
        method: "POST",
        body: new FormData(),
      })
    );
    expect(inv403.status).toBe(403);

    mockGetActiveUser.mockResolvedValue({
      id: "u1",
      name: "Admin",
      email: "a@b.c",
      role: "ADMIN",
      organizationId: "org-1",
      organizationName: "Org 1",
      isAuthenticatedUser: true,
    });

    const ref400 = await createRefund(
      new Request("http://localhost/api/refunds", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customerMessage: "short" }),
      })
    );
    expect(ref400.status).toBe(400);

    const rep400 = await createReply(
      new Request("http://localhost/api/replies", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messageText: "" }),
      })
    );
    expect(rep400.status).toBe(400);
  });
});
