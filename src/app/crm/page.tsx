"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { DynamicOutcomeChart as OutcomeChart } from "@/components/dashboard/DynamicOutcomeChart";
import { CrmSubNav } from "@/components/crm/CrmSubNav";
import { StatusBadge } from "@/components/ui/Badge";
import {
  BriefcaseDealIcon,
  CheckCircleOutlineIcon,
  ClockOutlineIcon,
  DatabaseSyncIcon,
  NavInboxIcon,
  ShieldWarningIcon,
} from "@/components/ui/Icons";

interface CrmStatsResponse {
  kpis: {
    totalAnalyzed: number;
    autoApplied: number;
    totalApplied: number;
    pendingReview: number;
    blocked: number;
    escalated: number;
    rejected: number;
    duplicatesDetected: number;
    dealValueChangesReviewed: number;
    forecastChangesPrevented: number;
    avgReviewTimeMinutes: number;
  };
  outcomeChartData: Array<{ name: string; value: number; color: string }>;
  recentActivity: Array<{
    id: string;
    crmUpdateRequestId: string;
    actorType: string;
    actorName: string;
    action: string;
    result: string;
    evidenceReference: string;
    createdAt: string;
    crmUpdate: {
      id: string;
      accountName: string;
      dealCode: string;
      updateType: string;
      status: string;
      riskScore: number;
    };
  }>;
}

export default function CrmDashboardPage() {
  const [data, setData] = useState<CrmStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/dashboard/stats")
      .then((res) => res.json())
      .then((json: CrmStatsResponse) => {
        if (active) setData(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const kpis = data?.kpis;

  return (
    <div className="space-y-6">
      <CrmSubNav />

      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
            CRM Update Guard
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            CRM Update Verification Dashboard
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            AI can propose CRM updates from call notes and emails, while ProofRun
            validates deals, owners, duplicates, and pipeline policies before revenue data changes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/crm/reviews"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
          >
            <NavInboxIcon className="h-4 w-4 text-slate-500" />
            Open CRM Review Inbox
          </Link>
          <Link
            href="/crm/new"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
          >
            <BriefcaseDealIcon className="h-4 w-4" />
            New CRM Update
          </Link>
        </div>
      </div>

      {/* 8 KPI Cards */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Total CRM Updates Analyzed
              </span>
              <DatabaseSyncIcon className="h-4 w-4 text-[#2563EB]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis?.totalAnalyzed ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Accounts, contacts & deal pipeline
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Auto-Approved & Applied
              </span>
              <CheckCircleOutlineIcon className="h-4 w-4 text-[#16A34A]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#15803D] tabular-nums">
              {kpis?.autoApplied ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Total applied to CRM: {kpis?.totalApplied ?? 0}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Updates Pending Review
              </span>
              <ClockOutlineIcon className="h-4 w-4 text-[#F59E0B]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#B45309] tabular-nums">
              {kpis?.pendingReview ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Escalated: {kpis?.escalated ?? 0} · Rejected: {kpis?.rejected ?? 0}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Updates Blocked
              </span>
              <ShieldWarningIcon className="h-4 w-4 text-[#DC2626]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#B91C1C] tabular-nums">
              {kpis?.blocked ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Unauthorized closes & deletes stopped
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Duplicate Records Detected
              </span>
              <ShieldWarningIcon className="h-4 w-4 text-[#F59E0B]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis?.duplicatesDetected ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Duplicate contacts & deals caught
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Deal-Value Changes Reviewed
              </span>
              <BriefcaseDealIcon className="h-4 w-4 text-[#7C3AED]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis?.dealValueChangesReviewed ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Value shifts above configured % limit
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Forecast-Impacting Prevented
              </span>
              <ShieldWarningIcon className="h-4 w-4 text-[#DC2626]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis?.forecastChangesPrevented ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Held before skewing revenue forecast
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Average Review Time
              </span>
              <ClockOutlineIcon className="h-4 w-4 text-[#2563EB]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis?.avgReviewTimeMinutes ?? 7} min
            </p>
            <p className="mt-1 text-xs text-slate-500">
              16 claims & 14 checks per CRM request
            </p>
          </div>
        </div>
      )}

      {/* Chart + Recent Activity Feed */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-bold text-slate-900">CRM Update Outcomes</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Breakdown of applied, human-reviewed, blocked, and escalated proposals.
          </p>
          <div className="mt-4">
            <OutcomeChart data={data?.outcomeChartData ?? []} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            {(data?.outcomeChartData ?? []).map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
              >
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  {item.name}
                </span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Recent CRM Guard Verification Activity
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Chronological stream of proposed, applied, held, and blocked CRM updates.
              </p>
            </div>
            <Link
              href="/crm/reviews"
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              View all updates
            </Link>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {(data?.recentActivity ?? []).length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No CRM verification events recorded yet.
              </p>
            ) : (
              (data?.recentActivity ?? []).slice(0, 8).map((ev) => (
                <Link
                  key={ev.id}
                  href={`/crm/${ev.crmUpdateRequestId}`}
                  className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-slate-50/80"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {ev.crmUpdate.accountName || "CRM Update"}
                      </span>
                      {ev.crmUpdate.dealCode && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {ev.crmUpdate.dealCode}
                        </span>
                      )}
                      <span className="text-[11px] font-medium text-slate-500">
                        {ev.crmUpdate.updateType}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-600">
                      {ev.action} · {ev.evidenceReference || ev.actorName}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <StatusBadge status={ev.crmUpdate.status} />
                  </div>
                </Link>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
