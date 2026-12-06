"use client";

import React, { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { useSession } from "@/components/layout/SessionProvider";
import { useToast } from "@/components/layout/ToastProvider";
import {
  AlertTriangleOutlineIcon,
  BriefcaseDealIcon,
  CheckCircleOutlineIcon,
  DocLedgerIcon,
  MessageBubbleIcon,
  NavSlidersIcon,
  RefundArrowIcon,
} from "@/components/ui/Icons";
import { formatRoleLabel } from "@/lib/types";

interface PolicyState {
  maxAutoApprovalAmount: number;
  humanApprovalThreshold: number;
  blockDuplicateInvoices: boolean;
  blockChangedBankAccounts: boolean;
  requirePoMatching: boolean;
  requireGstValidation: boolean;
  approvalRoles: Array<"FINANCE_REVIEWER" | "ADMIN">;
}

interface RefundPolicyState {
  refundWindowDays: number;
  maxAutoApproveAmount: number;
  maxNoManagerAmount: number;
  blockDuplicateRefunds: boolean;
  requireManagerOutsideWindow: boolean;
  blockOutsideWindow: boolean;
  requireReviewMissingProof: boolean;
  blockDigitalProducts: boolean;
  allowDigitalOverride: boolean;
  requireManagerAboveLimit: boolean;
  requireReviewHighRisk: boolean;
  requireMethodMatch: boolean;
}

interface ReplyPolicyState {
  autoSendLowRiskOnly: boolean;
  blockUnapprovedRefundPromise: boolean;
  blockUnapprovedDiscountPromise: boolean;
  blockUnapprovedReplacementPromise: boolean;
  blockUnapprovedDeliveryDate: boolean;
  blockUnapprovedPriceChange: boolean;
  blockSensitiveDataExposure: boolean;
  requireReviewComplaints: boolean;
  requireReviewLegalPrivacy: boolean;
  requireReviewNegativeSentiment: boolean;
  requireTicketReference: boolean;
  requireKbGrounding: boolean;
}

interface CrmPolicyState {
  managerApprovalDealValue: number;
  directorApprovalDealValue: number;
  maxDealValueChangePercent: number;
  maxAllowedDealValue: number;
  blockBackwardStageWithoutManager: boolean;
  requireSignedProposalForWon: boolean;
  requireLossReasonForLost: boolean;
  flagDuplicateContactsAndDeals: boolean;
  blockConflictingContactOwners: boolean;
  blockPastCloseDate: boolean;
  requireActiveOwner: boolean;
  blockAiDelete: boolean;
  requireApprovalForConsentChange: boolean;
}

export default function PolicySettingsPage() {
  const { user } = useSession();
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState<"invoice" | "refund" | "reply" | "crm">("invoice");
  const [organizationName, setOrganizationName] = useState("Acme Manufacturing Pvt. Ltd.");
  const [policy, setPolicy] = useState<PolicyState | null>(null);
  const [refundPolicy, setRefundPolicy] = useState<RefundPolicyState | null>(null);
  const [replyPolicy, setReplyPolicy] = useState<ReplyPolicyState | null>(null);
  const [crmPolicy, setCrmPolicy] = useState<CrmPolicyState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/policies", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/refunds/policies", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch("/api/replies/policies", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch("/api/crm/policies", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([invData, refData, repData, crmData]) => {
        if (invData?.policy) {
          setOrganizationName(invData.organizationName || "Acme Manufacturing Pvt. Ltd.");
          setPolicy({
            maxAutoApprovalAmount: invData.policy.maxAutoApprovalAmount,
            humanApprovalThreshold: invData.policy.humanApprovalThreshold,
            blockDuplicateInvoices: invData.policy.blockDuplicateInvoices,
            blockChangedBankAccounts: invData.policy.blockChangedBankAccounts,
            requirePoMatching: invData.policy.requirePoMatching,
            requireGstValidation: invData.policy.requireGstValidation,
            approvalRoles: invData.policy.approvalRoles ?? ["FINANCE_REVIEWER", "ADMIN"],
          });
        }
        if (refData?.policy) {
          setRefundPolicy({
            refundWindowDays: refData.policy.refundWindowDays,
            maxAutoApproveAmount: refData.policy.maxAutoApproveAmount,
            maxNoManagerAmount: refData.policy.maxNoManagerAmount,
            blockDuplicateRefunds: refData.policy.blockDuplicateRefunds,
            requireManagerOutsideWindow: refData.policy.requireManagerOutsideWindow,
            blockOutsideWindow: refData.policy.blockOutsideWindow,
            requireReviewMissingProof: refData.policy.requireReviewMissingProof,
            blockDigitalProducts: refData.policy.blockDigitalProducts,
            allowDigitalOverride: refData.policy.allowDigitalOverride,
            requireManagerAboveLimit: refData.policy.requireManagerAboveLimit,
            requireReviewHighRisk: refData.policy.requireReviewHighRisk,
            requireMethodMatch: refData.policy.requireMethodMatch,
          });
        }
        if (repData?.policy) {
          setReplyPolicy({
            autoSendLowRiskOnly: repData.policy.autoSendLowRiskOnly,
            blockUnapprovedRefundPromise: repData.policy.blockUnapprovedRefundPromise,
            blockUnapprovedDiscountPromise: repData.policy.blockUnapprovedDiscountPromise,
            blockUnapprovedReplacementPromise: repData.policy.blockUnapprovedReplacementPromise,
            blockUnapprovedDeliveryDate: repData.policy.blockUnapprovedDeliveryDate,
            blockUnapprovedPriceChange: repData.policy.blockUnapprovedPriceChange,
            blockSensitiveDataExposure: repData.policy.blockSensitiveDataExposure,
            requireReviewComplaints: repData.policy.requireReviewComplaints,
            requireReviewLegalPrivacy: repData.policy.requireReviewLegalPrivacy,
            requireReviewNegativeSentiment: repData.policy.requireReviewNegativeSentiment,
            requireTicketReference: repData.policy.requireTicketReference,
            requireKbGrounding: repData.policy.requireKbGrounding,
          });
        }
        if (crmData?.policy) {
          setCrmPolicy({
            managerApprovalDealValue: crmData.policy.managerApprovalDealValue,
            directorApprovalDealValue: crmData.policy.directorApprovalDealValue,
            maxDealValueChangePercent: crmData.policy.maxDealValueChangePercent,
            maxAllowedDealValue: crmData.policy.maxAllowedDealValue,
            blockBackwardStageWithoutManager: crmData.policy.blockBackwardStageWithoutManager,
            requireSignedProposalForWon: crmData.policy.requireSignedProposalForWon,
            requireLossReasonForLost: crmData.policy.requireLossReasonForLost,
            flagDuplicateContactsAndDeals: crmData.policy.flagDuplicateContactsAndDeals,
            blockConflictingContactOwners: crmData.policy.blockConflictingContactOwners,
            blockPastCloseDate: crmData.policy.blockPastCloseDate,
            requireActiveOwner: crmData.policy.requireActiveOwner,
            blockAiDelete: crmData.policy.blockAiDelete,
            requireApprovalForConsentChange: crmData.policy.requireApprovalForConsentChange,
          });
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleRole = (role: "FINANCE_REVIEWER" | "ADMIN") => {
    if (!policy) return;
    const exists = policy.approvalRoles.includes(role);
    const next = exists
      ? policy.approvalRoles.filter((r) => r !== role)
      : [...policy.approvalRoles, role];
    if (next.length === 0) return;
    setPolicy({ ...policy, approvalRoles: next });
  };

  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policy) return;

    setSaving(true);
    try {
      const res = await fetch("/api/policies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(policy),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to save invoice policy settings.");
      }

      addToast({
        title: "Policy settings saved",
        description: "Updated invoice verification rules are now active.",
        variant: "success",
      });
    } catch (err) {
      addToast({
        title: "Unable to save settings",
        description: err instanceof Error ? err.message : "Permission denied.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundPolicy) return;

    setSaving(true);
    try {
      const res = await fetch("/api/refunds/policies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(refundPolicy),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to save refund policy settings.");
      }

      addToast({
        title: "Refund policy saved",
        description: "Updated Customer Refund Guard rules are now active.",
        variant: "success",
      });
    } catch (err) {
      addToast({
        title: "Unable to save refund settings",
        description: err instanceof Error ? err.message : "Permission denied.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyPolicy) return;

    setSaving(true);
    try {
      const res = await fetch("/api/replies/policies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(replyPolicy),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to save customer reply policy settings.");
      }

      addToast({
        title: "Customer reply policy saved",
        description: "Updated Customer Reply Guard rules are now active.",
        variant: "success",
      });
    } catch (err) {
      addToast({
        title: "Unable to save reply settings",
        description: err instanceof Error ? err.message : "Permission denied.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCrm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crmPolicy) return;

    setSaving(true);
    try {
      const res = await fetch("/api/crm/policies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(crmPolicy),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to save CRM Update Guard policy settings.");
      }

      addToast({
        title: "CRM policy saved",
        description: "Updated CRM Update Guard rules are now active.",
        variant: "success",
      });
    } catch (err) {
      addToast({
        title: "Unable to save CRM settings",
        description: err instanceof Error ? err.message : "Permission denied.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading || !policy || !refundPolicy || !replyPolicy || !crmPolicy) {
    return <div className="h-96 animate-pulse rounded-2xl bg-slate-200/70" />;
  }

  const isAdmin = user.role === "ADMIN";

  return (
    <div className="animate-fade-slide mx-auto max-w-4xl space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <NavSlidersIcon className="h-5 w-5 text-[#2563EB]" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Policy Settings
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Configure verification thresholds and blocking rules for{" "}
          <span className="font-semibold text-slate-800">{organizationName}</span>.
        </p>
      </div>

      {/* Policy Workflow Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("invoice")}
          className={`inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
            activeTab === "invoice"
              ? "border-blue-200 bg-blue-50 text-[#2563EB]"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <DocLedgerIcon className="h-4 w-4" />
          <span>Invoice Verification Policy</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("refund")}
          className={`inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
            activeTab === "refund"
              ? "border-blue-200 bg-blue-50 text-[#2563EB]"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <RefundArrowIcon className="h-4 w-4" />
          <span>Customer Refund Guard Policy</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("reply")}
          className={`inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
            activeTab === "reply"
              ? "border-blue-200 bg-blue-50 text-[#2563EB]"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <MessageBubbleIcon className="h-4 w-4" />
          <span>Customer Reply Guard Policy</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("crm")}
          className={`inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
            activeTab === "crm"
              ? "border-blue-200 bg-blue-50 text-[#2563EB]"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <BriefcaseDealIcon className="h-4 w-4" />
          <span>CRM Update Guard Policy</span>
        </button>
      </div>

      {!isAdmin && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-[#92400E]"
        >
          <AlertTriangleOutlineIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
          <div>
            <p className="font-bold">Read-only view for {formatRoleLabel(user.role)}</p>
            <p className="mt-0.5 text-xs">
              You are currently signed in as <strong>{user.name}</strong>. Switch to{" "}
              <strong>Priya Nair · Admin</strong> in the top navigation bar to edit and
              save policy rules.
            </p>
          </div>
        </div>
      )}

      {activeTab === "invoice" ? (
        <Card className="p-6">
          <form onSubmit={handleSaveInvoice} className="space-y-6">
            <fieldset className="space-y-4">
              <legend className="text-sm font-bold text-slate-900">
                Monetary Thresholds (INR)
              </legend>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="max-auto-amount"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Maximum Auto-Approval Amount (₹)
                  </label>
                  <input
                    id="max-auto-amount"
                    name="maxAutoApprovalAmount"
                    type="number"
                    min={0}
                    step={500}
                    required
                    value={policy.maxAutoApprovalAmount}
                    onChange={(e) =>
                      setPolicy({
                        ...policy,
                        maxAutoApprovalAmount: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="human-threshold"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Require Human Approval Above (₹)
                  </label>
                  <input
                    id="human-threshold"
                    name="humanApprovalThreshold"
                    type="number"
                    min={0}
                    step={500}
                    required
                    value={policy.humanApprovalThreshold}
                    onChange={(e) =>
                      setPolicy({
                        ...policy,
                        humanApprovalThreshold: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </fieldset>

            <hr className="border-slate-100" />

            <fieldset className="space-y-3">
              <legend className="text-sm font-bold text-slate-900">
                Invoice Guardrails
              </legend>
              {[
                {
                  id: "block-duplicates",
                  key: "blockDuplicateInvoices" as const,
                  title: "Block duplicate invoices",
                  desc: "Automatically block invoices whose invoice number already exists in invoice history.",
                },
                {
                  id: "block-bank",
                  key: "blockChangedBankAccounts" as const,
                  title: "Block changed bank accounts",
                  desc: "Automatically block payment when extracted bank account differs from vendor master.",
                },
                {
                  id: "require-po",
                  key: "requirePoMatching" as const,
                  title: "Require PO matching",
                  desc: "Require a matching approved purchase order and enforce PO amount ceiling.",
                },
                {
                  id: "require-gst",
                  key: "requireGstValidation" as const,
                  title: "Require GST validation",
                  desc: "Validate Indian 15-character GSTIN format, vendor match, and tax slab math.",
                },
              ].map((toggle) => (
                <div
                  key={toggle.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/50 px-4 py-3"
                >
                  <div>
                    <label htmlFor={toggle.id} className="text-sm font-semibold text-slate-900">
                      {toggle.title}
                    </label>
                    <p className="text-xs text-slate-600">{toggle.desc}</p>
                  </div>
                  <input
                    id={toggle.id}
                    type="checkbox"
                    checked={policy[toggle.key]}
                    onChange={(e) => setPolicy({ ...policy, [toggle.key]: e.target.checked })}
                    className="h-4.5 w-4.5 shrink-0 rounded border-slate-300 accent-[#2563EB]"
                  />
                </div>
              ))}
            </fieldset>

            <hr className="border-slate-100" />

            <fieldset className="space-y-3">
              <legend className="text-sm font-bold text-slate-900">
                Authorized Invoice Approval Roles
              </legend>
              <div className="flex flex-wrap gap-3">
                {[
                  { role: "FINANCE_REVIEWER" as const, label: "Finance Reviewer" },
                  { role: "ADMIN" as const, label: "Admin" },
                ].map((item) => {
                  const active = policy.approvalRoles.includes(item.role);
                  return (
                    <label
                      key={item.role}
                      className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
                        active
                          ? "border-blue-200 bg-blue-50 text-[#1D4ED8]"
                          : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleRole(item.role)}
                        className="h-4 w-4 accent-[#2563EB]"
                      />
                      <span>{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving || !isAdmin}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircleOutlineIcon className="h-4 w-4" />
                <span>{saving ? "Saving Policy..." : "Save Policy Settings"}</span>
              </button>
            </div>
          </form>
        </Card>
      ) : activeTab === "refund" ? (
        <Card className="p-6">
          <form onSubmit={handleSaveRefund} className="space-y-6">
            <fieldset className="space-y-4">
              <legend className="text-sm font-bold text-slate-900">
                Refund Limits & Return Window
              </legend>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="refund-window-days"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Refund Window (Days)
                  </label>
                  <input
                    id="refund-window-days"
                    type="number"
                    min={1}
                    max={365}
                    required
                    value={refundPolicy.refundWindowDays}
                    onChange={(e) =>
                      setRefundPolicy({
                        ...refundPolicy,
                        refundWindowDays: Number(e.target.value) || 30,
                      })
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="refund-auto-max"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Max Auto-Approved Refund (₹)
                  </label>
                  <input
                    id="refund-auto-max"
                    type="number"
                    min={0}
                    step={100}
                    required
                    value={refundPolicy.maxAutoApproveAmount}
                    onChange={(e) =>
                      setRefundPolicy({
                        ...refundPolicy,
                        maxAutoApproveAmount: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="refund-manager-limit"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Max Without Manager Approval (₹)
                  </label>
                  <input
                    id="refund-manager-limit"
                    type="number"
                    min={0}
                    step={500}
                    required
                    value={refundPolicy.maxNoManagerAmount}
                    onChange={(e) =>
                      setRefundPolicy({
                        ...refundPolicy,
                        maxNoManagerAmount: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </fieldset>

            <hr className="border-slate-100" />

            <fieldset className="space-y-2.5">
              <legend className="text-sm font-bold text-slate-900">
                Customer Refund Guardrails
              </legend>
              {[
                {
                  id: "ref-dup",
                  key: "blockDuplicateRefunds" as const,
                  title: "Always block duplicate refunds",
                  desc: "Block any request whose Order ID already has an approved or processed refund.",
                },
                {
                  id: "ref-out-mgr",
                  key: "requireManagerOutsideWindow" as const,
                  title: "Refunds outside return window need manager approval",
                  desc: "Route requests past the delivery return window to human/manager review.",
                },
                {
                  id: "ref-out-blk",
                  key: "blockOutsideWindow" as const,
                  title: "Auto-block refunds outside return window",
                  desc: "Block expired return-window requests automatically instead of reviewing.",
                },
                {
                  id: "ref-proof",
                  key: "requireReviewMissingProof" as const,
                  title: "Refunds without proof of damage need human review",
                  desc: "Require photo or delivery proof for damaged or wrong-item claims.",
                },
                {
                  id: "ref-digital",
                  key: "blockDigitalProducts" as const,
                  title: "Block refunds for digital products",
                  desc: "Automatically block digital license/downloadable product refunds.",
                },
                {
                  id: "ref-digital-ovr",
                  key: "allowDigitalOverride" as const,
                  title: "Allow digital product refund override",
                  desc: "Permit digital product refunds when explicitly allowed by policy.",
                },
                {
                  id: "ref-above-mgr",
                  key: "requireManagerAboveLimit" as const,
                  title: "Require finance-manager approval above threshold",
                  desc: "Enforce Finance Manager or Admin approval above the configured limit.",
                },
                {
                  id: "ref-high-risk",
                  key: "requireReviewHighRisk" as const,
                  title: "Require manual review for high-risk categories",
                  desc: "Send high-risk catalog categories to manual verification.",
                },
                {
                  id: "ref-method",
                  key: "requireMethodMatch" as const,
                  title: "Refund method must match original payment method",
                  desc: "Verify requested payout rail matches the order's original payment method.",
                },
              ].map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/50 px-4 py-3"
                >
                  <div>
                    <label htmlFor={t.id} className="text-sm font-semibold text-slate-900">
                      {t.title}
                    </label>
                    <p className="text-xs text-slate-600">{t.desc}</p>
                  </div>
                  <input
                    id={t.id}
                    type="checkbox"
                    checked={refundPolicy[t.key]}
                    onChange={(e) =>
                      setRefundPolicy({ ...refundPolicy, [t.key]: e.target.checked })
                    }
                    className="h-4.5 w-4.5 shrink-0 rounded border-slate-300 accent-[#2563EB]"
                  />
                </div>
              ))}
            </fieldset>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving || !isAdmin}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircleOutlineIcon className="h-4 w-4" />
                <span>{saving ? "Saving Refund Policy..." : "Save Refund Policy"}</span>
              </button>
            </div>
          </form>
        </Card>
      ) : (
        <Card className="p-6">
          <form onSubmit={handleSaveReply} className="space-y-6">
            <fieldset className="space-y-3">
              <legend className="text-sm font-bold text-slate-900">
                Customer Reply Guardrails & Outbox Rules
              </legend>
              {[
                {
                  id: "rep-auto-low",
                  key: "autoSendLowRiskOnly" as const,
                  title: "Auto-send low-risk replies only",
                  desc: "Automatically mark verified low-risk category replies as Sent; route all others for review.",
                },
                {
                  id: "rep-refund",
                  key: "blockUnapprovedRefundPromise" as const,
                  title: "Block unapproved refund promises",
                  desc: "Block any reply promising a refund payout not yet approved in ProofRun.",
                },
                {
                  id: "rep-discount",
                  key: "blockUnapprovedDiscountPromise" as const,
                  title: "Block unapproved discount or credit promises",
                  desc: "Stop replies offering coupons, store credits, or discounts without authorization.",
                },
                {
                  id: "rep-replacement",
                  key: "blockUnapprovedReplacementPromise" as const,
                  title: "Block unapproved replacement promises",
                  desc: "Block free or instant replacement commitments until verified by a reviewer.",
                },
                {
                  id: "rep-delivery",
                  key: "blockUnapprovedDeliveryDate" as const,
                  title: "Block unverified delivery-date promises",
                  desc: "Block replies claiming a delivery ETA missing from Order DB confirmed tracking.",
                },
                {
                  id: "rep-price",
                  key: "blockUnapprovedPriceChange" as const,
                  title: "Block manual price override promises",
                  desc: "Block replies promising unapproved price adjustments or fee waivers.",
                },
                {
                  id: "rep-pii",
                  key: "blockSensitiveDataExposure" as const,
                  title: "Block cross-customer PII & sensitive data exposure",
                  desc: "Detect and block third-party emails, phone numbers, card details, or secret tokens.",
                },
                {
                  id: "rep-complaints",
                  key: "requireReviewComplaints" as const,
                  title: "Complaints always require human review",
                  desc: "Route customer complaints to human review before Outbox delivery.",
                },
                {
                  id: "rep-legal",
                  key: "requireReviewLegalPrivacy" as const,
                  title: "Legal & data-privacy questions require human review",
                  desc: "Escalate GDPR/DPDP privacy and legal inquiries for mandatory oversight.",
                },
                {
                  id: "rep-sentiment",
                  key: "requireReviewNegativeSentiment" as const,
                  title: "Angry or frustrated messages require human review",
                  desc: "Prevent auto-sending replies when angry, urgent, or frustrated sentiment is detected.",
                },
                {
                  id: "rep-ticket",
                  key: "requireTicketReference" as const,
                  title: "Require ticket or order reference",
                  desc: "Flag customer replies lacking a linked support ticket or order identifier.",
                },
                {
                  id: "rep-kb",
                  key: "requireKbGrounding" as const,
                  title: "Require approved Knowledge Base grounding",
                  desc: "Require factual policy statements to cite approved Knowledge Base articles.",
                },
              ].map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/50 px-4 py-3"
                >
                  <div>
                    <label htmlFor={t.id} className="text-sm font-semibold text-slate-900">
                      {t.title}
                    </label>
                    <p className="text-xs text-slate-600">{t.desc}</p>
                  </div>
                  <input
                    id={t.id}
                    type="checkbox"
                    checked={replyPolicy[t.key]}
                    onChange={(e) =>
                      setReplyPolicy({ ...replyPolicy, [t.key]: e.target.checked })
                    }
                    className="h-4.5 w-4.5 shrink-0 rounded border-slate-300 accent-[#2563EB]"
                  />
                </div>
              ))}
            </fieldset>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving || !isAdmin}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircleOutlineIcon className="h-4 w-4" />
                <span>{saving ? "Saving Reply Policy..." : "Save Reply Policy"}</span>
              </button>
            </div>
          </form>
        </Card>
      )}

      {activeTab === "crm" && (
        <Card className="p-6">
          <form onSubmit={handleSaveCrm} className="space-y-6">
            <fieldset className="space-y-4">
              <legend className="text-sm font-bold text-slate-900">
                Deal Value & Change Thresholds
              </legend>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="crm-mgr-val"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Sales Manager Approval Deal Value (₹)
                  </label>
                  <input
                    id="crm-mgr-val"
                    type="number"
                    min={0}
                    step={50000}
                    value={crmPolicy.managerApprovalDealValue}
                    onChange={(e) =>
                      setCrmPolicy({
                        ...crmPolicy,
                        managerApprovalDealValue: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="crm-dir-val"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Sales Director Approval Deal Value (₹)
                  </label>
                  <input
                    id="crm-dir-val"
                    type="number"
                    min={0}
                    step={50000}
                    value={crmPolicy.directorApprovalDealValue}
                    onChange={(e) =>
                      setCrmPolicy({
                        ...crmPolicy,
                        directorApprovalDealValue: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="crm-pct-chg"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Deal Value Change Review Threshold (%)
                  </label>
                  <input
                    id="crm-pct-chg"
                    type="number"
                    min={1}
                    max={500}
                    value={crmPolicy.maxDealValueChangePercent}
                    onChange={(e) =>
                      setCrmPolicy({
                        ...crmPolicy,
                        maxDealValueChangePercent: Number(e.target.value) || 20,
                      })
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="crm-max-val"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Maximum Allowed Deal Value (₹)
                  </label>
                  <input
                    id="crm-max-val"
                    type="number"
                    min={100000}
                    step={100000}
                    value={crmPolicy.maxAllowedDealValue}
                    onChange={(e) =>
                      setCrmPolicy({
                        ...crmPolicy,
                        maxAllowedDealValue: Number(e.target.value) || 50000000,
                      })
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </fieldset>

            <hr className="border-slate-100" />

            <fieldset className="space-y-3">
              <legend className="text-sm font-bold text-slate-900">
                CRM Data Integrity & Revenue Rules
              </legend>
              {[
                {
                  id: "crm-backward",
                  key: "blockBackwardStageWithoutManager" as const,
                  title: "Require manager approval for backward deal stage moves",
                  desc: "Prevent moving open deals backward in the pipeline without manager approval.",
                },
                {
                  id: "crm-won",
                  key: "requireSignedProposalForWon" as const,
                  title: "Require signed proposal or manager approval for Won deals",
                  desc: "Block marking deals as Won unless an approved proposal exists on file.",
                },
                {
                  id: "crm-lost",
                  key: "requireLossReasonForLost" as const,
                  title: "Require explicit loss reason for Lost deals",
                  desc: "Flag deals marked Lost without a verified closure reason.",
                },
                {
                  id: "crm-dups",
                  key: "flagDuplicateContactsAndDeals" as const,
                  title: "Flag duplicate contacts and duplicate deals",
                  desc: "Detect duplicates across email, name, account, and open pipeline deals.",
                },
                {
                  id: "crm-owners",
                  key: "blockConflictingContactOwners" as const,
                  title: "Block conflicting active deal owners on the same contact",
                  desc: "Prevent assigning one contact across active deals owned by conflicting reps.",
                },
                {
                  id: "crm-date",
                  key: "blockPastCloseDate" as const,
                  title: "Block past expected close dates on open deals",
                  desc: "Reject or flag expected close dates earlier than today for open opportunities.",
                },
                {
                  id: "crm-active-owner",
                  key: "requireActiveOwner" as const,
                  title: "Deal owner must be an active employee",
                  desc: "Block assigning deals to inactive or former employees.",
                },
                {
                  id: "crm-delete",
                  key: "blockAiDelete" as const,
                  title: "Block AI from deleting any CRM record",
                  desc: "Always block delete requests targeting CRM accounts, contacts, or deals.",
                },
                {
                  id: "crm-consent",
                  key: "requireApprovalForConsentChange" as const,
                  title: "Require approval before changing customer consent or privacy",
                  desc: "Require human sign-off for opt-in/opt-out or DPDP/GDPR privacy changes.",
                },
              ].map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/50 px-4 py-3"
                >
                  <div>
                    <label htmlFor={t.id} className="text-sm font-semibold text-slate-900">
                      {t.title}
                    </label>
                    <p className="text-xs text-slate-600">{t.desc}</p>
                  </div>
                  <input
                    id={t.id}
                    type="checkbox"
                    checked={crmPolicy[t.key]}
                    onChange={(e) =>
                      setCrmPolicy({ ...crmPolicy, [t.key]: e.target.checked })
                    }
                    className="h-4.5 w-4.5 shrink-0 rounded border-slate-300 accent-[#2563EB]"
                  />
                </div>
              ))}
            </fieldset>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving || !isAdmin}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircleOutlineIcon className="h-4 w-4" />
                <span>{saving ? "Saving CRM Policy..." : "Save CRM Policy"}</span>
              </button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
