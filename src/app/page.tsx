"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  DynamicOutcomeChart as OutcomeChart,
  OutcomeDatum,
} from "@/components/dashboard/DynamicOutcomeChart";
import {
  AlertTriangleOutlineIcon,
  ArrowRightThinIcon,
  BanShieldIcon,
  CheckCircleOutlineIcon,
  ClockOutlineIcon,
  DocLedgerIcon,
  RupeeMetricIcon,
  UploadArrowIcon,
  VerifyPulseIcon,
} from "@/components/ui/Icons";
import { formatINR } from "@/lib/types";

interface DashboardStatsResponse {
  kpis: {
    totalProcessed: number;
    autoApproved: number;
    pendingReview: number;
    blocked: number;
    approvedByHuman: number;
    rejected: number;
    escalated: number;
    errorsPreventedAmount: number;
    avgReviewTimeMinutes: number;
  };
  outcomeChartData: OutcomeDatum[];
  recentActivity: Array<{
    id: string;
    invoiceId: string;
    invoiceNumber: string;
    vendorName: string;
    invoiceStatus: string;
    totalAmount: number;
    actorType: string;
    actorName: string;
    action: string;
    result: string;
    evidenceReference: string;
    createdAt: string;
  }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/stats", { cache: "no-store" });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.error || "Could not load dashboard metrics.");
      }
      const json: DashboardStatsResponse = await res.json();
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard/stats", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          const errBody = await res.json().catch(() => null);
          throw new Error(errBody?.error || "Could not load dashboard metrics.");
        }
        return res.json() as Promise<DashboardStatsResponse>;
      })
      .then((json) => {
        if (!active) return;
        setData(json);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const onFocus = () => {
      void loadStats();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [loadStats]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <EmptyState
        title="Dashboard unavailable"
        description={error || "Unable to fetch verification telemetry."}
        actionLabel="Upload Invoice"
        actionHref="/upload"
      />
    );
  }

  const { kpis, outcomeChartData, recentActivity } = data;

  const kpiCards = [
    {
      label: "Total Invoices Processed",
      value: kpis.totalProcessed.toString(),
      sub: `${kpis.approvedByHuman} human-approved · ${kpis.escalated} escalated`,
      icon: DocLedgerIcon,
      iconColor: "text-[#2563EB]",
      dotColor: "bg-[#2563EB]",
    },
    {
      label: "Auto-Approved Invoices",
      value: kpis.autoApproved.toString(),
      sub: "Cleared all 10 rules & AI checks",
      icon: CheckCircleOutlineIcon,
      iconColor: "text-[#16A34A]",
      dotColor: "bg-[#16A34A]",
    },
    {
      label: "Invoices Pending Review",
      value: kpis.pendingReview.toString(),
      sub: "Awaiting finance reviewer decision",
      icon: AlertTriangleOutlineIcon,
      iconColor: "text-[#F59E0B]",
      dotColor: "bg-[#F59E0B]",
    },
    {
      label: "Blocked Invoices",
      value: kpis.blocked.toString(),
      sub: "Duplicates or bank mismatches halted",
      icon: BanShieldIcon,
      iconColor: "text-[#DC2626]",
      dotColor: "bg-[#DC2626]",
    },
    {
      label: "Payment Errors Prevented",
      value: formatINR(kpis.errorsPreventedAmount),
      sub: "Exposure stopped pre-disbursement",
      icon: RupeeMetricIcon,
      iconColor: "text-[#7C3AED]",
      dotColor: "bg-[#7C3AED]",
    },
    {
      label: "Average Review Time",
      value: `${kpis.avgReviewTimeMinutes} min`,
      sub: "End-to-end human review turnaround",
      icon: ClockOutlineIcon,
      iconColor: "text-[#2563EB]",
      dotColor: "bg-sky-500",
    },
  ];

  return (
    <div className="animate-fade-slide space-y-6">
      {/* Header Strip */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-blue-50/70 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#2563EB] uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" aria-hidden="true" />
            <span>Payment Verification Gate</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Invoice Verification Overview
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Every AI-extracted invoice is verified claim-by-claim against Purchase Orders,
            Vendor Master records, and fraud policies prior to payment execution.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <Link
            href="/reviews"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <span>Review Inbox</span>
            {kpis.pendingReview > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold tabular-nums text-[#B45309]">
                {kpis.pendingReview}
              </span>
            )}
          </Link>

          <Link
            href="/upload"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
          >
            <UploadArrowIcon className="h-4 w-4" />
            <span>Upload Invoice</span>
          </Link>
        </div>
      </div>

      {/* Problem and Solution Alignment */}
      <section
        aria-labelledby="problem-solution-heading"
        className="rounded-2xl border border-blue-200/80 bg-white p-5 shadow-xs"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <h2 id="problem-solution-heading" className="text-sm font-bold text-slate-900">
              Problem and Solution: Safe AI Workflow Automation
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              AI agents accelerate invoice processing, refunds, customer replies, and CRM
              updates—but unverified outputs risk duplicate payouts, policy violations, and
              corrupted records.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-7">
            <div className="rounded-xl border border-slate-200/80 bg-[#FAFBFF] p-3">
              <p className="text-xs font-bold text-[#1D4ED8]">Intelligent Systems</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                Extracts claims and cross-checks POs, order ledgers, KB policies, and CRM
                history before execution.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-[#FAFBFF] p-3">
              <p className="text-xs font-bold text-[#15803D]">Workflow Optimization</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                Low-risk work auto-approves instantly; risky items escalate with evidence for
                human review.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-[#FAFBFF] p-3">
              <p className="text-xs font-bold text-slate-900">Team Productivity</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                Eliminates manual cross-checking across finance, support, and RevOps with
                immutable audit trails.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6 KPI Cards */}
      <section
        aria-label="Key verification metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="flex flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${card.dotColor}`}
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    {card.label}
                  </p>
                </div>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50/80 ${card.iconColor}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3">
                <p className="text-3xl font-bold tracking-tight tabular-nums text-slate-900">
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
              </div>
            </Card>
          );
        })}
      </section>

      {kpis.totalProcessed === 0 ? (
        <EmptyState
          title="No invoices processed yet"
          description="Upload a PDF or image invoice (or send via API) to run ProofRun verification."
          actionLabel="Upload First Invoice"
          actionHref="/upload"
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Outcomes Chart */}
          <Card className="p-6 lg:col-span-7">
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Invoice Verification Outcomes
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Breakdown across automated decisions and human reviews
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {outcomeChartData.map((d) => (
                  <span
                    key={d.name}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50/70 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-700"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: d.color }}
                      aria-hidden="true"
                    />
                    {d.name}: {d.value}
                  </span>
                ))}
              </div>
            </div>
            <OutcomeChart data={outcomeChartData} />
          </Card>

          {/* Recent Activity Feed */}
          <Card className="flex flex-col p-6 lg:col-span-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <VerifyPulseIcon className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-base font-bold text-slate-900">
                  Recent Verification Activity
                </h2>
              </div>
              <Link
                href="/reviews"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
              >
                <span>View all</span>
                <ArrowRightThinIcon className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div
              className="flex-1 space-y-2.5 overflow-y-auto pr-1"
              style={{ maxHeight: "300px" }}
            >
              {recentActivity.map((ev) => (
                <Link
                  key={ev.id}
                  href={`/invoices/${ev.invoiceId}`}
                  className="block rounded-xl border border-slate-200/70 bg-slate-50/50 p-3 transition-colors hover:border-blue-200 hover:bg-blue-50/30"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-slate-900">
                      {ev.invoiceNumber} · {ev.vendorName}
                    </span>
                    <StatusBadge status={ev.invoiceStatus} />
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-700">
                    {ev.action} <span className="text-slate-600">·</span>{" "}
                    <span className="font-semibold text-[#2563EB]">{ev.result}</span>
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums text-slate-500">
                    <span className="truncate">{ev.actorName}</span>
                    <span className="shrink-0">{new Date(ev.createdAt).toLocaleString()}</span>
                  </div>
                </Link>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
