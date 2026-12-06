"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "@/components/layout/SessionProvider";
import { useToast } from "@/components/layout/ToastProvider";
import { StatusBadge } from "@/components/ui/Badge";
import {
  CheckCircleOutlineIcon,
  DatabaseSyncIcon,
  LockGuardIcon,
  SendPlaneIcon,
} from "@/components/ui/Icons";
import { UserRoles, WorkflowType } from "@/lib/types";

interface PortalData {
  organization: {
    id: string;
    name: string;
    gstNumber: string;
    industry: string;
    websiteUrl: string;
    webhookUrl: string;
    webhookSecret: string;
    walletBalance: number;
    monthlySpend: number;
    isDemo: boolean;
  };
  modules: Array<{
    key: WorkflowType;
    title: string;
    description: string;
    pricePerCallInr: number;
    enabled: boolean;
  }>;
  apiKeys: Array<{
    id: string;
    name: string;
    keyPrefix: string;
    allowedModules: string[];
    status: string;
    totalCalls: number;
    lastUsedAt: string | null;
    createdAt: string;
  }>;
  teamMembers: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
  }>;
  usageLogs: Array<{
    id: string;
    moduleKey: string;
    referenceId: string;
    actionLabel: string;
    amountInr: number;
    createdAt: string;
  }>;
  externalRequests: Array<{
    id: string;
    workflowType: string;
    entityId: string;
    externalRefId: string;
    status: string;
    allowExecution: boolean;
    revertedAt: string | null;
    createdAt: string;
  }>;
  webhookDeliveries: Array<{
    id: string;
    targetUrl: string;
    eventType: string;
    httpStatus: number;
    deliveryStatus: string;
    responseSnippet: string;
    createdAt: string;
  }>;
}

