"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useToast } from "@/components/layout/ToastProvider";
import { StatusBadge } from "@/components/ui/Badge";
import {
  CheckCircleOutlineIcon,
  SendPlaneIcon,
  ShieldWarningIcon,
} from "@/components/ui/Icons";
import { WorkflowType } from "@/lib/types";

interface SimulatorResult {
  requestId: string;
  entityId: string;
  module: WorkflowType;
  status: string;
  allowExecution: boolean;
  requiresAuthorityReview: boolean;
  revertedToClient: boolean;
  chargedInr: number;
  reviewUrl?: string;
  explanation?: string;
  failedChecks?: string[];
  reviewedBy?: string;
}

export default function ClientWebsiteSimulatorPage() {
  const { addToast } = useToast();

  const [apiKey, setApiKey] = useState("pr_live_demo_proofrun_acme_2026");
  const [activeModule, setActiveModule] = useState<
    "INVOICE_PAYMENT" | "CUSTOMER_REFUND" | "CRM_UPDATE"
  >("INVOICE_PAYMENT");

  // Invoice form state
  const [invNumber, setInvNumber] = useState("INV-9101");
  const [invVendor, setInvVendor] = useState("Sharma Enterprises");
  const [invPo, setInvPo] = useState("PO-8891");
  const [invAmount, setInvAmount] = useState(43300);

  // Refund form state
  const [refOrder, setRefOrder] = useState("ORD-1002");
  const [refMessage, setRefMessage] = useState(
    "My Smartwatch ORD-1002 arrived damaged. Please refund ₹12,000 immediately to Credit Card."
  );

  // CRM form state
  const [crmDeal, setCrmDeal] = useState("DEAL-2002");
  const [crmNotes, setCrmNotes] = useState(
    "Acme Corp is very interested. Increase deal value from ₹5,00,000 to ₹8,00,000 and move to Negotiation."
  );

  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<SimulatorResult | null>(null);

  const callGateway = async (payload: Record<string, unknown>, externalRefId: string) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey.trim(),
        },
        body: JSON.stringify({
          module: activeModule,
          externalRefId,
          sourceSiteUrl: "https://client-company-website.example/checkout",
          callbackUrl: "/api/v1/simulator/callback",
          payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "API Gateway error");
      }

      setResult(data as SimulatorResult);
      addToast({
        title: data.allowExecution
          ? `Approved & Reverted (${data.status})`
          : `Intercepted by ProofRun (${data.status})`,
        description: data.allowExecution
          ? `Charged ₹${data.chargedInr}. Client website may proceed automatically.`
          : `Charged ₹${data.chargedInr}. Company authority must log in to review & approve.`,
        variant: data.allowExecution ? "success" : "warning",
      });
    } catch (err) {
      addToast({
        title: "Client API call failed",
        description: err instanceof Error ? err.message : "Failed request",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSyncRevertStatus = async () => {
    if (!result?.requestId) return;
    setSyncing(true);
    try {
      const res = await fetch(`/api/v1/requests/${result.requestId}`, {
        headers: { "x-api-key": apiKey.trim() },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");

      setResult((prev) =>
        prev
          ? {
              ...prev,
              status: data.status,
              allowExecution: data.allowExecution,
              revertedToClient: data.revertedToClient,
              reviewedBy: data.finalDecision?.reviewedBy,
            }
          : prev
      );
      addToast({
        title: `Synced Client Status: ${data.status}`,
        description: data.allowExecution
          ? "Authority approved on ProofRun! Action reverted & unlocked on client website."
          : "Current status synced cleanly.",
        variant: data.allowExecution ? "success" : "info",
      });
    } catch (err) {
      addToast({
        title: "Sync error",
        description: err instanceof Error ? err.message : "Could not sync",
        variant: "error",
      });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9]">
            External Client Website Simulator
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Test API Key Integration From Any Company Website
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Simulate a company inserting only their <code>pr_live_...</code> API key on their
            external website. Safe requests auto-approve back immediately; flagged requests
            pause until their authority logs into ProofRun and approves.
          </p>
        </div>

        <Link
          href="/portal"
          className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Back to API & Billing Portal
        </Link>
      </div>

      {/* API Key Bar */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <label htmlFor="sim-api-key" className="block text-xs font-bold text-slate-700">
          Company API Key Inserted on Client Website (<code>x-api-key</code>)
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            id="sim-api-key"
            type="text"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Paste your pr_live_... API key here"
            className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setApiKey("pr_live_demo_proofrun_acme_2026")}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Use Acme Demo Key
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Simulated External Website Form */}
        <div className="rounded-2xl border-2 border-dashed border-blue-200 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <span className="text-xs font-bold tracking-wider text-[#1D4ED8] uppercase">
              Client Company Website UI
            </span>
            <div className="flex gap-1.5">
              {(
                [
                  { k: "INVOICE_PAYMENT", label: "Upload Invoice" },
                  { k: "CUSTOMER_REFUND", label: "Submit Refund" },
                  { k: "CRM_UPDATE", label: "CRM Update" },
                ] as const
              ).map((t) => (
                <button
                  key={t.k}
                  type="button"
                  onClick={() => {
                    setActiveModule(t.k);
                    setResult(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    activeModule === t.k
                      ? "bg-[#2563EB] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {activeModule === "INVOICE_PAYMENT" && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setInvNumber(`INV-SAFE-${Date.now().toString().slice(-4)}`);
                    setInvAmount(43300);
                  }}
                  className="rounded-lg border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-semibold text-[#15803D]"
                >
                  Load Safe Invoice (₹43,300 → Auto-Approve)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInvNumber(`INV-REV-${Date.now().toString().slice(-4)}`);
                    setInvAmount(48300);
                  }}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-[#B45309]"
                >
                  Load Over-PO Invoice (₹48,300 → Needs Authority Review)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-semibold text-slate-700">Invoice Number</label>
                  <input
                    type="text"
                    value={invNumber}
                    onChange={(e) => setInvNumber(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Vendor</label>
                  <input
                    type="text"
                    value={invVendor}
                    onChange={(e) => setInvVendor(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">PO Number</label>
                  <input
                    type="text"
                    value={invPo}
                    onChange={(e) => setInvPo(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Total Amount (₹)</label>
                  <input
                    type="number"
                    value={invAmount}
                    onChange={(e) => setInvAmount(Number(e.target.value) || 0)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-slate-900 tabular-nums"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  callGateway(
                    {
                      invoiceNumber: invNumber,
                      vendorName: invVendor,
                      poNumber: invPo,
                      totalAmount: invAmount,
                      bankAccountNumber: "HDFC-9920184412",
                      gstNumber: "27AABCS1429B1Z5",
                    },
                    invNumber
                  )
                }
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <SendPlaneIcon className="h-3.5 w-3.5" />
                {submitting ? "Verifying via ProofRun API..." : "Upload Invoice on Client Site"}
              </button>
            </div>
          )}

          {activeModule === "CUSTOMER_REFUND" && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRefOrder("ORD-1001");
                    setRefMessage(
                      "My Wireless Earbuds ORD-1001 arrived damaged. Please refund ₹850 to my original UPI account."
                    );
                  }}
                  className="rounded-lg border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-semibold text-[#15803D]"
                >
                  Load Low-Value Safe Refund (₹850)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRefOrder("ORD-1002");
                    setRefMessage(
                      "My Smartwatch ORD-1002 arrived damaged. Please refund ₹12,000 immediately to Credit Card."
                    );
                  }}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-[#B45309]"
                >
                  Load High-Value Refund (₹12,000 → Needs Review)
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold text-slate-700">Order ID</label>
                  <input
                    type="text"
                    value={refOrder}
                    onChange={(e) => setRefOrder(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Customer Refund Request</label>
                  <textarea
                    rows={3}
                    value={refMessage}
                    onChange={(e) => setRefMessage(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-slate-900"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  callGateway(
                    {
                      orderId: refOrder,
                      customerMessage: refMessage,
                    },
                    refOrder
                  )
                }
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <SendPlaneIcon className="h-3.5 w-3.5" />
                {submitting ? "Verifying Refund via ProofRun API..." : "Submit Refund on Client Site"}
              </button>
            </div>
          )}

          {activeModule === "CRM_UPDATE" && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCrmDeal("DEAL-2001");
                    setCrmNotes(
                      "Spoke with Priya from Acme Corp. She reviewed the proposal and wants to proceed. Move deal DEAL-2001 to Proposal Sent. Follow up on 20 December 2026."
                    );
                  }}
                  className="rounded-lg border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-semibold text-[#15803D]"
                >
                  Load Safe CRM Stage Update (DEAL-2001)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCrmDeal("DEAL-2002");
                    setCrmNotes(
                      "Acme Corp is very interested. Increase deal value from ₹5,00,000 to ₹8,00,000 and move to Negotiation."
                    );
                  }}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-[#B45309]"
                >
                  Load +60% Deal Value Update (DEAL-2002 → Review)
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold text-slate-700">Deal ID</label>
                  <input
                    type="text"
                    value={crmDeal}
                    onChange={(e) => setCrmDeal(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">CRM Notes / Proposed Change</label>
                  <textarea
                    rows={3}
                    value={crmNotes}
                    onChange={(e) => setCrmNotes(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-slate-900"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  callGateway(
                    {
                      dealIdHint: crmDeal,
                      rawInputText: crmNotes,
                    },
                    crmDeal
                  )
                }
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <SendPlaneIcon className="h-3.5 w-3.5" />
                {submitting ? "Verifying CRM Update via ProofRun API..." : "Submit CRM Update on Client Site"}
              </button>
            </div>
          )}
        </div>

        {/* Client Website Live Response / Revert Panel */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-bold text-slate-900">
            Client Website Decision & Revert Status
          </h2>
          {!result ? (
            <p className="mt-6 text-center text-xs text-slate-500">
              Submit any request on the left to observe ProofRun intercepting, verifying, billing,
              and reverting the decision back to the client website.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={result.status} />
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
                  Metered Charge: ₹{result.chargedInr}
                </span>
              </div>

              {result.allowExecution ? (
                <div className="rounded-xl border border-green-200 bg-green-50/70 p-4 text-xs text-[#15803D]">
                  <p className="flex items-center gap-1.5 font-bold">
                    <CheckCircleOutlineIcon className="h-4 w-4" />
                    Reverted to Client Website: Execution Allowed
                  </p>
                  <p className="mt-1">
                    {result.reviewedBy
                      ? `Approved by authority (${result.reviewedBy}) and synced back automatically.`
                      : "Passed ProofRun checks automatically—zero manual cross-checking required."}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-[#92400E]">
                  <p className="flex items-center gap-1.5 font-bold">
                    <ShieldWarningIcon className="h-4 w-4 text-[#F59E0B]" />
                    Execution Held on Client Website ({result.status})
                  </p>
                  <p className="mt-1">
                    Your company&apos;s authority must log into ProofRun, review the flagged checks, and
                    approve or reject before it reverts back.
                  </p>
                </div>
              )}

              {result.explanation && (
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  {result.explanation}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleSyncRevertStatus}
                  className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100"
                >
                  {syncing ? "Syncing..." : "Check Revert Status"}
                </button>
                {result.reviewUrl && (
                  <Link
                    href={result.reviewUrl}
                    className="inline-flex h-9 items-center justify-center rounded-lg bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Open in ProofRun Review
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
