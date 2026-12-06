"use client";

import React from "react";
import { CheckCircleOutlineIcon } from "@/components/ui/Icons";

const PIPELINE_STEPS = [
  { key: "UPLOAD", label: "Upload", desc: "Store invoice document" },
  { key: "EXTRACT", label: "Extract", desc: "AI extracts 14 claims" },
  { key: "VALIDATE", label: "Validate", desc: "10 rules + AI check" },
  { key: "SCORE_RISK", label: "Score Risk", desc: "Calculate 0–100 score" },
  { key: "ROUTE_DECISION", label: "Route Decision", desc: "Approve, review, or block" },
] as const;

export function PipelineStepper({
  activeIndex,
  completed,
}: {
  activeIndex: number;
  completed: boolean;
}) {
  const currentStep = completed
    ? PIPELINE_STEPS[PIPELINE_STEPS.length - 1]
    : PIPELINE_STEPS[Math.min(Math.max(activeIndex, 0), PIPELINE_STEPS.length - 1)];

  return (
    <div aria-label="Verification pipeline progress" className="w-full">
      <p className="sr-only" aria-live="polite">
        {completed
          ? "Verification pipeline completed."
          : `Verification step ${activeIndex + 1} of ${PIPELINE_STEPS.length}: ${currentStep.label} — ${currentStep.desc}`}
      </p>
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-5">
        {PIPELINE_STEPS.map((step, idx) => {
          const isDone = completed || activeIndex > idx;
          const isCurrent = !completed && activeIndex === idx;

          return (
            <li
              key={step.key}
              aria-current={isCurrent ? "step" : undefined}
              className={`flex items-center gap-3 rounded-xl border p-3.5 transition-all duration-300 sm:flex-col sm:items-start sm:gap-2 ${
                isDone
                  ? "border-green-200 bg-green-50/60"
                  : isCurrent
                  ? "animate-pulse-ring border-blue-300 bg-blue-50/70"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                  isDone
                    ? "bg-[#15803D] text-white"
                    : isCurrent
                    ? "bg-[#2563EB] text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                {isDone ? (
                  <CheckCircleOutlineIcon className="h-4 w-4" />
                ) : isCurrent ? (
                  <span className="h-2.5 w-2.5 animate-ping rounded-full bg-white" />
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
