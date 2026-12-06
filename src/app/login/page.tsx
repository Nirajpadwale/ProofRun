"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/layout/SessionProvider";
import { useToast } from "@/components/layout/ToastProvider";
import { LockGuardIcon, ProofRunLogoMark } from "@/components/ui/Icons";

export default function CompanyLoginPage() {
  const router = useRouter();
  const { refreshSession } = useSession();
  const { addToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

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
        title: `Signed in as ${data.user.name}`,
        description: `${data.user.organizationName} · ${data.user.role}`,
        variant: "success",
      });
      router.push("/reviews");
    } catch (err) {
      addToast({
        title: "Login failed",
        description: err instanceof Error ? err.message : "Could not sign in",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchDemo = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    await refreshSession();
    addToast({
      title: "Switched to Acme Demo Workspace",
      description: "You are browsing the seeded hackathon demo tenant.",
      variant: "info",
    });
    router.push("/");
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2.5">
          <ProofRunLogoMark className="h-7 w-7" />
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Company & Authority Sign In
            </h1>
            <p className="text-xs text-slate-500">
              Sign in with your company credentials to review & approve held actions.
            </p>
          </div>
        </div>

        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700">
              Work Email
            </label>
            <input
              id="login-email"
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="authority@company.com"
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
              Password
            </label>
            <input
              id="login-password"
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <LockGuardIcon className="h-4 w-4" />
            {submitting ? "Signing in..." : "Sign In to Company Workspace"}
          </button>
        </form>

        <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
          <p>
            New company?{" "}
            <Link href="/register" className="font-semibold text-[#2563EB] hover:underline">
              Register company & generate API key
            </Link>
          </p>
          <button
            type="button"
            onClick={handleSwitchDemo}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 hover:underline"
          >
            Return to Acme Demo Workspace
          </button>
        </div>
      </div>
    </div>
  );
}
