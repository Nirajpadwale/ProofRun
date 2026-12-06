"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { RiskBadge, StatusBadge, ValidationBadge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/layout/ToastProvider";
import {
  AlertTriangleOutlineIcon,
  ArrowLeftThinIcon,
  ArrowRightThinIcon,
  AuditTrailIcon,
  BanShieldIcon,
  CheckCircleOutlineIcon,
  CloseThinIcon,
  DatabaseSourceIcon,
  DocLedgerIcon,
  VerifyPulseIcon,
} from "@/components/ui/Icons";
import { formatINR, RiskBreakdownItem } from "@/lib/types";

interface InvoiceDetail {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  description: string;
  bankAccountNumber: string;
  vendorGstNumber: string;
  vendorNameRaw: string;
  poNumberRaw: string;
  fileName: string;
  filePath: string;
  fileMimeType: string;
  status: string;
  riskScore: number;
  riskLevel: string;
  aiExplanation: string;
  uploadedAt: string;
  vendor: {
    id: string;
    name: string;
    gstNumber: string;
    bankAccountNumber: string;
    bankName: string;
  } | null;
  purchaseOrder: {
    id: string;
    poNumber: string;
    amount: number;
    currency: string;
    description: string;
  } | null;
  lineItems: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }>;
  extractedClaims: Array<{
    id: string;
    claimKey: string;
    claimName: string;
    extractedValue: string;
    confidence: number;
  }>;
  evidenceLinks: Array<{
    id: string;
    sourceType: string;
    referenceLabel: string;
    summary: string;
  }>;
  validationResults: Array<{
    id: string;
    claimId: string | null;
    ruleCode: string;
    ruleName: string;
    claimName: string;
    extractedValue: string;
    status: string;
    severity: string;
    evidenceSource: string;
    explanation: string;
  }>;
  riskAssessment: {
    score: number;
    level: string;
    breakdownJson: string;
    routingDecision: string;
    aiConfidence: number;
    aiSummary: string;
  } | null;
  approvals: Array<{
    id: string;
    decision: string;
    comment: string;
    createdAt: string;
    reviewer: { name: string; role: string };
  }>;
  workflowRuns: Array<{
    extractorMode: string;
  }>;
}

const SEVERITY_BADGE: Record<string, string> = {
  LOW: "bg-slate-100 text-slate-700",
  MEDIUM: "bg-amber-50 text-[#B45309]",
  HIGH: "bg-orange-50 text-[#C2410C]",
  CRITICAL: "bg-red-50 text-[#B91C1C]",
};

