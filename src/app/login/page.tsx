"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "@/components/layout/SessionProvider";
import { useToast } from "@/components/layout/ToastProvider";
import {
  BriefcaseDealIcon,
  CheckCircleOutlineIcon,
  DocLedgerIcon,
  LockGuardIcon,
  MessageBubbleIcon,
  ProofRunLogo,
  RefundArrowIcon,
} from "@/components/ui/Icons";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const { switchUser, refreshSession } = useSession();
  const { addToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [enteringDemo, setEnteringDemo] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid credentials");
      }

      await refreshSession();
      addToast({
        title: `Welcome back, ${data.user.name}`,
        description: `${data.user.organizationName} · ${data.user.role.replace(/_/g, " ")}`,
        variant: "success",
      });
      const safeTarget =
        nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";
      router.push(safeTarget);
    } catch (err) {
      addToast({
        title: "Sign in failed",
        description: err instanceof Error ? err.message : "Could not sign in",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleExploreDemo = async () => {
    setEnteringDemo(true);
    try {
      await switchUser("user-reviewer-1");
      addToast({
        title: "Interactive Demo Workspace Ready",
        description: "Loaded Acme Manufacturing sample records across all 4 guard modules.",
        variant: "info",
      });
      const safeTarget =
        nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";
      router.push(safeTarget);
    } finally {
      setEnteringDemo(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFBFF] px-4 py-8 sm:px-6 lg:flex lg:items-center lg:justify-center lg:px-8">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm lg:grid-cols-12">
        {/* Left: Product Overview & Trust Panel */}
        <div className="flex flex-col justify-between border-b border-slate-200/80 bg-gradient-to-br from-[#F8FAFF] via-white to-[#EFF6FF] p-7 sm:p-10 lg:col-span-6 lg:border-r lg:border-b-0">
          <div>
            <Link href="/login" className="inline-flex items-center">
              <ProofRunLogo className="h-10 w-auto" />
            </Link>

            <div className="mt-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-semibold text-[#1D4ED8]">
                AI Verification & Approval Layer
              </span>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-[26px] sm:leading-snug">
                Verify every AI business action before it changes money, CRM, or customer trust.
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Connect your company website with one API key. ProofRun checks every AI-proposed
                action against your records and policies, approves safe calls automatically, and
                routes risky actions to your team for one-click human sign-off.
              </p>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                {
                  title: "Invoice Guard",
                  desc: "PO matching, GST, duplicate & bank verification",
                  icon: DocLedgerIcon,
                },
                {
                  title: "Refund Guard",
                  desc: "Order eligibility, return windows & risk scoring",
                  icon: RefundArrowIcon,
                },
                {
                  title: "Customer Reply Guard",
                  desc: "Grounds drafts in KB docs & stops false promises",
                  icon: MessageBubbleIcon,
                },
                {
                  title: "CRM Update Guard",
                  desc: "Validates deal value deltas, stages & duplicates",
                  icon: BriefcaseDealIcon,
                },
              ].map((mod) => {
                const Icon = mod.icon;
                return (
                  <div
                    key={mod.title}
                    className="rounded-xl border border-slate-200/90 bg-white/90 p-3 shadow-2xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-[#2563EB]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <p className="text-xs font-bold text-slate-900">{mod.title}</p>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
                      {mod.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200/80 pt-5 text-[11px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircleOutlineIcon className="h-3.5 w-3.5 text-[#16A34A]" />
              Role-Enforced Approvals
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircleOutlineIcon className="h-3.5 w-3.5 text-[#16A34A]" />
              Webhook Callback Revert
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircleOutlineIcon className="h-3.5 w-3.5 text-[#16A34A]" />
              Immutable Audit Trail
            </span>
          </div>
        </div>

        {/* Right: Sign In Form */}
        <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-6">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Sign in to your workspace
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Use your company admin or authority credentials to review held requests, manage API
              keys, and configure policies.
            </p>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-slate-700"
              >
                Work Email
              </label>
              <input
                id="login-email"
                required
                autoComplete="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="authority@company.com"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 transition-colors focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                >
                  {showPassword ? "Hide password" : "Show password"}
                </button>
              </div>
              <input
                id="login-password"
                required
                autoComplete="current-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 transition-colors focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              <LockGuardIcon className="h-4 w-4" />
              {submitting ? "Signing in..." : "Sign In to Workspace"}
            </button>
          </form>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  New to ProofRun?
                </p>
                <p className="text-[11px] text-slate-600">
                  Register your company, select guard modules, and get ₹1,000 starter credits.
                </p>
              </div>
              <Link
                href="/register"
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-white px-3.5 text-xs font-semibold text-[#2563EB] shadow-2xs transition-colors hover:bg-blue-50"
              >
                Create Company Account →
              </Link>
            </div>
          </div>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-slate-400">
              OR PREVIEW PRODUCT
            </span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            disabled={enteringDemo}
            onClick={handleExploreDemo}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
          >
            Explore Interactive Sample Workspace (Acme Manufacturing)
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CompanyLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FAFBFF] p-8">
          <div className="h-96 w-full max-w-4xl animate-pulse rounded-3xl bg-slate-200/70" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
