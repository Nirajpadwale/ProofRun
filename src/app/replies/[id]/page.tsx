"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useSession } from "@/components/layout/SessionProvider";
import { useToast } from "@/components/layout/ToastProvider";
import { ReplySubNav } from "@/components/replies/ReplySubNav";
import { RiskBadge, StatusBadge, ValidationBadge } from "@/components/ui/Badge";
import {
  CheckCircleOutlineIcon,
  ClockOutlineIcon,
  KnowledgeBookIcon,
  LockGuardIcon,
  MessageBubbleIcon,
  PackageOrderIcon,
  SendPlaneIcon,
  ShieldWarningIcon,
} from "@/components/ui/Icons";

interface ReplyDetail {
  id: string;
  category: string;
  customerIssue: string;
  requestedAction: string;
  draftReply: string;
  finalReply: string;
  suggestedSaferReply: string;
  tone: string;
  sentiment: string;
  escalationNeeded: boolean;
  status: string;
  outboxChannel: string;
  sentAt: string | null;
  riskScore: number;
  riskLevel: string;
  aiExplanation: string;
  issuesFoundJson: string;
  createdAt: string;
  customerMessage: {
    id: string;
    channel: string;
    ticketReference: string;
    customerNameRaw: string;
    customerEmailRaw: string;
    orderNumberRaw: string;
    messageText: string;
    attachmentFileName: string;
    attachmentFilePath: string;
  };
  customer: {
    name: string;
    email: string;
    phone: string;
  } | null;
  order: {
    orderNumber: string;
    productName: string;
    productCategory: string;
    status: string;
    confirmedDeliveryDate: string;
    deliveryDate: string;
    orderAmount: number;
    refundRequests?: Array<{
      id: string;
      requestedAmount: number;
      status: string;
      refundReasonRaw: string;
    }>;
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
    aiSummary: string;
  } | null;
  approvals: Array<{
    id: string;
    decision: string;
    finalReplyText: string;
    comment: string;
    createdAt: string;
    reviewer: { name: string; role: string };
  }>;
}

