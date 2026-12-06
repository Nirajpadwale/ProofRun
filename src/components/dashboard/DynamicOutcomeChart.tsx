"use client";

import dynamic from "next/dynamic";
import type { OutcomeDatum } from "@/components/dashboard/OutcomeChart";

export type { OutcomeDatum };

export const DynamicOutcomeChart = dynamic(
  () => import("@/components/dashboard/OutcomeChart").then((m) => m.OutcomeChart),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="h-[220px] w-full animate-pulse rounded-xl bg-slate-100"
      />
    ),
  }
);
