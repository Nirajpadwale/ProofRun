"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/layout/SessionProvider";
import { useToast } from "@/components/layout/ToastProvider";
import {
  CheckCircleOutlineIcon,
  LockGuardIcon,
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
        title: `Welcome, ${data.organization.name}!`,
        description: "Company account created, modules enabled, and API key generated.",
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
      description: "Ready to paste into your company website.",
      variant: "success",
    });
  };

  if (generatedKey) {
    const scriptSnippet = `<script src="${
      typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"
    }/api/sdk/guard.js" data-proofrun-key="${generatedKey}"></script>`;

    return (
      <div className="mx-auto max-w-2xl space-y-6 py-4">
        <div className="rounded-2xl border border-green-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5 text-[#15803D]">
            <CheckCircleOutlineIcon className="h-6 w-6" />
            <h1 className="text-xl font-bold text-slate-900">
              {createdCompany} Registered Successfully
            </h1>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Save your live API key below and paste the 1-line script into your website—no
            application rewrite required. Calls are metered pay-as-you-go with ₹1,000 starter credits.
          </p>

          <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1D4ED8] uppercase">
                Your ProofRun API Key (Shown Once)
              </span>
              <button
                type="button"
                onClick={() => copyText(generatedKey, "API Key")}
                className="rounded-lg bg-[#2563EB] px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Copy API Key
              </button>
            </div>
            <code className="mt-2 block break-all rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-slate-900">
              {generatedKey}
            </code>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                1-Line Drop-In Website Script Tag
              </span>
              <button
                type="button"
                onClick={() => copyText(scriptSnippet, "Embed Script")}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Copy Script
              </button>
            </div>
            <code className="mt-2 block break-all rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-700">
              {scriptSnippet}
            </code>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => router.push("/portal/simulator")}
              className="inline-flex h-10 items-center justify-center rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Test in Client Website Simulator
            </button>
            <Link
              href="/portal"
              className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Open API & Billing Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
            Company SaaS Onboarding
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Register Your Company on ProofRun
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select the verification modules your website needs, generate your API key, and
            pay strictly per verified transaction.
          </p>
        </div>

        <Link
          href="/login"
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <LockGuardIcon className="h-3.5 w-3.5 text-slate-500" />
          Already registered? Company Login
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-6 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:grid-cols-12"
      >
        <div className="space-y-4 lg:col-span-6">
          <div className="flex items-center gap-2">
            <ProofRunLogoMark className="h-5 w-5" />
            <h2 className="text-sm font-bold text-slate-900">
              1. Company & Authority Credentials
            </h2>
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
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-gst" className="block text-xs font-semibold text-slate-700">
                GSTIN / Registration ID
              </label>
              <input
                id="reg-gst"
                type="text"
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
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
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-site" className="block text-xs font-semibold text-slate-700">
                Company Website URL
              </label>
              <input
                id="reg-site"
                type="text"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="reg-webhook" className="block text-xs font-semibold text-slate-700">
                Revert Webhook URL
              </label>
              <input
                id="reg-webhook"
                type="text"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <hr className="border-slate-100" />

          <div>
            <label htmlFor="reg-admin" className="block text-xs font-semibold text-slate-700">
              Primary Authority / Admin Name
            </label>
            <input
              id="reg-admin"
              required
              type="text"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              placeholder="e.g., Sneha Kulkarni"
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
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
                placeholder="admin@bharatretail.com"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700">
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
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-4 lg:col-span-6">
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900">
              2. Select ProofRun Modules (Pay-As-You-Use)
            </h2>
            <p className="text-xs text-slate-500">
              Only the modules you select will accept API traffic and bill your account.
            </p>

            <div className="space-y-2.5">
              {MODULE_PRICING_CATALOG.map((mod) => {
                const checked = selectedModules.includes(mod.key);
                return (
                  <label
                    key={mod.key}
                    className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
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
                        <p className="mt-0.5 text-[11px] text-slate-600">{mod.description}</p>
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
                Preload starter Vendor, PO, Order & CRM test master records for immediate API testing
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60"
          >
            {submitting
              ? "Creating Company & Generating API Key..."
              : "Create Company & Generate API Key"}
          </button>
        </div>
      </form>
    </div>
  );
}