export default function ReplyDetailPage() {
  const params = useParams<{ id: string }>();
  const replyId = params?.id;
  const { user } = useSession();
  const { addToast } = useToast();

  const [reply, setReply] = useState<ReplyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [finalReplyText, setFinalReplyText] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadReply = useCallback(async () => {
    if (!replyId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/replies/${replyId}`);
      const data = await res.json();
      if (data.reply) {
        setReply(data.reply);
        setFinalReplyText(
          data.reply.finalReply ||
            data.reply.suggestedSaferReply ||
            data.reply.draftReply
        );
      }
    } finally {
      setLoading(false);
    }
  }, [replyId]);

  useEffect(() => {
    void loadReply();
  }, [loadReply]);

  const handleAction = async (
    endpoint:
      | "approve-send"
      | "edit-send"
      | "reject"
      | "request-revision"
      | "escalate"
  ) => {
    if (!reply) return;
    setSubmitting(true);
    try {
      const body =
        endpoint === "edit-send"
          ? { finalReplyText, comment }
          : { comment };

      const res = await fetch(`/api/replies/${reply.id}/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Action could not be completed");
      }

      setReply(data.reply);
      setFinalReplyText(
        data.reply.finalReply ||
          data.reply.suggestedSaferReply ||
          data.reply.draftReply
      );
      setComment("");
      addToast({
        title: `Reply updated: ${data.reply.status.replace(/_/g, " ")}`,
        description:
          endpoint === "approve-send" || endpoint === "edit-send"
            ? `Delivered via ${data.reply.outboxChannel} Outbox and saved to Audit Trail.`
            : "Decision saved in Customer Reply audit trail.",
        variant:
          data.reply.status === "SENT"
            ? "success"
            : data.reply.status === "REJECTED"
            ? "error"
            : "warning",
      });
    } catch (err) {
      addToast({
        title: "Action blocked",
        description: err instanceof Error ? err.message : "Failed action",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <ReplySubNav />
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!reply) {
    return (
      <div className="space-y-6">
        <ReplySubNav />
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <h1 className="text-lg font-bold text-slate-900">Reply record not found</h1>
          <Link
            href="/replies/reviews"
            className="mt-4 inline-flex rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white"
          >
            Back to Reply Inbox
          </Link>
        </div>
      </div>
    );
  }

  let issuesFound: string[] = [];
  try {
    issuesFound = JSON.parse(reply.issuesFoundJson || "[]");
  } catch {
    issuesFound = [];
  }

  let riskBreakdown: Array<{ factor: string; points: number; reason: string }> = [];
  try {
    riskBreakdown = JSON.parse(reply.riskAssessment?.breakdownJson || "[]");
  } catch {
    riskBreakdown = [];
  }

  const failedValidations = reply.validationResults.filter((v) => v.status === "FAILED");
  const warningValidations = reply.validationResults.filter((v) => v.status === "WARNING");
  const isComplianceReadOnly = user?.role === "COMPLIANCE_OFFICER";
  const isSent = reply.status === "SENT";

  return (
    <div className="space-y-6">
      <ReplySubNav />

      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={reply.status} />
              <RiskBadge level={reply.riskLevel} score={reply.riskScore} />
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {reply.customerMessage.channel}
              </span>
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#1D4ED8]">
                {reply.category}
              </span>
            </div>
            <h1 className="mt-2.5 text-xl font-bold text-slate-900">
              {reply.customer?.name || reply.customerMessage.customerNameRaw}
              {reply.order?.orderNumber
                ? ` · ${reply.order.orderNumber}`
                : reply.customerMessage.orderNumberRaw
                ? ` · ${reply.customerMessage.orderNumberRaw}`
                : ""}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{reply.aiExplanation}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/replies/${reply.id}/audit`}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ClockOutlineIcon className="h-4 w-4 text-slate-500" />
              View Audit Trail
            </Link>
          </div>
        </div>

        {isSent && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-green-200 bg-green-50/70 px-4 py-3 text-xs text-[#15803D]">
            <SendPlaneIcon className="h-4 w-4 shrink-0" />
            <span className="font-semibold">
              Delivered via Outbox ({reply.outboxChannel})
            </span>
            {reply.sentAt && (
              <span className="text-green-700">
                · Sent at {new Date(reply.sentAt).toLocaleString()}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Main Split: Customer Message + Draft vs Safer Reply + Reviewer Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Incoming Customer Message */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <MessageBubbleIcon className="h-4 w-4 text-[#2563EB]" />
                Incoming Customer Message
              </h2>
              <span className="text-xs font-medium text-slate-500">
                Sentiment: {reply.sentiment}
                {reply.customerMessage.ticketReference
                  ? ` · ${reply.customerMessage.ticketReference}`
                  : ""}
              </span>
            </div>
            <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-800">
              {reply.customerMessage.messageText}
            </p>
            {reply.customerMessage.attachmentFileName && (
              <p className="mt-2 text-xs text-slate-500">
                Attachment: <span className="font-semibold text-slate-700">{reply.customerMessage.attachmentFileName}</span>
              </p>
            )}
          </section>

          {/* AI Draft vs Flagged Issues */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Original AI Draft Reply
              </h2>
              <span className="text-xs text-slate-500">Tone: {reply.tone}</span>
            </div>
            <div
              className={`mt-3 rounded-xl border p-4 text-sm leading-relaxed ${
                failedValidations.length > 0
                  ? "border-red-200 bg-red-50/50 text-slate-900"
                  : "border-slate-200 bg-slate-50/60 text-slate-800"
              }`}
            >
              {reply.draftReply}
            </div>

            {issuesFound.length > 0 && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
                <p className="flex items-center gap-2 text-xs font-bold text-[#B91C1C]">
                  <ShieldWarningIcon className="h-4 w-4" />
                  {issuesFound.length} Policy / Fact Check Issue(s) Flagged
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-red-800">
                  {issuesFound.map((issue, idx) => (
                    <li key={idx}>{issue}</li>
                  ))}
                </ul>
              </div>
            )}

            {reply.suggestedSaferReply && (
              <div className="mt-4 rounded-xl border border-green-200 bg-green-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#15803D]">
                    <CheckCircleOutlineIcon className="h-4 w-4" />
                    ProofRun Suggested Safer Reply
                  </p>
                  <button
                    type="button"
                    onClick={() => setFinalReplyText(reply.suggestedSaferReply)}
                    className="rounded-lg border border-green-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:bg-green-50"
                  >
                    Use Suggested Safer Reply
                  </button>
                </div>
                <p className="mt-2 text-sm text-slate-800">
                  {reply.suggestedSaferReply}
                </p>
              </div>
            )}
          </section>

          {/* Editable Final Reply & Reviewer Decisions */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Final Customer Reply & Approval Controls
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              ProofRun re-validates every edited reply before marking it Sent in Outbox.
            </p>

            <div className="mt-3">
              <label
                htmlFor="final-reply-editor"
                className="block text-xs font-semibold text-slate-700"
              >
                Final Reply Text
              </label>
              <textarea
                id="final-reply-editor"
                rows={4}
                value={finalReplyText}
                onChange={(e) => setFinalReplyText(e.target.value)}
                disabled={isComplianceReadOnly || submitting}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none disabled:bg-slate-50"
              />
            </div>

            <div className="mt-3">
              <label
                htmlFor="reviewer-comment"
                className="block text-xs font-semibold text-slate-700"
              >
                Reviewer Comment / Audit Note (Optional)
              </label>
              <input
                id="reviewer-comment"
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                disabled={isComplianceReadOnly || submitting}
                placeholder="Reason for approval, edit, rejection, or escalation..."
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none disabled:bg-slate-50"
              />
            </div>

            {isComplianceReadOnly ? (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-xs text-[#6D28D9]">
                <LockGuardIcon className="h-4 w-4 shrink-0" />
                <span>
                  Compliance Officer role has read-only access to reply audit trails and
                  policy settings. Switch role to Support Lead or Admin to send or edit.
                </span>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAction("edit-send")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                >
                  <SendPlaneIcon className="h-3.5 w-3.5" />
                  Edit and Send
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAction("approve-send")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  <CheckCircleOutlineIcon className="h-3.5 w-3.5" />
                  Approve and Send
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAction("request-revision")}
                  className="inline-flex h-9 items-center rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-[#B45309] hover:bg-amber-100 disabled:opacity-60"
                >
                  Request Revision
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAction("escalate")}
                  className="inline-flex h-9 items-center rounded-lg border border-violet-300 bg-violet-50 px-3 text-xs font-semibold text-[#6D28D9] hover:bg-violet-100 disabled:opacity-60"
                >
                  Escalate
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAction("reject")}
                  className="inline-flex h-9 items-center rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-semibold text-[#B91C1C] hover:bg-red-100 disabled:opacity-60"
                >
                  Reject
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Right: Evidence + Risk Breakdown */}
        <div className="space-y-6 lg:col-span-5">
          {/* Risk Breakdown */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Risk Assessment ({reply.riskScore}/100)
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {reply.riskAssessment?.aiSummary || reply.aiExplanation}
            </p>
            {riskBreakdown.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {riskBreakdown.map((item, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-slate-900">
                      <span>{item.factor}</span>
                      <span className="text-[#B91C1C] tabular-nums">+{item.points} pts</span>
                    </div>
                    <p className="mt-1 text-slate-600">{item.reason}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-xl border border-green-200 bg-green-50/70 p-3 text-xs font-medium text-[#15803D]">
                Zero policy risk penalties triggered.
              </p>
            )}
          </section>

          {/* Evidence Sources */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <KnowledgeBookIcon className="h-4 w-4 text-[#2563EB]" />
              Grounded Evidence Sources ({reply.evidences.length})
            </h2>
            <div className="mt-3 space-y-2.5">
              {reply.evidences.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{ev.referenceLabel}</span>
                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                      {ev.sourceType}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{ev.summary}</p>
                </div>
              ))}
              {reply.evidences.length === 0 && (
                <p className="text-xs text-slate-500">
                  Baseline historical record without attached lookup snapshots.
                </p>
              )}
            </div>
          </section>

          {/* Linked Order Quick Card */}
          {reply.order && (
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <PackageOrderIcon className="h-4 w-4 text-[#2563EB]" />
                Order Context: {reply.order.orderNumber}
              </h2>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <dt className="text-slate-500">Product</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {reply.order.productName}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <dt className="text-slate-500">Order Status</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {reply.order.status}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <dt className="text-slate-500">Confirmed Delivery ETA</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {reply.order.confirmedDeliveryDate || "Not yet confirmed"}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <dt className="text-slate-500">Refund Status</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {reply.order.refundRequests?.[0]
                      ? `${reply.order.refundRequests[0].status} (₹${reply.order.refundRequests[0].requestedAmount.toLocaleString(
                          "en-IN"
                        )})`
                      : "None"}
                  </dd>
                </div>
              </dl>
            </section>
          )}
        </div>
      </div>

      {/* 14 Validation Results + 16 Checkable Claims */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Deterministic & Policy Validation Checks ({reply.validationResults.length})
            </h2>
            <span className="text-xs text-slate-500">
              {failedValidations.length} failed · {warningValidations.length} warning
            </span>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {reply.validationResults.map((v) => (
              <div key={v.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">{v.ruleName}</span>
                    <span className="text-[11px] text-slate-400">{v.evidenceSource}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{v.explanation}</p>
                </div>
                <div className="shrink-0">
                  <ValidationBadge status={v.status} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-bold text-slate-900">
            Checkable Claims Extracted ({reply.claims.length})
          </h2>
          <div className="mt-4 divide-y divide-slate-100">
            {reply.claims.map((claim) => (
              <div key={claim.id} className="py-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">{claim.claimName}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {Math.round(claim.confidence * 100)}% conf.
                  </span>
                </div>
                <p className="mt-0.5 font-medium text-slate-900">
                  {claim.extractedValue}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