export default function ApiBillingPortalPage() {
  const { user, refreshSession } = useSession();
  const { addToast } = useToast();

  const [data, setData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [newKeyName, setNewKeyName] = useState("Website Production Key");
  const [freshRawKey, setFreshRawKey] = useState("");

  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberPassword, setMemberPassword] = useState("");
  const [memberRole, setMemberRole] = useState("FINANCE_MANAGER");

  const loadPortal = useCallback(async () => {
    const res = await fetch("/api/portal", { cache: "no-store" });
    const json = (await res.json()) as PortalData;
    if (json.organization) {
      setData(json);
      setWebhookUrl(json.organization.webhookUrl || "");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/portal", { cache: "no-store" })
      .then((res) => res.json() as Promise<PortalData>)
      .then((json) => {
        if (!active) return;
        if (json.organization) {
          setData(json);
          setWebhookUrl(json.organization.webhookUrl || "");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.organizationId]);

  const handleToggleModule = async (moduleKey: WorkflowType, enabled: boolean) => {
    const res = await fetch("/api/portal", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toggleModule: { moduleKey, enabled } }),
    });
    const json = await res.json();
    if (!res.ok) {
      addToast({ title: "Permission required", description: json.error, variant: "error" });
      return;
    }
    addToast({
      title: `${moduleKey.replace(/_/g, " ")} ${enabled ? "enabled" : "disabled"}`,
      variant: "success",
    });
    await loadPortal();
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/portal", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ webhookUrl }),
    });
    const json = await res.json();
    if (!res.ok) {
      addToast({ title: "Error", description: json.error, variant: "error" });
      return;
    }
    addToast({
      title: "Webhook URL saved",
      description: "ProofRun will revert approved/rejected decisions to this endpoint.",
      variant: "success",
    });
    await loadPortal();
  };

  const handleTopUp = async () => {
    const res = await fetch("/api/portal", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topUpAmountInr: 1000 }),
    });
    if (!res.ok) {
      const json = await res.json();
      addToast({ title: "Admin required", description: json.error, variant: "error" });
      return;
    }
    addToast({
      title: "₹1,000 Credits Added",
      description: "Prepaid usage balance topped up.",
      variant: "success",
    });
    await loadPortal();
  };

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const enabledMods = (data?.modules || []).filter((m) => m.enabled).map((m) => m.key);
    const res = await fetch("/api/portal/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newKeyName,
        allowedModules: enabledMods.length > 0 ? enabledMods : ["INVOICE_PAYMENT"],
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      addToast({ title: "Key generation failed", description: json.error, variant: "error" });
      return;
    }
    setFreshRawKey(json.rawKey);
    addToast({
      title: "API Key generated",
      description: "Copy it now—raw keys are hashed immediately for security.",
      variant: "success",
    });
    await loadPortal();
  };

  const handleRevokeKey = async (keyId: string) => {
    const res = await fetch(`/api/portal/keys?keyId=${encodeURIComponent(keyId)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const json = await res.json();
      addToast({ title: "Error", description: json.error, variant: "error" });
      return;
    }
    addToast({ title: "API key revoked", variant: "warning" });
    await loadPortal();
  };

  const handleAddAuthority = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/portal/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: memberName,
        email: memberEmail,
        password: memberPassword,
        role: memberRole,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      addToast({
        title: "Could not add authority",
        description: json.error,
        variant: "error",
      });
      return;
    }
    setMemberName("");
    setMemberEmail("");
    setMemberPassword("");
    addToast({
      title: "Authority credential created",
      description: `${json.member.name} can now log in via /login.`,
      variant: "success",
    });
    await refreshSession();
    await loadPortal();
  };

  if (loading || !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-slate-200/70" />;
  }

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const displayKey = freshRawKey || "YOUR_PROOFRUN_API_KEY";
  const scriptTag = `<script src="${origin}/api/sdk/guard.js" data-proofrun-key="${displayKey}"></script>`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
            SaaS Tenant · API Keys & Usage Metering
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {data.organization.name} — API & Billing Portal
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Drop one API key into your website, pay only per verification call, and let your
            company authorities review & approve flagged items cleanly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/register"
            className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Register Another Company
          </Link>
          <Link
            href="/login"
            className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Authority Login
          </Link>
          <Link
            href="/portal/simulator"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <SendPlaneIcon className="h-3.5 w-3.5" />
            Open Client Website Simulator
          </Link>
        </div>
      </div>

      {/* Billing & Usage KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Wallet Credits Balance</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="text-3xl font-bold text-[#15803D] tabular-nums">
              ₹{data.organization.walletBalance.toLocaleString("en-IN")}
            </p>
            <button
              type="button"
              onClick={handleTopUp}
              className="rounded-lg border border-green-200 bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:bg-green-100"
            >
              +₹1,000 Top Up
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">Pay-as-you-go prepaid credits</p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Monthly Usage Charges</p>
          <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
            ₹{data.organization.monthlySpend.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.usageLogs.length} metered verification calls
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Enabled Modules</p>
          <p className="mt-2 text-3xl font-bold text-[#2563EB] tabular-nums">
            {data.modules.filter((m) => m.enabled).length} / 4
          </p>
          <p className="mt-1 text-xs text-slate-500">Invoice, Refund, Reply, CRM</p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Webhook Reverts Logged</p>
          <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
            {data.webhookDeliveries.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            External requests: {data.externalRequests.length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Modules + API Keys */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Subscribed Verification Modules (Metered Pricing)
            </h2>
            <div className="mt-3 space-y-2.5">
              {data.modules.map((mod) => (
                <div
                  key={mod.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{mod.title}</span>
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8] tabular-nums">
                        ₹{mod.pricePerCallInr}/call
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">{mod.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleModule(mod.key, !mod.enabled)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      mod.enabled
                        ? "bg-[#15803D] text-white hover:bg-green-800"
                        : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {mod.enabled ? "Enabled" : "Disabled"}
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              API Keys & Zero-Code Website Snippet
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Add this 1-line script or call <code>POST /api/v1/verify</code> with{" "}
              <code>x-api-key</code>—no backend rewrite needed.
            </p>

            {freshRawKey && (
              <div className="mt-3 rounded-xl border border-green-200 bg-green-50/70 p-3.5 text-xs">
                <p className="font-bold text-[#15803D]">
                  New API Key Generated (copy now, not shown again):
                </p>
                <code className="mt-1.5 block break-all rounded-lg border border-green-200 bg-white px-3 py-2 font-bold text-slate-900">
                  {freshRawKey}
                </code>
              </div>
            )}

            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
              <p className="font-semibold text-slate-700">Drop-in Script Tag</p>
              <code className="mt-1 block break-all rounded-lg bg-white p-2 text-[11px] text-slate-700">
                {scriptTag}
              </code>
            </div>

            <form onSubmit={handleGenerateKey} className="mt-4 flex flex-wrap items-end gap-2">
              <div className="min-w-[180px] flex-1">
                <label
                  htmlFor="portal-api-key-name"
                  className="block text-[11px] font-semibold text-slate-700"
                >
                  API Key Label
                </label>
                <input
                  id="portal-api-key-name"
                  type="text"
                  required
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Key label (e.g., Storefront Prod)"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-9 items-center rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Generate New Key
              </button>
            </form>

            <div className="mt-4 divide-y divide-slate-100">
              {data.apiKeys.map((k) => (
                <div
                  key={k.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">{k.name}</p>
                    <p className="text-[11px] text-slate-500">
                      <code>{k.keyPrefix}••••••••</code> · {k.totalCalls} calls · {k.status}
                    </p>
                  </div>
                  {k.status === "ACTIVE" && (
                    <button
                      type="button"
                      onClick={() => handleRevokeKey(k.id)}
                      className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-red-100"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Webhook URL + Authority Credentials */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Website Callback / Revert Webhook
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              When an authority approves or rejects a held request, ProofRun posts a signed
              HMAC payload to this URL.
            </p>
            <form onSubmit={handleSaveWebhook} className="mt-3 flex items-end gap-2">
              <div className="flex-1">
                <label
                  htmlFor="portal-webhook-url"
                  className="block text-[11px] font-semibold text-slate-700"
                >
                  Callback Webhook URL
                </label>
                <input
                  id="portal-webhook-url"
                  type="text"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://yourwebsite.com/api/proofrun-webhook"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-9 items-center rounded-lg bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Save URL
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <LockGuardIcon className="h-4 w-4 text-[#2563EB]" />
              Company Authority Credentials ({data.teamMembers.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Create login credentials for your company&apos;s Finance/Sales/Support
              authorities.
            </p>

            <form onSubmit={handleAddAuthority} className="mt-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="portal-member-name"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    Authority Name
                  </label>
                  <input
                    id="portal-member-name"
                    type="text"
                    required
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="Authority name"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="portal-member-email"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    Authority Email
                  </label>
                  <input
                    id="portal-member-email"
                    type="email"
                    required
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="approver@company.com"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="portal-member-password"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <input
                    id="portal-member-password"
                    type="password"
                    required
                    minLength={6}
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    placeholder="Password"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="portal-member-role"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    Authority Role
                  </label>
                  <select
                    id="portal-member-role"
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  >
                    {Object.values(UserRoles).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100"
              >
                Add Authority Credential
              </button>
            </form>

            <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
              {data.teamMembers.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{m.name}</p>
                    <p className="text-[11px] text-slate-500">{m.email}</p>
                  </div>
                  <span className="rounded bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    {m.role}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Usage Billing & Webhook Delivery Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <DatabaseSyncIcon className="h-4 w-4 text-[#2563EB]" />
            Pay-As-You-Go Usage Ledger
          </h2>
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {data.usageLogs.length === 0 ? (
              <p className="py-6 text-center text-slate-500">
                No billed API verifications yet. Test via the Client Website Simulator!
              </p>
            ) : (
              data.usageLogs.slice(0, 10).map((log) => (
                <div key={log.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-semibold text-slate-900">{log.actionLabel}</p>
                    <p className="text-[11px] text-slate-500">
                      {log.moduleKey} · {new Date(log.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span className="font-bold text-[#15803D] tabular-nums">
                    ₹{log.amountInr}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <CheckCircleOutlineIcon className="h-4 w-4 text-[#16A34A]" />
            Webhook Revert Deliveries to Client Website
          </h2>
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {data.webhookDeliveries.length === 0 ? (
              <p className="py-6 text-center text-slate-500">No webhook callbacks sent yet.</p>
            ) : (
              data.webhookDeliveries.slice(0, 10).map((wh) => (
                <div key={wh.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">
                      {wh.eventType} → <span className="text-slate-600">{wh.targetUrl}</span>
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      HTTP {wh.httpStatus} · {wh.responseSnippet}
                    </p>
                  </div>
                  <StatusBadge
                    status={wh.deliveryStatus === "DELIVERED" ? "APPROVED" : "BLOCKED"}
                  />
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