export default function InvoiceDetailPage() {
  const params = useParams<{ id: string }>();
  const invoiceId = params?.id;
  const { addToast } = useToast();

  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState<string | null>(null);

  const loadInvoice = useCallback(async () => {
    if (!invoiceId) return;
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`, { cache: "no-store" });
      if (!res.ok) {
        setInvoice(null);
        return;
      }
      const data = await res.json();
      setInvoice(data.invoice);
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    loadInvoice();
  }, [loadInvoice]);

  const executeAction = async (
    endpoint: "approve" | "reject" | "request-correction" | "escalate",
    label: string
  ) => {
    if (!invoice) return;
    setSubmitting(endpoint);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Failed to ${label.toLowerCase()}.`);
      }

      addToast({
        title: `${label} recorded`,
        description: data.message,
        variant:
          endpoint === "approve"
            ? "success"
            : endpoint === "reject"
            ? "error"
            : "warning",
      });
      setComment("");
      await loadInvoice();
    } catch (err) {
      addToast({
        title: "Action blocked",
        description: err instanceof Error ? err.message : "Could not complete action.",
        variant: "error",
      });
    } finally {
      setSubmitting(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-20 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-[520px] animate-pulse rounded-2xl bg-slate-200/70 lg:col-span-5" />
          <div className="h-[520px] animate-pulse rounded-2xl bg-slate-200/70 lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (!invoice) {
    return (
      <EmptyState
        title="Invoice not found"
        description="The requested invoice record does not exist."
        actionLabel="Back to Review Inbox"
        actionHref="/reviews"
      />
    );
  }

  const failedChecks = invoice.validationResults.filter((v) => v.status === "FAILED");
  let riskBreakdown: RiskBreakdownItem[] = [];
  if (invoice.riskAssessment?.breakdownJson) {
    try {
      riskBreakdown = JSON.parse(invoice.riskAssessment.breakdownJson);
    } catch {
      riskBreakdown = [];
    }
  }

  const fileUrl = `/api/files/${invoice.filePath}`;
  const isImage = invoice.fileMimeType.startsWith("image/");

  return (
    <div className="animate-fade-slide space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Link href="/reviews" className="inline-flex items-center gap-1.5 hover:text-[#2563EB]">
              <ArrowLeftThinIcon className="h-3.5 w-3.5" />
              <span>Review Inbox</span>
            </Link>
            <span className="text-slate-500">/</span>
            <span className="tabular-nums text-slate-800">{invoice.invoiceNumber}</span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight tabular-nums text-slate-900">
              {invoice.invoiceNumber}
            </h1>
            <StatusBadge status={invoice.status} />
            <RiskBadge level={invoice.riskLevel} score={invoice.riskScore} />
            {invoice.workflowRuns[0]?.extractorMode && (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                Extractor: {invoice.workflowRuns[0].extractorMode}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <Link
            href={`/invoices/${invoice.id}/audit`}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
          >
            <AuditTrailIcon className="h-4 w-4 text-[#7C3AED]" />
            <span>Audit Trail</span>
          </Link>
          <a
            href={fileUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <span>Open Original</span>
            <ArrowRightThinIcon className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Failed Checks Banner */}
      {failedChecks.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50/70 p-4 text-sm text-[#991B1B]"
        >
          <div className="flex items-start gap-3">
            <BanShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
            <div>
              <p className="font-bold">
                {failedChecks.length} Failed Validation Check{failedChecks.length > 1 ? "s" : ""} Detected
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                {failedChecks.map((f) => (
                  <li key={f.id}>
                    <span className="font-semibold">{f.claimName}:</span> {f.explanation}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Split View: Left Preview | Right Claims & Verification */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN */}
        <div className="space-y-6 lg:col-span-5">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <DocLedgerIcon className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-sm font-bold text-slate-900">Original Invoice Preview</h2>
              </div>
              <span className="truncate text-xs text-slate-500">{invoice.fileName}</span>
            </div>

            <div className="bg-slate-100/80 p-3">
              {isImage ? (
                <Image
                  src={fileUrl}
                  alt={`Invoice ${invoice.invoiceNumber}`}
                  width={900}
                  height={640}
                  unoptimized
                  className="max-h-[540px] w-full rounded-xl border border-slate-200 bg-white object-contain"
                />
              ) : (
                <iframe
                  src={fileUrl}
                  title={`PDF preview for ${invoice.invoiceNumber}`}
                  className="h-[520px] w-full rounded-xl border border-slate-200 bg-white"
                />
              )}
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <DatabaseSourceIcon className="h-4 w-4 text-[#7C3AED]" />
              <h2 className="text-sm font-bold text-slate-900">Trusted Evidence Sources</h2>
            </div>

            <div className="space-y-2.5">
              {invoice.vendor && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs">
                  <p className="font-bold text-slate-900">
                    Vendor Master · {invoice.vendor.name}
                  </p>
                  <p className="mt-1 text-slate-600">
                    GSTIN: <span className="font-mono">{invoice.vendor.gstNumber}</span>
                  </p>
                  <p className="text-slate-600">
                    Known Bank:{" "}
                    <span className="font-mono font-semibold text-slate-900">
                      {invoice.vendor.bankAccountNumber}
                    </span>{" "}
                    ({invoice.vendor.bankName})
                  </p>
                </div>
              )}

              {invoice.purchaseOrder && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs">
                  <p className="font-bold text-slate-900">
                    Purchase Order · {invoice.purchaseOrder.poNumber}
                  </p>
                  <p className="mt-1 text-slate-600">
                    Approved Limit:{" "}
                    <span className="font-semibold tabular-nums text-slate-900">
                      {formatINR(invoice.purchaseOrder.amount, invoice.purchaseOrder.currency)}
                    </span>
                  </p>
                  <p className="mt-0.5 text-slate-600">{invoice.purchaseOrder.description}</p>
                </div>
              )}

              {invoice.evidenceLinks.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-blue-100 bg-blue-50/40 p-3 text-xs"
                >
                  <p className="font-semibold text-[#1D4ED8]">{ev.referenceLabel}</p>
                  <p className="mt-0.5 text-slate-700">{ev.summary}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-6 lg:col-span-7">
          <Card className="p-5">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3.5">
                <div
                  className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border font-bold tabular-nums ${
                    invoice.riskScore >= 86
                      ? "border-red-200 bg-red-50 text-[#DC2626]"
                      : invoice.riskScore >= 31
                      ? "border-amber-200 bg-amber-50 text-[#B45309]"
                      : "border-green-200 bg-green-50 text-[#15803D]"
                  }`}
                >
                  <span className="text-lg leading-none">{invoice.riskScore}</span>
                  <span className="text-[10px]">/100</span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Risk Assessment & AI Explanation
                  </h2>
                  <p className="text-xs text-slate-500">
                    Routing outcome: {invoice.riskAssessment?.routingDecision ?? invoice.status}
                  </p>
                </div>
              </div>
              <RiskBadge level={invoice.riskLevel} score={invoice.riskScore} />
            </div>

            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#2563EB]">
                <VerifyPulseIcon className="h-4 w-4" />
                <span>AI Verification Summary</span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                {invoice.aiExplanation}
              </p>
            </div>

            {riskBreakdown.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                  Risk Score Factors
                </p>
                <div className="mt-2 space-y-2">
                  {riskBreakdown.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900">{item.factor}</span>
                        <span className="ml-2 text-slate-600">{item.reason}</span>
                      </div>
                      <span className="shrink-0 font-bold tabular-nums text-[#DC2626]">
                        +{item.points}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <DocLedgerIcon className="h-4 w-4 text-[#2563EB]" />
              <h2 className="text-sm font-bold text-slate-900">
                Extracted Invoice Fields ({invoice.extractedClaims.length} Claims)
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {invoice.extractedClaims.map((claim) => (
                <div
                  key={claim.id}
                  className="rounded-xl border border-slate-200/70 bg-slate-50/60 px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                      {claim.claimName}
                    </span>
                    <span className="text-[11px] font-medium tabular-nums text-slate-600">
                      {Math.round(claim.confidence * 100)}%
                    </span>
                  </div>
                  <p className="mt-0.5 break-words text-xs font-semibold text-slate-900">
                    {claim.extractedValue}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircleOutlineIcon className="h-4 w-4 text-[#16A34A]" />
                <h2 className="text-sm font-bold text-slate-900">
                  Claim-by-Claim Validation Results
                </h2>
              </div>
              <span className="text-xs font-semibold tabular-nums text-slate-500">
                {invoice.validationResults.length - failedChecks.length}/
                {invoice.validationResults.length} passed
              </span>
            </div>

            <div className="space-y-2.5">
              {invoice.validationResults.map((vr) => (
                <div
                  key={vr.id}
                  className={`rounded-xl border p-3.5 ${
                    vr.status === "FAILED"
                      ? "border-red-200 bg-red-50/40"
                      : "border-slate-200/80 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {vr.claimName}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-xs font-medium text-slate-700">
                        {vr.extractedValue}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          SEVERITY_BADGE[vr.severity] ?? "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {vr.severity}
                      </span>
                      <ValidationBadge status={vr.status} />
                    </div>
                  </div>

                  <p className="mt-1.5 text-xs text-slate-700">{vr.explanation}</p>
                  <p className="mt-1 text-[11px] font-medium text-slate-500">
                    Evidence: <span className="text-slate-700">{vr.evidenceSource}</span>
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="border-blue-200/80 p-5">
            <h2 className="text-sm font-bold text-slate-900">
              Reviewer Decision & Payment Release
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Decisions immediately update invoice status, review inbox, dashboard KPIs,
              and append an immutable audit event.
            </p>

            <div className="mt-4">
              <label
                htmlFor="reviewer-comment"
                className="block text-xs font-semibold text-slate-700"
              >
                Reviewer Note / Reason (optional)
              </label>
              <textarea
                id="reviewer-comment"
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Add rationale for approval, rejection, correction request, or escalation..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => executeAction("approve", "Approve")}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-3 text-xs font-bold text-white shadow-xs transition-colors hover:bg-green-800 disabled:opacity-60"
              >
                <CheckCircleOutlineIcon className="h-4 w-4" />
                <span>{submitting === "approve" ? "Saving..." : "Approve"}</span>
              </button>

              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => executeAction("reject", "Reject")}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#DC2626] px-3 text-xs font-bold text-white shadow-xs transition-colors hover:bg-red-700 disabled:opacity-60"
              >
                <CloseThinIcon className="h-4 w-4" />
                <span>{submitting === "reject" ? "Saving..." : "Reject"}</span>
              </button>

              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => executeAction("request-correction", "Request Correction")}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#F59E0B] px-3 text-xs font-bold text-white shadow-xs transition-colors hover:bg-amber-600 disabled:opacity-60"
              >
                <AlertTriangleOutlineIcon className="h-4 w-4" />
                <span>
                  {submitting === "request-correction" ? "Saving..." : "Request Correction"}
                </span>
              </button>

              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => executeAction("escalate", "Escalate")}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 text-xs font-bold text-white shadow-xs transition-colors hover:bg-violet-700 disabled:opacity-60"
              >
                <VerifyPulseIcon className="h-4 w-4" />
                <span>{submitting === "escalate" ? "Saving..." : "Escalate"}</span>
              </button>
            </div>

            {invoice.approvals.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                  Recorded Reviewer Decisions
                </p>
                <div className="mt-2 space-y-2">
                  {invoice.approvals.map((a) => (
                    <div
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900">{a.decision}</span>
                        <span className="mx-1.5 text-slate-600">by</span>
                        <span className="font-medium text-slate-700">{a.reviewer.name}</span>
                        {a.comment && (
                          <p className="mt-0.5 text-slate-600">“{a.comment}”</p>
                        )}
                      </div>
                      <span className="text-[11px] tabular-nums text-slate-500">
                        {new Date(a.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
