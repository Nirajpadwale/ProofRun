"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { RiskBadge, StatusBadge, ValidationBadge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { RefundSubNav } from "@/components/refunds/RefundSubNav";
import { useToast } from "@/components/layout/ToastProvider";
import {
  AlertTriangleOutlineIcon,
  ArrowLeftThinIcon,
  AuditTrailIcon,
  BanShieldIcon,
  CheckCircleOutlineIcon,
  CloseThinIcon,
  DatabaseSourceIcon,
  DocLedgerIcon,
  MessageBubbleIcon,
  PackageOrderIcon,
  VerifyPulseIcon,
} from "@/components/ui/Icons";
import { formatINR, RiskBreakdownItem } from "@/lib/types";

interface RefundDetailData {
  refundRequest: {
    id: string;
    orderNumberRaw: string;
    customerNameRaw: string;
    customerEmailRaw: string;
    productNameRaw: string;
    refundReasonRaw: string;
    requestedAmount: number;
    currency: string;
    refundMethodRaw: string;
    originalMessage: string;
    proofFileName: string;
    proofFilePath: string;
    proofMimeType: string;
    status: string;
    riskScore: number;
    riskLevel: string;
    aiExplanation: string;
    recommendedAction: string;
    createdAt: string;
    customer: {
      id: string;
      name: string;
      email: string;
      previousRefundCount: number;
    } | null;
    order: {
      id: string;
      orderNumber: string;
      productName: string;
      productCategory: string;
      orderAmount: number;
      currency: string;
      paymentMethod: string;
      purchaseDate: string;
      deliveryDate: string;
    } | null;
    claims: Array<{
      id: string;
      claimKey: string;
      claimName: string;
      extractedValue: string;
      confidence: number;
    }>;
    evidences: Array<{
      id: string;
      sourceType: string;
      referenceLabel: string;
      summary: string;
    }>;
    validationResults: Array<{
      id: string;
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
    } | null;
    approvals: Array<{
      id: string;
      decision: string;
      comment: string;
      createdAt: string;
      reviewer: { name: string; role: string };
    }>;
    workflowRuns: Array<{ extractorMode: string }>;
  };
  previousCustomerRefunds: Array<{
    id: string;
    orderNumberRaw: string;
    productNameRaw: string;
    requestedAmount: number;
    currency: string;
    refundReasonRaw: string;
    status: string;
    createdAt: string;
  }>;
  customerOrders: Array<{
    id: string;
    orderNumber: string;
    productName: string;
    orderAmount: number;
    currency: string;
    purchaseDate: string;
    deliveryDate: string;
    paymentMethod: string;
  }>;
}

const SEVERITY_BADGE: Record<string, string> = {
  LOW: "bg-slate-100 text-slate-700",
  MEDIUM: "bg-amber-50 text-[#B45309]",
  HIGH: "bg-orange-50 text-[#C2410C]",
  CRITICAL: "bg-red-50 text-[#B91C1C]",
};

