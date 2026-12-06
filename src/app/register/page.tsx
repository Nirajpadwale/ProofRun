"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/layout/SessionProvider";
import { useToast } from "@/components/layout/ToastProvider";
import {
  CheckCircleOutlineIcon,
  LockGuardIcon,
  ProofRunLogo,
  ProofRunLogoMark,
} from "@/components/ui/Icons";
import { MODULE_PRICING_CATALOG, WorkflowType } from "@/lib/types";

export default function CompanyRegisterPage() {
  const router = useRouter();
  const { refreshSession } = useSession();
  const { addToast } = useToast();

  const [companyName, setCompanyName] = useState("");
  const [gstNumber, setGstNumber] = useState("27AAACB8890D1Z9");
  const [industry, setIndustry] = useState("E-Commerce & SaaS");
  const [websiteUrl, setWebsiteUrl] = useState("https://mycompanystore.example");
  const [webhookUrl, setWebhookUrl] = useState("/api/v1/simulator/callback");
  const [adminName, setAdminName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedModules, setSelectedModules] = useState<WorkflowType[]>([
    "INVOICE_PAYMENT",
    "CUSTOMER_REFUND",
    "CUSTOMER_REPLY",
    "CRM_UPDATE",
  ]);
  const [preloadSampleData, setPreloadSampleData] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [generatedKey, setGeneratedKey] = useState("");
  const [createdCompany, setCreatedCompany] = useState("");

  const toggleModule = (modKey: WorkflowType) => {
    setSelectedModules((prev) =>
      prev.includes(modKey) ? prev.filter((k) => k !== modKey) : [...prev, modKey]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedModules.length === 0) {
      addToast({
        title: "Select at least one module",
        description: "Choose which ProofRun verification modules your company needs.",
        variant: "warning",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          gstNumber,
          industry,
          websiteUrl,
          webhookUrl,
          adminName,
          email,
          password,
          modules: selectedModules,
          preloadSampleData,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Registration failed");
      }

      await refreshSession();
      setGeneratedKey(data.apiKey);
      setCreatedCompany(data.organization.name);
      addToast({
        title: `Welcome to ProofRun, ${data.organization.name}!`,
        description: "Workspace created, modules activated, and live API key generated.",
        variant: "success",
      });
    } catch (err) {
      addToast({
        title: "Registration error",
        description: err instanceof Error ? err.message : "Could not register company",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const copyText = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    addToast({
      title: `${label} copied`,
      description: "Ready to paste into your application.",
      variant: "success",
    });
  };

  const topHeader = (
    <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 pb-6">
      <Link href="/login" className="inline-flex items-center">
        <ProofRunLogo className="h-9 w-auto" />
      </Link>
      <div className="flex items-center gap-3">
        <Link
          href="/login"
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
        >
          <LockGuardIcon className="h-3.5 w-3.5 text-slate-500" />
          Already registered? Sign In
        </Link>
      </div>
    </div>
  );

  if (generatedKey) {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://proofrun.app";
    const scriptSnippet = `<script src="${origin}/api/sdk/guard.js" data-proofrun-key="${generatedKey}"></script>`;
    const curlSnippet = `curl -X POST ${origin}/api/v1/verify \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${generatedKey}" \\
  -d '{"workflowType":"INVOICE_PAYMENT","payload":{"invoiceNumber":"INV-9001","totalAmount":45000}}'`;

    return (
      <div className="min-h-screen bg-[#FAFBFF] px-4 py-8 sm:px-6 lg:px-8">
        {topHeader}

        <div className="mx-auto max-w-3xl space-y-6">
          {/* Progress Bar: Step 3 Completed */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs">
            <div className="flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2 font-semibold text-[#15803D]">
              <CheckCircleOutlineIcon className="h-4 w-4 shrink-0" />
              <span>1. Company Setup</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2 font-semibold text-[#15803D]">
              <CheckCircleOutlineIcon className="h-4 w-4 shrink-0" />
              <span>2. Modules Selected</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 font-semibold text-[#1D4ED8]">
              <CheckCircleOutlineIcon className="h-4 w-4 shrink-0" />
              <span>3. API Key Active</span>
            </div>
          </div>

          <div className="rounded-3xl border border-green-200 bg-white p-6 shadow-xs sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-green-50 text-[#15803D]">
                  <CheckCircleOutlineIcon className="h-6 w-6" />
                </span>
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    {createdCompany} Workspace Activated
                  </h1>
                  <p className="text-xs text-slate-500">
                    {selectedModules.length} verification module(s) enabled · Pay-as-you-go metering
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-bold text-[#15803D]">
                ₹1,000.00 Starter Credits Active
              </span>
            </div>

            <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-wide text-[#1D4ED8] uppercase">
                  Live ProofRun API Key (Shown Once)
                </span>
                <button
                  type="button"
                  onClick={() => copyText(generatedKey, "API Key")}
                  className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Copy API Key
                </button>
              </div>
              <code className="mt-2.5 block break-all rounded-xl border border-blue-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-900">
                {generatedKey}
              </code>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    1-Line Website Script Tag
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(scriptSnippet, "Embed Script")}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Copy
                  </button>
                </div>
                <code className="mt-2 block break-all rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-700">
                  {scriptSnippet}
                </code>
              </div>

              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    REST API Quick Test
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(curlSnippet, "cURL Command")}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Copy
                  </button>
                </div>
                <pre className="mt-2 whitespace-pre-wrap break-all rounded-lg border border-slate-200 bg-white p-2.5 text-[10px] leading-relaxed text-slate-700">
                  {curlSnippet}
                </pre>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-100 pt-6">
              <h2 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                Further Setup & Next Steps
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => router.push("/")}
                  className="flex items-center justify-between rounded-xl bg-[#2563EB] px-4 py-3 text-left text-white shadow-xs transition-colors hover:bg-blue-700"
                >
                  <div>
                    <p className="text-sm font-bold">Open Command Center</p>
                    <p className="text-[11px] text-blue-100">
                      Enter your ProofRun dashboard & review queues
                    </p>
                  </div>
                  <span className="text-base font-bold">→</span>
                </button>

                <Link
                  href="/portal/simulator"
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">Test in Client Simulator</p>
                    <p className="text-[11px] text-slate-500">
                      Run invoice, refund & CRM payloads using your key
                    </p>
                  </div>
                  <span className="text-base font-bold text-slate-400">→</span>
                </Link>

                <Link
                  href="/portal"
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">Invite Team Authorities</p>
                    <p className="text-[11px] text-slate-500">
                      Create Finance, Support & Sales reviewer logins
                    </p>
                  </div>
                  <span className="text-base font-bold text-slate-400">→</span>
                </Link>

                <Link
                  href="/settings"
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">Configure Guard Policies</p>
                    <p className="text-[11px] text-slate-500">
                      Set auto-approval caps & risk thresholds
                    </p>
                  </div>
                  <span className="text-base font-bold text-slate-400">→</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFBFF] px-4 py-8 sm:px-6 lg:px-8">
      {topHeader}

      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
              Company Onboarding · ₹1,000 Free Starter Credits
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Create your ProofRun company workspace
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Set up your organization, pick the AI verification modules you need, and generate a
              ready-to-use API key in under a minute.
            </p>
          </div>
        </div>

        {/* 3-Step Visual Progress */}
        <div className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs sm:grid-cols-3">
          <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 font-semibold text-[#1D4ED8]">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#2563EB] text-[11px] font-bold text-white">
              1
            </span>
            <span>Company & Admin Details</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 font-semibold text-[#1D4ED8]">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#2563EB] text-[11px] font-bold text-white">
              2
            </span>
            <span>Select Guard Modules</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 font-medium text-slate-500">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-600">
              3
            </span>
            <span>Get API Key & Go Live</span>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-7 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8 lg:grid-cols-12"
        >
          <div className="space-y-4 lg:col-span-6">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <ProofRunLogoMark className="h-6 w-6" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  1. Company & Admin Credentials
                </h2>
                <p className="text-[11px] text-slate-500">
                  Your organization profile and primary administrator login.
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="reg-company" className="block text-xs font-semibold text-slate-700">
                Company Name
              </label>
              <input
                id="reg-company"
                required
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g., Bharat Retail Pvt. Ltd."
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="reg-gst" className="block text-xs font-semibold text-slate-700">
                  GST / Tax ID
                </label>
                <input
                  id="reg-gst"
                  type="text"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="reg-industry" className="block text-xs font-semibold text-slate-700">
                  Industry
                </label>
                <input
                  id="reg-industry"
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-website" className="block text-xs font-semibold text-slate-700">
                Company Website URL
              </label>
              <input
                id="reg-website"
                type="text"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://yourcompany.com"
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-webhook" className="block text-xs font-semibold text-slate-700">
                Decision Callback / Webhook URL
              </label>
              <input
                id="reg-webhook"
                type="text"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://yourcompany.com/api/proofrun/callback"
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                When a reviewer approves or rejects a held request, ProofRun notifies this endpoint
                automatically.
              </p>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <label htmlFor="reg-admin" className="block text-xs font-semibold text-slate-700">
                Primary Admin Name
              </label>
              <input
                id="reg-admin"
                required
                type="text"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="e.g., Arjun Deshmukh"
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700">
                  Work Email
                </label>
                <input
                  id="reg-email"
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@company.com"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Password (min 6 chars)
                </label>
                <input
                  id="reg-password"
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-5 lg:col-span-6">
            <div className="space-y-3">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-slate-900">
                  2. Select ProofRun Guard Modules (Pay-As-You-Use)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Only enabled modules accept API requests and meter against your balance.
                </p>
              </div>

              <div className="space-y-2.5">
                {MODULE_PRICING_CATALOG.map((mod) => {
                  const checked = selectedModules.includes(mod.key);
                  return (
                    <label
                      key={mod.key}
                      className={`flex cursor-pointer items-start justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                        checked
                          ? "border-[#2563EB] bg-blue-50/50"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleModule(mod.key)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#2563EB]"
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900">{mod.title}</p>
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                            {mod.description}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#2563EB] tabular-nums">
                        ₹{mod.pricePerCallInr}/check
                      </span>
                    </label>
                  );
                })}
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={preloadSampleData}
                  onChange={(e) => setPreloadSampleData(e.target.checked)}
                  className="h-4 w-4 accent-[#2563EB]"
                />
                <span>
                  Preload starter Vendor, PO, Order & CRM reference records for instant testing
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting
                ? "Creating Workspace & Generating API Key..."
                : "Create Workspace & Generate API Key"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
