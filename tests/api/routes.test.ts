// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from "vitest";

const {
  mockGetActiveUser,
  mockProcessUploadedInvoice,
  mockHandleReviewerDecision,
  mockPrisma,
} = vi.hoisted(() => ({
  mockGetActiveUser: vi.fn(),
  mockProcessUploadedInvoice: vi.fn(),
  mockHandleReviewerDecision: vi.fn(),
  mockPrisma: {
    invoice: {
      findMany: vi.fn(),
    },
    auditEvent: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    getActiveUser: mockGetActiveUser,
  };
});

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/services/pipeline", () => ({
  processUploadedInvoice: mockProcessUploadedInvoice,
}));

vi.mock("@/lib/services/reviewer-action", () => ({
  handleReviewerDecision: mockHandleReviewerDecision,
}));

import { POST as uploadInvoice } from "@/app/api/invoices/upload/route";
import { POST as approveInvoice } from "@/app/api/invoices/[id]/approve/route";
import { POST as rejectInvoice } from "@/app/api/invoices/[id]/reject/route";
import { GET as getDashboardStats } from "@/app/api/dashboard/stats/route";

const authedUser = {
  id: "user-1",
  name: "Rohan Kulkarni",
  email: "user@vanguardretail.in",
  role: "ADMIN" as const,
  organizationId: "org-1",
  organizationName: "Vanguard Retail Pvt. Ltd.",
  isAuthenticatedUser: true,
};

describe("API Route Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.DATABASE_URL = "mongodb+srv://test/proofrun";
  });

  describe("POST /api/invoices/upload", () => {
    it("returns 401 when unauthenticated", async () => {
      mockGetActiveUser.mockResolvedValueOnce(null);
      const req = new Request("http://localhost/api/invoices/upload", {
        method: "POST",
        body: new FormData(),
      });
      const res = await uploadInvoice(req);
      expect(res.status).toBe(401);
    });

    it("returns 400 when no file is attached", async () => {
      mockGetActiveUser.mockResolvedValueOnce(authedUser);
      const req = new Request("http://localhost/api/invoices/upload", {
        method: "POST",
        body: new FormData(),
      });
      const res = await uploadInvoice(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toMatch(/No invoice file/i);
    });

    it("processes a valid PDF upload and returns 201", async () => {
      mockGetActiveUser.mockResolvedValueOnce(authedUser);
      mockProcessUploadedInvoice.mockResolvedValueOnce({
        invoice: { id: "inv-1", invoiceNumber: "INV-101", status: "AUTO_APPROVED" },
        risk: { score: 0, level: "LOW", routingDecision: "AUTO_APPROVED" },
      });

      const fd = new FormData();
      const pdfFile = new File(["%PDF-1.4\nSample invoice"], "invoice.pdf", {
        type: "application/pdf",
      });
      fd.append("file", pdfFile);

      const req = new Request("http://localhost/api/invoices/upload", {
        method: "POST",
        body: fd,
      });
      const res = await uploadInvoice(req);
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.invoice.invoiceNumber).toBe("INV-101");
      expect(mockProcessUploadedInvoice).toHaveBeenCalledTimes(1);
    });
  });

  describe("POST /api/invoices/[id]/approve & /reject", () => {
    it("delegates approve action with invoice id and APPROVE decision", async () => {
      mockHandleReviewerDecision.mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, status: "APPROVED" }), { status: 200 })
      );
      const req = new Request("http://localhost/api/invoices/inv-42/approve", {
        method: "POST",
        body: JSON.stringify({ comment: "Verified PO" }),
      });
      const res = await approveInvoice(req, { params: Promise.resolve({ id: "inv-42" }) });
      expect(res.status).toBe(200);
      expect(mockHandleReviewerDecision).toHaveBeenCalledWith(req, "inv-42", "APPROVE");
    });

    it("delegates reject action with invoice id and REJECT decision", async () => {
      mockHandleReviewerDecision.mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, status: "REJECTED" }), { status: 200 })
      );
      const req = new Request("http://localhost/api/invoices/inv-42/reject", {
        method: "POST",
        body: JSON.stringify({ comment: "Fraudulent bank change" }),
      });
      const res = await rejectInvoice(req, { params: Promise.resolve({ id: "inv-42" }) });
      expect(res.status).toBe(200);
      expect(mockHandleReviewerDecision).toHaveBeenCalledWith(req, "inv-42", "REJECT");
    });
  });

  describe("GET /api/dashboard/stats", () => {
    it("returns 401 when unauthenticated", async () => {
      mockGetActiveUser.mockResolvedValueOnce(null);
      const res = await getDashboardStats();
      expect(res.status).toBe(401);
    });

    it("aggregates KPIs, chart outcomes, and recent activity accurately", async () => {
      mockGetActiveUser.mockResolvedValueOnce(authedUser);
      const now = new Date();
      const earlier = new Date(now.getTime() - 10 * 60000);
      mockPrisma.invoice.findMany.mockResolvedValueOnce([
        {
          id: "1",
          status: "AUTO_APPROVED",
          totalAmount: 20000,
          uploadedAt: earlier,
          reviewedAt: null,
        },
        {
          id: "2",
          status: "NEEDS_REVIEW",
          totalAmount: 48000,
          uploadedAt: earlier,
          reviewedAt: null,
        },
        {
          id: "3",
          status: "BLOCKED",
          totalAmount: 95000,
          uploadedAt: earlier,
          reviewedAt: now,
        },
        {
          id: "4",
          status: "APPROVED",
          totalAmount: 15000,
          uploadedAt: earlier,
          reviewedAt: now,
        },
      ]);
      mockPrisma.auditEvent.findMany.mockResolvedValueOnce([
        {
          id: "ev-1",
          invoiceId: "3",
          actorType: "SYSTEM",
          actorName: "ProofRun",
          action: "Blocked duplicate",
          result: "BLOCKED",
          evidenceReference: "INV-2041",
          createdAt: now,
          invoice: {
            id: "3",
            invoiceNumber: "INV-2041",
            vendorNameRaw: "Vendor A",
            status: "BLOCKED",
            totalAmount: 95000,
          },
        },
      ]);

      const res = await getDashboardStats();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.kpis.totalProcessed).toBe(4);
      expect(json.kpis.autoApproved).toBe(1);
      expect(json.kpis.pendingReview).toBe(1);
      expect(json.kpis.blocked).toBe(1);
      expect(json.kpis.approvedByHuman).toBe(1);
      expect(json.kpis.errorsPreventedAmount).toBe(95000);
      expect(json.recentActivity).toHaveLength(1);
    });
  });
});
