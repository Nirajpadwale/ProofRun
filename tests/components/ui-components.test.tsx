import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RiskBadge, StatusBadge, ValidationBadge } from "@/components/ui/Badge";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { PipelineStepper } from "@/components/upload/PipelineStepper";
import ReviewsPage from "@/app/reviews/page";

describe("UI Components", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders StatusBadge with readable label across key statuses", () => {
    const { rerender } = render(<StatusBadge status="AUTO_APPROVED" />);
    expect(screen.getByText("Auto-approved")).toBeInTheDocument();

    rerender(<StatusBadge status="NEEDS_REVIEW" />);
    expect(screen.getByText("Needs review")).toBeInTheDocument();

    rerender(<StatusBadge status="BLOCKED" />);
    expect(screen.getByText("Blocked")).toBeInTheDocument();
  });

  it("renders RiskBadge with risk level and numeric score", () => {
    render(<RiskBadge level="CRITICAL" score={92} />);
    expect(screen.getByText("Critical")).toBeInTheDocument();
    expect(screen.getByText("(92)")).toBeInTheDocument();
  });

  it("renders ValidationBadge for Passed, Warning, and Failed", () => {
    const { rerender } = render(<ValidationBadge status="PASSED" />);
    expect(screen.getByText("Passed")).toBeInTheDocument();

    rerender(<ValidationBadge status="WARNING" />);
    expect(screen.getByText("Warning")).toBeInTheDocument();

    rerender(<ValidationBadge status="FAILED" />);
    expect(screen.getByText("Failed")).toBeInTheDocument();
  });

  it("renders Review Inbox table rows with fetched invoices", async () => {
    const mockInvoices = [
      {
        id: "inv-1",
        invoiceNumber: "INV-3001",
        vendorName: "Sharma Enterprises",
        totalAmount: 43300,
        currency: "INR",
        poNumber: "PO-8891",
        riskScore: 0,
        riskLevel: "LOW",
        status: "AUTO_APPROVED",
        failedCount: 0,
        hasDuplicateRisk: false,
        hasBankRisk: false,
        isHistorical: false,
        uploadedAt: "2026-12-06T10:00:00.000Z",
      },
      {
        id: "inv-2",
        invoiceNumber: "INV-2041",
        vendorName: "Apex Vendor",
        totalAmount: 95000,
        currency: "INR",
        poNumber: "PO-2041",
        riskScore: 95,
        riskLevel: "CRITICAL",
        status: "BLOCKED",
        failedCount: 2,
        hasDuplicateRisk: true,
        hasBankRisk: true,
        isHistorical: false,
        uploadedAt: "2026-12-06T11:00:00.000Z",
      },
    ];

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ invoices: mockInvoices }),
      })
    );

    render(<ReviewsPage />);

    await waitFor(() => {
      expect(screen.getByText("INV-3001")).toBeInTheDocument();
      expect(screen.getByText("INV-2041")).toBeInTheDocument();
    });

    expect(screen.getByText("Sharma Enterprises")).toBeInTheDocument();
    expect(screen.getByText("Critical")).toBeInTheDocument();
    expect(screen.getByText("(95)")).toBeInTheDocument();
    expect(screen.getByText("2 failed")).toBeInTheDocument();
  });

  it("renders PaginationControls and fires Previous/Next page callbacks", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <PaginationControls
        pagination={{ page: 2, limit: 25, total: 60, totalPages: 3 }}
        onPageChange={onPageChange}
        itemLabel="invoices"
      />
    );
    expect(screen.getByText(/Page 2 of 3/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Previous page/i }));
    expect(onPageChange).toHaveBeenCalledWith(1);
    await user.click(screen.getByRole("button", { name: /Next page/i }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it("renders PipelineStepper with accessible aria-live step progress", () => {
    render(<PipelineStepper activeIndex={2} completed={false} />);
    expect(screen.getByText(/Verification step 3 of 5: Validate/i)).toBeInTheDocument();
  });
});
