"use client";

import React from "react";
import { CheckCircleOutlineIcon } from "@/components/ui/Icons";

const REPLY_PIPELINE_STEPS = [
  { key: "MESSAGE_RECEIVED", label: "Message Received", desc: "Capture channel & attachment" },
  { key: "CONTEXT_KB", label: "KB & Order Lookup", desc: "Retrieve approved sources" },
  { key: "AI_DRAFT", label: "AI Draft Reply", desc: "Classify & draft response" },
  { key: "CLAIMS", label: "16 Claims Extracted", desc: "Isolate promises & PII" },
  { key: "VALIDATION", label: "14 Policy Checks", desc: "Verify facts & rules" },
  { key: "RISK_SCORE", label: "Risk Scored", desc: "Score 0–100 risk index" },
  { key: "ROUTE_OUTBOX", label: "Routed / Sent", desc: "Send, review, or block" },
] as const;

export function ReplyPipelineStepper({
  activeIndex,
  completed,
}: {
  activeIndex: number;
  completed: boolean;
}) {
  const currentStep = completed
    ? REPLY_PIPELINE_STEPS[REPLY_PIPELINE_STEPS.length - 1]
    : REPLY_PIPELINE_STEPS[Math.min(Math.max(activeIndex, 0), REPLY_PIPELINE_STEPS.length - 1)];

  return (
    <div aria-label="Customer Reply verification pipeline progress" className="w-full">
      <p className="sr-only" aria-live="polite">
        {completed
          ? "Customer reply verification pipeline completed."
          : `Reply step ${activeIndex + 1} of ${REPLY_PIPELINE_STEPS.length}: ${currentStep.label}`}
      </p>
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7">
        {REPLY_PIPELINE_STEPS.map((step, idx) => {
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
