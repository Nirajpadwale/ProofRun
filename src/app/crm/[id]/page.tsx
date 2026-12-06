"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useSession } from "@/components/layout/SessionProvider";
import { useToast } from "@/components/layout/ToastProvider";
import { CrmSubNav } from "@/components/crm/CrmSubNav";
import { RiskBadge, StatusBadge, ValidationBadge } from "@/components/ui/Badge";
import {
  BriefcaseDealIcon,
  CheckCircleOutlineIcon,
  ClockOutlineIcon,
  DatabaseSyncIcon,
  LockGuardIcon,
  ShieldWarningIcon,
} from "@/components/ui/Icons";
import { CRM_DEAL_STAGES } from "@/lib/types";

interface CrmDetail {
  id: string;
  updateType: string;
  rawInputText: string;
  accountNameRaw: string;
  contactNameRaw: string;
  contactEmailRaw: string;
  dealCodeRaw: string;
  dealNameRaw: string;
  proposedDealValue: number;
  proposedStage: string;
  proposedCloseDate: string;
  evidenceProvided: string;
  beforeSnapshotJson: string;
  afterSnapshotJson: string;
  suggestedCorrectionJson: string;
  appliedChangesSummary: string;
  status: string;
  riskScore: number;
  riskLevel: string;
  aiExplanation: string;
  issuesFoundJson: string;
  affectsForecasting: boolean;
  createdAt: string;
  appliedAt: string | null;
  account: { accountCode: string; name: string; industry: string } | null;
  contact: { name: string; email: string; title: string } | null;
  deal: {
    dealCode: string;
    dealName: string;
    dealValue: number;
    stage: string;
    expectedCloseDate: string;
    hasSignedProposal: boolean;
    nextAction: string;
    ownerEmployee: { name: string } | null;
  } | null;
  claims: Array<{
    id: string;
    claimKey: string;
    claimName: string;
    currentValue: string;
    proposedValue: string;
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
    currentValue: string;
    proposedValue: string;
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
}

export default function CrmDetailPage() {
  const params = useParams<{ id: string }>();
  const updateId = params?.id;
  const { user } = useSession();
  const { addToast } = useToast();

  const [crmUpdate, setCrmUpdate] = useState<CrmDetail | null>(null);
  const [employees, setEmployees] = useState<
    Array<{ id: string; name: string; roleTitle: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [editStage, setEditStage] = useState("");
  const [editValue, setEditValue] = useState("");
  const [editCloseDate, setEditCloseDate] = useState("");
  const [editOwner, setEditOwner] = useState("");
  const [editNextAction, setEditNextAction] = useState("");
  const [editLossReason, setEditLossReason] = useState("");
  const [comment, setComment] = useState("");

  const syncFormState = (u: CrmDetail) => {
    setEditStage(u.proposedStage || u.deal?.stage || "Qualified");
    setEditValue(String(u.proposedDealValue || u.deal?.dealValue || 0));
    setEditCloseDate(u.proposedCloseDate || u.deal?.expectedCloseDate || "");
    setEditOwner(u.deal?.ownerEmployee?.name || "");
    setEditNextAction(u.deal?.nextAction || "");
  };

  useEffect(() => {
    if (!updateId) return;
    let active = true;
    fetch(`/api/crm/updates/${updateId}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.crmUpdate) {
          setCrmUpdate(data.crmUpdate);
          setEmployees(data.employees ?? []);
          syncFormState(data.crmUpdate);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [updateId]);

  const handleAction = async (
    endpoint: "approve" | "edit-apply" | "reject" | "request-revision" | "escalate"
  ) => {
    if (!crmUpdate) return;
    setSubmitting(true);
    try {
      const parsedVal = Number.parseFloat(editValue);
      const body =
        endpoint === "edit-apply"
          ? {
              dealStage: editStage,
              dealValue: Number.isFinite(parsedVal) ? parsedVal : undefined,
              expectedCloseDate: editCloseDate,
              dealOwner: editOwner,
              nextAction: editNextAction,
              lossReason: editLossReason,
              comment,
            }
          : { comment };

      const res = await fetch(`/api/crm/updates/${crmUpdate.id}/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "CRM reviewer action could not be completed.");
      }

      setCrmUpdate(data.crmUpdate);
      syncFormState(data.crmUpdate);
      setComment("");
      addToast({
        title: `CRM Update updated: ${data.crmUpdate.status.replace(/_/g, " ")}`,
        description:
          endpoint === "approve" || endpoint === "edit-apply"
            ? "Live CRM record updated and audit trail saved."
            : "Decision recorded in CRM audit trail.",
        variant:
          data.crmUpdate.status === "APPLIED"
            ? "success"
            : data.crmUpdate.status === "REJECTED"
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
        <CrmSubNav />
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!crmUpdate) {
    return (
      <div className="space-y-6">
        <CrmSubNav />
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <h1 className="text-lg font-bold text-slate-900">CRM update request not found</h1>
          <Link
            href="/crm/reviews"
            className="mt-4 inline-flex rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white"
          >
            Back to CRM Inbox
          </Link>
        </div>
      </div>
    );
  }

  let issuesFound: string[] = [];
  try {
    issuesFound = JSON.parse(crmUpdate.issuesFoundJson || "[]");
  } catch {
    issuesFound = [];
  }

  let riskBreakdown: Array<{ factor: string; points: number; reason: string }> = [];
  try {
    riskBreakdown = JSON.parse(crmUpdate.riskAssessment?.breakdownJson || "[]");
  } catch {
    riskBreakdown = [];
  }

  let suggestion = "";
  try {
    const parsedSug = JSON.parse(crmUpdate.suggestedCorrectionJson || "{}");
    suggestion = parsedSug.suggestion || "";
  } catch {
    suggestion = "";
  }

  const flaggedChecks = crmUpdate.validationResults.filter((v) => v.status !== "PASSED");
  const isApplied = crmUpdate.status === "APPLIED";
  const isSalesRep = user?.role === "SALES_REPRESENTATIVE";
  const isReadOnlyRole =
    user?.role === "COMPLIANCE_OFFICER" ||
    user?.role === "SUPPORT_AGENT" ||
    user?.role === "FINANCE_REVIEWER";

  return (
    <div className="space-y-6">
      <CrmSubNav />

      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={crmUpdate.status} />
              <RiskBadge level={crmUpdate.riskLevel} score={crmUpdate.riskScore} />
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#1D4ED8]">
                {crmUpdate.updateType}
              </span>
              {crmUpdate.affectsForecasting && (
                <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-[#6D28D9]">
                  Forecast-Impacting
                </span>
              )}
            </div>
            <h1 className="mt-2.5 text-xl font-bold text-slate-900">
              {crmUpdate.account?.name || crmUpdate.accountNameRaw}
              {crmUpdate.deal?.dealCode
                ? ` · ${crmUpdate.deal.dealCode} (${crmUpdate.deal.dealName})`
                : crmUpdate.dealCodeRaw
                  ? ` · ${crmUpdate.dealCodeRaw}`
                  : ""}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{crmUpdate.aiExplanation}</p>
          </div>

          <Link
            href={`/crm/${crmUpdate.id}/audit`}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ClockOutlineIcon className="h-4 w-4 text-slate-500" />
            View CRM Audit Trail
          </Link>
        </div>

        {isApplied ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-green-200 bg-green-50/70 px-4 py-3 text-xs text-[#15803D]">
            <CheckCircleOutlineIcon className="h-4 w-4 shrink-0" />
            <span className="font-semibold">{crmUpdate.appliedChangesSummary}</span>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-[#B45309]">
            <LockGuardIcon className="h-4 w-4 shrink-0" />
            <span className="font-semibold">
              {crmUpdate.appliedChangesSummary ||
                "Live CRM records remain unchanged until authorized approval."}
            </span>
          </div>
        )}
      </div>

      {/* Main Split: Original Input + Side-by-Side Current vs Proposed + Reviewer Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Original Input */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <BriefcaseDealIcon className="h-4 w-4 text-[#2563EB]" />
              Original Sales Notes / Change Request
            </h2>
            <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-800">
              {crmUpdate.rawInputText}
            </p>

            {issuesFound.length > 0 && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
                <p className="flex items-center gap-2 text-xs font-bold text-[#B91C1C]">
                  <ShieldWarningIcon className="h-4 w-4" />
                  {issuesFound.length} Failed / Flagged CRM Check(s)
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-red-800">
                  {issuesFound.map((issue, i) => (
                    <li key={i}>{issue}</li>
                  ))}
                </ul>
              </div>
            )}

            {suggestion && !isApplied && (
              <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-xs text-slate-800">
                <p className="font-bold text-[#1D4ED8]">ProofRun Suggested Corrected Action</p>
                <p className="mt-1 leading-relaxed">{suggestion}</p>
              </div>
            )}
          </section>

          {/* Side-by-Side Current vs Proposed CRM Values */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <DatabaseSyncIcon className="h-4 w-4 text-[#2563EB]" />
              Current CRM Record vs Proposed Changes
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs">
                <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  Current Live CRM Record
                </p>
                <dl className="mt-3 space-y-2">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Account</dt>
                    <dd className="font-semibold text-slate-900">
                      {crmUpdate.account?.name || "New / Unmatched"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Deal</dt>
                    <dd className="font-semibold text-slate-900">
                      {crmUpdate.deal?.dealCode || "Unlinked"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Current Stage</dt>
                    <dd className="font-semibold text-slate-900">
                      {crmUpdate.deal?.stage || "None"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Current Value</dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">
                      {crmUpdate.deal
                        ? `₹${crmUpdate.deal.dealValue.toLocaleString("en-IN")}`
                        : "None"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Close Date</dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">
                      {crmUpdate.deal?.expectedCloseDate || "None"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Owner</dt>
                    <dd className="font-semibold text-slate-900">
                      {crmUpdate.deal?.ownerEmployee?.name || "None"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 text-xs">
                <p className="text-[11px] font-bold tracking-wider text-[#1D4ED8] uppercase">
                  AI-Proposed CRM Changes
                </p>
                <dl className="mt-3 space-y-2">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">Account</dt>
                    <dd className="font-semibold text-slate-900">
                      {crmUpdate.accountNameRaw || "Unmatched"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">Contact</dt>
                    <dd className="font-semibold text-slate-900">
                      {crmUpdate.contactNameRaw || "None"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">Proposed Stage</dt>
                    <dd className="font-semibold text-[#1D4ED8]">
                      {crmUpdate.proposedStage || "Unchanged"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">Proposed Value</dt>
                    <dd className="font-semibold text-[#1D4ED8] tabular-nums">
                      {crmUpdate.proposedDealValue > 0
                        ? `₹${crmUpdate.proposedDealValue.toLocaleString("en-IN")}`
                        : "Unchanged"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">Close Date</dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">
                      {crmUpdate.proposedCloseDate || "Unchanged"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">Evidence Status</dt>
                    <dd className="max-w-[160px] truncate font-semibold text-slate-900">
                      {crmUpdate.evidenceProvided}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>

          {/* Editable Reviewer Overrides & Action Controls */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Reviewer Verification & Edit Controls
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Approve the proposal as-is or edit fields before applying to the CRM database.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p
                  id="crm-deal-stage-label"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Deal Stage
                </p>
                <div
                  role="group"
                  aria-labelledby="crm-deal-stage-label"
                  className="mt-1 flex flex-wrap gap-1"
                >
                  {CRM_DEAL_STAGES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={isReadOnlyRole || submitting}
                      onClick={() => setEditStage(st)}
                      className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                        editStage === st
                          ? "border-[#2563EB] bg-blue-50 text-[#1D4ED8]"
                          : "border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-deal-value"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Deal Value (₹)
                </label>
                <input
                  id="edit-deal-value"
                  type="number"
                  min={0}
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  disabled={isReadOnlyRole || submitting}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-close-date"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Expected Close Date
                </label>
                <input
                  id="edit-close-date"
                  type="date"
                  value={editCloseDate}
                  onChange={(e) => setEditCloseDate(e.target.value)}
                  disabled={isReadOnlyRole || submitting}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-owner"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Active Deal Owner
                </label>
                <input
                  id="edit-owner"
                  type="text"
                  list="crm-active-owners"
                  value={editOwner}
                  onChange={(e) => setEditOwner(e.target.value)}
                  disabled={isReadOnlyRole || submitting}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
                <datalist id="crm-active-owners">
                  {employees.map((e) => (
                    <option key={e.id} value={e.name} />
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="edit-next-action"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Next Action
                </label>
                <input
                  id="edit-next-action"
                  type="text"
                  value={editNextAction}
                  onChange={(e) => setEditNextAction(e.target.value)}
                  disabled={isReadOnlyRole || submitting}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-loss-reason"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Loss Reason (Required if Lost)
                </label>
                <input
                  id="edit-loss-reason"
                  type="text"
                  value={editLossReason}
                  onChange={(e) => setEditLossReason(e.target.value)}
                  disabled={isReadOnlyRole || submitting}
                  placeholder="Optional unless setting stage = Lost"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-3">
              <label
                htmlFor="crm-reviewer-comment"
                className="block text-xs font-semibold text-slate-700"
              >
                Reviewer Comment / Audit Note (Optional)
              </label>
              <input
                id="crm-reviewer-comment"
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                disabled={isReadOnlyRole || submitting}
                placeholder="Reason for approval, edit, rejection, or escalation..."
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            {isReadOnlyRole && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-[#92400E]">
                Switch role in the top menu to <strong>Sales Manager</strong>,{" "}
                <strong>Sales Director</strong>, or <strong>Admin</strong> to approve or apply
                CRM changes.
              </div>
            )}

            {isSalesRep && (
              <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-[#1D4ED8]">
                Sales Representative role cannot approve deal-value increases above policy
                threshold or sensitive closures. Switch to Sales Manager, Sales Director, or
                Admin to apply.
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isReadOnlyRole || submitting}
                onClick={() => handleAction("approve")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 text-xs font-semibold text-white hover:bg-green-800 disabled:opacity-60"
              >
                <CheckCircleOutlineIcon className="h-3.5 w-3.5" />
                Approve and Apply
              </button>
              <button
                type="button"
                disabled={isReadOnlyRole || submitting}
                onClick={() => handleAction("edit-apply")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                Edit and Apply
              </button>
              <button
                type="button"
                disabled={isReadOnlyRole || submitting}
                onClick={() => handleAction("request-revision")}
                className="inline-flex h-9 items-center rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-[#B45309] hover:bg-amber-100 disabled:opacity-60"
              >
                Request Revision
              </button>
              <button
                type="button"
                disabled={isReadOnlyRole || submitting}
                onClick={() => handleAction("escalate")}
                className="inline-flex h-9 items-center rounded-lg border border-violet-300 bg-violet-50 px-3 text-xs font-semibold text-[#6D28D9] hover:bg-violet-100 disabled:opacity-60"
              >
                Escalate
              </button>
              <button
                type="button"
                disabled={isReadOnlyRole || submitting}
                onClick={() => handleAction("reject")}
                className="inline-flex h-9 items-center rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-semibold text-[#B91C1C] hover:bg-red-100 disabled:opacity-60"
              >
                Reject
              </button>
            </div>
          </section>
        </div>

        {/* Right: Risk Breakdown + Evidence Sources */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              CRM Risk Assessment ({crmUpdate.riskScore}/100)
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {crmUpdate.riskAssessment?.aiSummary || crmUpdate.aiExplanation}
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
                Zero policy penalties triggered.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              CRM Evidence Sources ({crmUpdate.evidences.length})
            </h2>
            <div className="mt-3 space-y-2.5">
              {crmUpdate.evidences.map((ev) => (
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
            </div>
          </section>
        </div>
      </div>

      {/* Claim-by-Claim Validation Table (16 Claims + 14 Policy Rules) */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            Claim-by-Claim Validation Matrix ({crmUpdate.validationResults.length} Policy
            Rules)
          </h2>
          <span className="text-xs text-slate-500">
            {flaggedChecks.length} flagged · {crmUpdate.claims.length} claims checked
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <caption className="sr-only">
              Claim-by-claim CRM validation matrix comparing proposed values against CRM policy
              rules
            </caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-600">
                <th scope="col" className="px-3 py-2.5">
                  Rule / Claim
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Current Value
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Proposed Value
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Status
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Evidence Source
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Explanation
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Severity
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {crmUpdate.validationResults.map((v) => (
                <tr key={v.id}>
                  <td className="px-3 py-3 font-semibold text-slate-900">
                    <p>{v.ruleName}</p>
                    <p className="text-[11px] font-normal text-slate-500">{v.claimName}</p>
                  </td>
                  <td className="px-3 py-3 text-slate-600">{v.currentValue}</td>
                  <td className="px-3 py-3 font-medium text-slate-900">{v.proposedValue}</td>
                  <td className="px-3 py-3">
                    <ValidationBadge status={v.status} />
                  </td>
                  <td className="px-3 py-3 text-slate-500">{v.evidenceSource}</td>
                  <td className="max-w-sm px-3 py-3 text-slate-600">{v.explanation}</td>
                  <td className="px-3 py-3 font-semibold text-slate-700">{v.severity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
