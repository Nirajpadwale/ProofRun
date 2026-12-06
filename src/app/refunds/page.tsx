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
import { RefundSubNav } from "@/components/refunds/RefundSubNav";
import {
  AlertTriangleOutlineIcon,
  ArrowRightThinIcon,
  BanShieldIcon,
  CheckCircleOutlineIcon,
  ClockOutlineIcon,
  DocLedgerIcon,
  RefundArrowIcon,
  RupeeMetricIcon,
  VerifyPulseIcon,
} from "@/components/ui/Icons";
import { formatINR } from "@/lib/types";

interface RefundDashboardStats {
  kpis: {
    totalRequests: number;
    autoApproved: number;
    pendingReview: number;
    blocked: number;
    approvedByHuman: number;
    rejected: number;
    escalated: number;
    totalValueRequested: number;
    totalValueApproved: number;
    fraudulentPreventedAmount: number;
    avgReviewTimeMinutes: number;
  };
  outcomeChartData: OutcomeDatum[];
  recentActivity: Array<{
    id: string;
    refundRequestId: string;
    orderNumber: string;
    customerName: string;
    refundStatus: string;
    requestedAmount: number;
    actorType: string;
    actorName: string;
    action: string;
    result: string;
    evidenceReference: string;
    createdAt: string;
  }>;
}

export default function RefundDashboardPage() {
  const [data, setData] = useState<RefundDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch("/api/refunds/dashboard/stats", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
    const onFocus = () => loadStats();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [loadStats]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-12 animate-pulse rounded-xl bg-slate-200/70" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        title="Refund dashboard unavailable"
        description="Unable to load Customer Refund Guard metrics."
        actionLabel="New Refund Request"
        actionHref="/refunds/new"
      />
    );
  }

  const { kpis, outcomeChartData, recentActivity } = data;

  const kpiCards = [
    {
      label: "Total Refund Requests",
      value: kpis.totalRequests.toString(),
      sub: `${kpis.approvedByHuman} human-approved · ${kpis.escalated} escalated`,
      icon: DocLedgerIcon,
      iconColor: "text-[#2563EB]",
      dotColor: "bg-[#2563EB]",
    },
    {
      label: "Auto-Approved Refunds",
      value: kpis.autoApproved.toString(),
      sub: "Cleared all 10 eligibility & policy rules",
      icon: CheckCircleOutlineIcon,
      iconColor: "text-[#16A34A]",
      dotColor: "bg-[#16A34A]",
    },
    {
      label: "Refunds Pending Review",
      value: kpis.pendingReview.toString(),
      sub: "Awaiting support lead or manager decision",
      icon: AlertTriangleOutlineIcon,
      iconColor: "text-[#F59E0B]",
      dotColor: "bg-[#F59E0B]",
    },
    {
      label: "Blocked Refunds",
      value: kpis.blocked.toString(),
      sub: "Duplicates or ineligible requests halted",
      icon: BanShieldIcon,
      iconColor: "text-[#DC2626]",
      dotColor: "bg-[#DC2626]",
    },
    {
      label: "Refund Value Requested",
      value: formatINR(kpis.totalValueRequested),
      sub: "Gross customer refund demand",
      icon: RupeeMetricIcon,
      iconColor: "text-[#2563EB]",
      dotColor: "bg-[#2563EB]",
    },
    {
      label: "Refund Value Approved",
      value: formatINR(kpis.totalValueApproved),
      sub: "Auto-approved + manager-approved total",
      icon: CheckCircleOutlineIcon,
      iconColor: "text-[#16A34A]",
      dotColor: "bg-[#16A34A]",
    },
    {
      label: "Fraudulent Refunds Prevented",
      value: formatINR(kpis.fraudulentPreventedAmount),
      sub: "Blocked & rejected payout exposure",
      icon: BanShieldIcon,
      iconColor: "text-[#7C3AED]",
      dotColor: "bg-[#7C3AED]",
    },
    {
      label: "Average Review Time",
      value: `${kpis.avgReviewTimeMinutes} min`,
      sub: "Human review turnaround time",
      icon: ClockOutlineIcon,
      iconColor: "text-sky-600",
      dotColor: "bg-sky-500",
    },
  ];

  return (
    <div className="animate-fade-slide space-y-6">
      <RefundSubNav />

      {/* Header Strip */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-200/80 bg-violet-50/70 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#7C3AED] uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" aria-hidden="true" />
            <span>Customer Refund Guard</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Refund Verification Overview
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            AI understands customer support refund messages, while ProofRun verifies order
            eligibility, return windows, duplicates, and approval limits before payout.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <Link
            href="/refunds/reviews"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <span>Refund Inbox</span>
            {kpis.pendingReview > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold tabular-nums text-[#B45309]">
                {kpis.pendingReview}
              </span>
            )}
          </Link>

          <Link
            href="/refunds/new"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
          >
            <RefundArrowIcon className="h-4 w-4" />
            <span>New Refund Request</span>
          </Link>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <section
        aria-label="Refund verification metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="flex flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${card.dotColor}`}
                    aria-hidden="true"
                  />
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    {card.label}
                  </p>
                </div>
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50/80 ${card.iconColor}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3">
                <p className="text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
              </div>
            </Card>
          );
        })}
      </section>

      {kpis.totalRequests === 0 ? (
        <EmptyState
          title="No refund requests analyzed yet"
          description="Submit a customer support message (or send via API) to run ProofRun refund verification."
          actionLabel="New Refund Request"
          actionHref="/refunds/new"
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="p-6 lg:col-span-7">
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Refund Verification Outcomes
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Distribution across automated approvals, manual reviews, and blocks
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

          <Card className="flex flex-col p-6 lg:col-span-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <VerifyPulseIcon className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-base font-bold text-slate-900">Recent Refund Activity</h2>
              </div>
              <Link
                href="/refunds/reviews"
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
                  href={`/refunds/${ev.refundRequestId}`}
                  className="block rounded-xl border border-slate-200/70 bg-slate-50/50 p-3 transition-colors hover:border-blue-200 hover:bg-blue-50/30"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-slate-900">
                      {ev.orderNumber} · {ev.customerName}
                    </span>
                    <StatusBadge status={ev.refundStatus} />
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
