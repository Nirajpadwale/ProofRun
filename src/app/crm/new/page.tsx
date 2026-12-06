"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/layout/SessionProvider";
import { useToast } from "@/components/layout/ToastProvider";
import { CrmPipelineStepper } from "@/components/crm/CrmPipelineStepper";
import { CrmSubNav } from "@/components/crm/CrmSubNav";
import {
  BriefcaseDealIcon,
  CheckCircleOutlineIcon,
  ShieldWarningIcon,
} from "@/components/ui/Icons";
import { DEMO_CRM_PRESETS, type DemoCrmPreset } from "@/lib/demo-crm-presets";
import { CRM_UPDATE_TYPES } from "@/lib/types";

const CRM_CREATOR_ROLES = new Set([
  "SALES_REPRESENTATIVE",
  "SALES_MANAGER",
  "SALES_DIRECTOR",
  "ADMIN",
  "SUPPORT_LEAD",
  "FINANCE_MANAGER",
]);

export default function NewCrmUpdatePage() {
  const router = useRouter();
  const { user } = useSession();
  const { addToast } = useToast();
  const canSubmitCrm = CRM_CREATOR_ROLES.has(user.role);

  const [updateType, setUpdateType] = useState<string>("");
  const [accountHint, setAccountHint] = useState("");
  const [contactHint, setContactHint] = useState("");
  const [dealIdHint, setDealIdHint] = useState("");
  const [rawInputText, setRawInputText] = useState("");

  const [isRunning, setIsRunning] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);
  const [completed, setCompleted] = useState(false);

  const loadPresetIntoForm = (preset: DemoCrmPreset) => {
    setUpdateType(preset.updateType);
    setAccountHint(preset.accountHint);
    setContactHint(preset.contactHint);
    setDealIdHint(preset.dealIdHint);
    setRawInputText(preset.rawInputText);
    addToast({
      title: `Loaded ${preset.title}`,
      description: "Ready to run ProofRun CRM Update Guard.",
      variant: "info",
    });
  };

  const runAnalysis = async (payload: { demoId?: string }) => {
    setIsRunning(true);
    setCompleted(false);
    setActiveStep(0);

    const stepTimers: Array<ReturnType<typeof setTimeout>> = [];
    for (let i = 1; i <= 5; i += 1) {
      stepTimers.push(setTimeout(() => setActiveStep(i), i * 300));
    }

    try {
      const res = await fetch("/api/crm/updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          payload.demoId
            ? { demoId: payload.demoId }
            : {
                rawInputText,
                updateType,
                accountHint,
                contactHint,
                dealIdHint,
              }
        ),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to analyze CRM update.");
      }

      setActiveStep(6);
      setCompleted(true);
      const u = data.crmUpdate;
      addToast({
        title: `CRM Update routed: ${u.status.replace(/_/g, " ")}`,
        description: `Risk score ${u.riskScore}/100 (${u.riskLevel})`,
        variant:
          u.status === "APPLIED"
            ? "success"
            : u.status === "BLOCKED"
            ? "error"
            : "warning",
      });
      router.push(`/crm/${u.id}`);
    } catch (err) {
      addToast({
        title: "CRM analysis failed",
        description: err instanceof Error ? err.message : "Unexpected error",
        variant: "error",
      });
      setIsRunning(false);
      setActiveStep(-1);
    } finally {
      stepTimers.forEach(clearTimeout);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawInputText.trim()) {
      addToast({
        title: "CRM notes required",
        description: "Paste sales-call notes, email thread, meeting notes, or select a demo.",
        variant: "warning",
      });
      return;
    }
    await runAnalysis({});
  };

  return (
    <div className="space-y-6">
      <CrmSubNav />

      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
          Revenue & Pipeline Verification Intake
        </span>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          New CRM Update Check
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Paste sales-call notes, an email thread, meeting notes, or a CRM change request.
          AI proposes CRM mutations, and ProofRun verifies 16 claims across 14 revenue guardrails
          before modifying any account, contact, or deal record.
        </p>
      </div>

      {/* Live 7-step Pipeline Stepper */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <CrmPipelineStepper activeIndex={activeStep} completed={completed} />
      </div>

      {!canSubmitCrm && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-[#92400E]"
        >
          <ShieldWarningIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
          <p>
            Active role <strong>{user.name}</strong> does not have CRM intake permission.
            Switch to <strong>Karan Verma · Sales Representative</strong>,{" "}
            <strong>Siddharth Menon · Sales Manager</strong>, or{" "}
            <strong>Priya Nair · Admin</strong> in the top-right menu to submit CRM updates.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: CRM Notes Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-7"
        >
          <fieldset>
            <legend className="text-xs font-semibold text-slate-700">
              CRM Update Type (Optional — Auto-Detected if Unselected)
            </legend>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setUpdateType("")}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  updateType === ""
                    ? "border-[#2563EB] bg-blue-50 text-[#1D4ED8]"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                Auto-detect
              </button>
              {CRM_UPDATE_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setUpdateType(t)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    updateType === t
                      ? "border-[#2563EB] bg-blue-50 text-[#1D4ED8]"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="crm-account-hint"
                className="block text-xs font-semibold text-slate-700"
              >
                Account Name (Optional)
              </label>
              <input
                id="crm-account-hint"
                type="text"
                value={accountHint}
                onChange={(e) => setAccountHint(e.target.value)}
                placeholder="e.g., Acme Corp"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="crm-contact-hint"
                className="block text-xs font-semibold text-slate-700"
              >
                Contact Name (Optional)
              </label>
              <input
                id="crm-contact-hint"
                type="text"
                value={contactHint}
                onChange={(e) => setContactHint(e.target.value)}
                placeholder="e.g., Priya Nair"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="crm-deal-hint"
                className="block text-xs font-semibold text-slate-700"
              >
                Deal ID (Optional)
              </label>
              <input
                id="crm-deal-hint"
                type="text"
                value={dealIdHint}
                onChange={(e) => setDealIdHint(e.target.value)}
                placeholder="e.g., DEAL-2001"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="crm-raw-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Sales Call Notes, Email Thread, Meeting Notes, or Change Request
            </label>
            <textarea
              id="crm-raw-input"
              rows={5}
              value={rawInputText}
              onChange={(e) => setRawInputText(e.target.value)}
              placeholder="Paste sales call notes, email thread, meeting notes, or CRM change request..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isRunning}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <BriefcaseDealIcon className="h-4 w-4" />
            {isRunning ? "Analyzing & Validating CRM Update..." : "Analyze CRM Update"}
          </button>
        </form>

        {/* Right: One-Click Demo Presets */}
        <aside className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              One-Click CRM Update Guard Demos
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Run any live CRM scenario or load it into the form before submitting.
            </p>
          </div>

          <div className="space-y-2.5">
            {DEMO_CRM_PRESETS.map((preset) => {
              const badgeClass =
                preset.expectedOutcome === "APPLIED"
                  ? "border-green-200 bg-green-50 text-[#15803D]"
                  : preset.expectedOutcome === "BLOCKED"
                  ? "border-red-200 bg-red-50 text-[#B91C1C]"
                  : "border-amber-200 bg-amber-50 text-[#B45309]";

              return (
                <div
                  key={preset.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 transition-colors hover:border-blue-200 hover:bg-blue-50/20"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-900">{preset.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-600">{preset.subtitle}</p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeClass}`}
                    >
                      {preset.expectedOutcome === "APPLIED" ? (
                        <CheckCircleOutlineIcon className="h-3 w-3" />
                      ) : (
                        <ShieldWarningIcon className="h-3 w-3" />
                      )}
                      {preset.badge}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-[11px] text-slate-700">
                    “{preset.rawInputText}”
                  </p>

                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => runAnalysis({ demoId: preset.id })}
                      className="inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      Run Verification
                    </button>
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => loadPresetIntoForm(preset)}
                      className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Load into Form
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