export default function RefundDetailPage() {
  const params = useParams<{ id: string }>();
  const refundId = params?.id;
  const { addToast } = useToast();

  const [detail, setDetail] = useState<RefundDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!refundId) return;
    try {
      const res = await fetch(`/api/refunds/${refundId}`, { cache: "no-store" });
      if (!res.ok) {
        setDetail(null);
        return;
      }
      setDetail(await res.json());
    } finally {
      setLoading(false);
    }
  }, [refundId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const executeAction = async (
    endpoint: "approve" | "reject" | "request-information" | "escalate",
    label: string
  ) => {
    if (!detail) return;
    setSubmitting(endpoint);
    try {
      const res = await fetch(`/api/refunds/${detail.refundRequest.id}/${endpoint}`, {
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
      await loadDetail();
    } catch (err) {
      addToast({
        title: "Action not permitted",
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
        <div className="h-12 animate-pulse rounded-xl bg-slate-200/70" />
        <div className="h-96 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  if (!detail) {
    return (
      <EmptyState
        title="Refund request not found"
        description="The requested refund verification record does not exist."
        actionLabel="Back to Refund Inbox"
        actionHref="/refunds/reviews"
      />
    );
  }

  const { refundRequest: rr, previousCustomerRefunds, customerOrders } = detail;
  const failedChecks = rr.validationResults.filter((v) => v.status === "FAILED");

  let riskBreakdown: RiskBreakdownItem[] = [];
  if (rr.riskAssessment?.breakdownJson) {
    try {
      riskBreakdown = JSON.parse(rr.riskAssessment.breakdownJson);
    } catch {
      riskBreakdown = [];
    }
  }

  const proofUrl = rr.proofFilePath ? `/api/files/${rr.proofFilePath}` : "";
  const isPdfProof = rr.proofMimeType === "application/pdf";

  return (
    <div className="animate-fade-slide space-y-6">
      <RefundSubNav />

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Link
              href="/refunds/reviews"
              className="inline-flex items-center gap-1.5 hover:text-[#2563EB]"
            >
              <ArrowLeftThinIcon className="h-3.5 w-3.5" />
              <span>Refund Review Inbox</span>
            </Link>
            <span className="text-slate-500">/</span>
            <span className="font-mono text-slate-800">{rr.orderNumberRaw}</span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {rr.customerNameRaw} · {rr.orderNumberRaw}
            </h1>
            <StatusBadge status={rr.status} />
            <RiskBadge level={rr.riskLevel} score={rr.riskScore} />
            {rr.workflowRuns[0]?.extractorMode && (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                Extractor: {rr.workflowRuns[0].extractorMode}
              </span>
            )}
          </div>
        </div>

        <Link
          href={`/refunds/${rr.id}/audit`}
          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
        >
          <AuditTrailIcon className="h-4 w-4 text-[#7C3AED]" />
          <span>View Refund Audit Trail</span>
        </Link>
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
                {failedChecks.length} Policy / Eligibility Issue
                {failedChecks.length > 1 ? "s" : ""} Flagged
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

      {/* Split Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT PANE: Customer Message, Proof Preview, Evidence, Order & Refund History */}
        <div className="space-y-6 lg:col-span-5">
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <MessageBubbleIcon className="h-4 w-4 text-[#2563EB]" />
              <h2 className="text-sm font-bold text-slate-900">
                Original Customer Message
              </h2>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs leading-relaxed whitespace-pre-wrap text-slate-800">
              {rr.originalMessage}
            </div>
          </Card>

          {proofUrl && (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <span className="text-sm font-bold text-slate-900">Uploaded Proof Image</span>
                <span className="truncate text-xs text-slate-500">{rr.proofFileName}</span>
              </div>
              <div className="bg-slate-100/80 p-3">
                {isPdfProof ? (
                  <iframe
                    src={proofUrl}
                    title={`Proof attachment ${rr.proofFileName}`}
                    className="h-72 w-full rounded-xl border border-slate-200 bg-white"
                  />
                ) : (
                  <Image
                    src={proofUrl}
                    alt={`Refund proof for ${rr.orderNumberRaw}`}
                    width={720}
                    height={420}
                    unoptimized
                    className="max-h-72 w-full rounded-xl border border-slate-200 bg-white object-contain"
                  />
                )}
              </div>
            </Card>
          )}

          {/* Evidence Panel */}
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <DatabaseSourceIcon className="h-4 w-4 text-[#7C3AED]" />
              <h2 className="text-sm font-bold text-slate-900">Trusted Evidence Sources</h2>
            </div>
            <div className="space-y-2.5">
              {rr.evidences.map((ev) => (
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

          {/* Order History */}
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <PackageOrderIcon className="h-4 w-4 text-[#2563EB]" />
              <h2 className="text-sm font-bold text-slate-900">Customer Order History</h2>
            </div>
            {customerOrders.length === 0 ? (
              <p className="text-xs text-slate-500">No matching customer order records found.</p>
            ) : (
              <div className="space-y-2">
                {customerOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {ord.orderNumber} · {ord.productName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Delivered {ord.deliveryDate} · {ord.paymentMethod}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {formatINR(ord.orderAmount, ord.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Previous Refund History */}
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <AuditTrailIcon className="h-4 w-4 text-[#F59E0B]" />
              <h2 className="text-sm font-bold text-slate-900">Previous Refund History</h2>
            </div>
            {previousCustomerRefunds.length === 0 ? (
              <p className="text-xs text-slate-500">No previous refund requests for this customer.</p>
            ) : (
              <div className="space-y-2">
                {previousCustomerRefunds.map((pr) => (
                  <Link
                    key={pr.id}
                    href={`/refunds/${pr.id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-xs hover:border-blue-200"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {pr.orderNumberRaw} · {pr.refundReasonRaw}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatINR(pr.requestedAmount, pr.currency)}
                      </p>
                    </div>
                    <StatusBadge status={pr.status} />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* RIGHT PANE: Risk, AI Explanation, Extracted Claims, Validations, Actions */}
        <div className="space-y-6 lg:col-span-7">
          <Card className="p-5">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3.5">
                <div
                  className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border font-bold tabular-nums ${
                    rr.riskScore >= 86
                      ? "border-red-200 bg-red-50 text-[#DC2626]"
                      : rr.riskScore >= 31
                      ? "border-amber-200 bg-amber-50 text-[#B45309]"
                      : "border-green-200 bg-green-50 text-[#15803D]"
                  }`}
                >
                  <span className="text-lg leading-none">{rr.riskScore}</span>
                  <span className="text-[10px]">/100</span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Refund Risk Assessment & AI Explanation
                  </h2>
                  <p className="text-xs text-slate-500">
                    Recommended action: {rr.recommendedAction || rr.status}
                  </p>
                </div>
              </div>
              <RiskBadge level={rr.riskLevel} score={rr.riskScore} />
            </div>

            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#2563EB]">
                <VerifyPulseIcon className="h-4 w-4" />
                <span>AI Verification Explanation</span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                {rr.aiExplanation}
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
                      <div>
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
                Extracted Refund Claims ({rr.claims.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {rr.claims.map((claim) => (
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
                {rr.validationResults.length - failedChecks.length}/
                {rr.validationResults.length} passed
              </span>
            </div>

            <div className="space-y-2.5">
              {rr.validationResults.map((vr) => (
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
              Reviewer Decision & Refund Payout Gate
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              High-value refunds above ₹5,000 require Finance Manager or Admin approval.
            </p>

            <div className="mt-4">
              <label
                htmlFor="refund-reviewer-comment"
                className="block text-xs font-semibold text-slate-700"
              >
                Reviewer Note / Decision Rationale (optional)
              </label>
              <textarea
                id="refund-reviewer-comment"
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Add rationale for refund approval, rejection, information request, or escalation..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => executeAction("approve", "Approve Refund")}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-3 text-xs font-bold text-white shadow-xs transition-colors hover:bg-green-800 disabled:opacity-60"
              >
                <CheckCircleOutlineIcon className="h-4 w-4 shrink-0" />
                <span>{submitting === "approve" ? "Saving..." : "Approve Refund"}</span>
              </button>

              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => executeAction("reject", "Reject Refund")}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#DC2626] px-3 text-xs font-bold text-white shadow-xs transition-colors hover:bg-red-700 disabled:opacity-60"
              >
                <CloseThinIcon className="h-4 w-4 shrink-0" />
                <span>{submitting === "reject" ? "Saving..." : "Reject Refund"}</span>
              </button>

              <button
                type="button"
                disabled={submitting !== null}
                onClick={() =>
                  executeAction("request-information", "Request More Information")
                }
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#F59E0B] px-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-amber-600 disabled:opacity-60"
              >
                <AlertTriangleOutlineIcon className="h-4 w-4 shrink-0" />
                <span>
                  {submitting === "request-information"
                    ? "Saving..."
                    : "Request More Info"}
                </span>
              </button>

              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => executeAction("escalate", "Escalate")}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 text-xs font-bold text-white shadow-xs transition-colors hover:bg-violet-700 disabled:opacity-60"
              >
                <VerifyPulseIcon className="h-4 w-4 shrink-0" />
                <span>{submitting === "escalate" ? "Saving..." : "Escalate"}</span>
              </button>
            </div>

            {rr.approvals.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                  Recorded Reviewer Decisions
                </p>
                <div className="mt-2 space-y-2">
                  {rr.approvals.map((a) => (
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
