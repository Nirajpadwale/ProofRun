"use client";

import React from "react";
import { CheckCircleOutlineIcon } from "@/components/ui/Icons";

const CRM_PIPELINE_STEPS = [
  { key: "INPUT_RECEIVED", label: "Input Received", desc: "Capture notes & context" },
  { key: "AI_ANALYSIS", label: "AI Analysis", desc: "Extract 14 CRM fields" },
  { key: "CRM_CONTEXT", label: "CRM Context Retrieved", desc: "Load accounts, contacts, deals" },
  { key: "CLAIM_EXTRACTION", label: "Claim Extraction", desc: "Build 16 checkable claims" },
  { key: "VALIDATION", label: "Validation", desc: "14 rules & duplicate check" },
  { key: "RISK_SCORE", label: "Risk Score", desc: "Compute 0–100 score" },
  { key: "ROUTE_DECISION", label: "Route Decision", desc: "Apply, review, or block" },
] as const;

export function CrmPipelineStepper({
  activeIndex,
  completed,
}: {
  activeIndex: number;
  completed: boolean;
}) {
  const currentStep = completed
    ? CRM_PIPELINE_STEPS[CRM_PIPELINE_STEPS.length - 1]
    : CRM_PIPELINE_STEPS[Math.min(Math.max(activeIndex, 0), CRM_PIPELINE_STEPS.length - 1)];

  return (
    <div aria-label="CRM verification pipeline progress" className="w-full">
      <p className="sr-only" aria-live="polite">
        {completed
          ? "CRM verification pipeline completed."
          : `CRM step ${activeIndex + 1} of ${CRM_PIPELINE_STEPS.length}: ${currentStep.label}`}
      </p>
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7">
        {CRM_PIPELINE_STEPS.map((step, idx) => {
          const isDone = completed || activeIndex > idx;
          const isCurrent = !completed && activeIndex === idx;

          return (
            <li
              key={step.key}
              aria-current={isCurrent ? "step" : undefined}
              className={`flex items-center gap-2.5 rounded-xl border p-2.5 transition-all duration-300 lg:flex-col lg:items-start lg:gap-1.5 ${
                isDone
                  ? "border-green-200 bg-green-50/60"
                  : isCurrent
                  ? "animate-pulse-ring border-blue-300 bg-blue-50/70"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                  isDone
                    ? "bg-[#15803D] text-white"
                    : isCurrent
                    ? "bg-[#2563EB] text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                {isDone ? (
                  <CheckCircleOutlineIcon className="h-3.5 w-3.5" />
                ) : isCurrent ? (
                  <span className="h-2 w-2 animate-ping rounded-full bg-white" />
                ) : (
                  idx + 1
                )}
              </div>
              <div className="min-w-0">
                <p
                  className={`text-xs font-bold ${
                    isDone
                      ? "text-[#15803D]"
                      : isCurrent
                      ? "text-[#1D4ED8]"
                      : "text-slate-800"
                  }`}
                >
                  {step.label}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                  {step.desc}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
