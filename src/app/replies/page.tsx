"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { DynamicOutcomeChart as OutcomeChart } from "@/components/dashboard/DynamicOutcomeChart";
import { ReplySubNav } from "@/components/replies/ReplySubNav";
import { StatusBadge } from "@/components/ui/Badge";
import {
  CheckCircleOutlineIcon,
  ClockOutlineIcon,
  LockGuardIcon,
  MessageBubbleIcon,
  NavInboxIcon,
  SendPlaneIcon,
  ShieldWarningIcon,
} from "@/components/ui/Icons";

interface ReplyStatsResponse {
  kpis: {
    totalMessages: number;
    autoSent: number;
    totalSent: number;
    needsReview: number;
    blocked: number;
    escalated: number;
    rejected: number;
    unsafePromisesPrevented: number;
    sensitiveDataLeaksPrevented: number;
    avgReviewTimeMinutes: number;
  };
  outcomeChartData: Array<{ name: string; value: number; color: string }>;
  recentActivity: Array<{
    id: string;
    customerReplyId: string;
    actorType: string;
    actorName: string;
    action: string;
    result: string;
    evidenceReference: string;
    createdAt: string;
    reply: {
      id: string;
      category: string;
      status: string;
      customerName: string;
      orderNumber: string;
      channel: string;
    };
  }>;
}

export default function RepliesDashboardPage() {
  const [data, setData] = useState<ReplyStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/replies/dashboard/stats")
      .then((res) => res.json())
      .then((json: ReplyStatsResponse) => {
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
      <ReplySubNav />

      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
            Customer Reply Guard
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Customer Reply Verification Dashboard
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            AI drafts support replies, while ProofRun verifies facts against Order DB,
            Product Catalog, and Knowledge Base before any message reaches the customer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/replies/reviews"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
          >
            <NavInboxIcon className="h-4 w-4 text-slate-500" />
            Open Review Inbox
          </Link>
          <Link
            href="/replies/new"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
          >
            <MessageBubbleIcon className="h-4 w-4" />
            New Customer Reply
          </Link>
        </div>
      </div>

      {/* KPI Grid (7 Reply Guard Metrics) */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 7 }).map((_, i) => (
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
                Messages Checked
              </span>
              <MessageBubbleIcon className="h-4 w-4 text-[#2563EB]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis?.totalMessages ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Email, WhatsApp, chat & tickets
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Auto-Sent Replies
              </span>
              <SendPlaneIcon className="h-4 w-4 text-[#16A34A]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#15803D] tabular-nums">
              {kpis?.autoSent ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Total delivered to Outbox: {kpis?.totalSent ?? 0}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Needs Human Review
              </span>
              <ClockOutlineIcon className="h-4 w-4 text-[#F59E0B]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#B45309] tabular-nums">
              {kpis?.needsReview ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Escalated: {kpis?.escalated ?? 0} · Rejected: {kpis?.rejected ?? 0}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Blocked Unsafe Replies
              </span>
              <ShieldWarningIcon className="h-4 w-4 text-[#DC2626]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#B91C1C] tabular-nums">
              {kpis?.blocked ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Stopped before reaching customers
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Unsafe Promises Prevented
              </span>
              <ShieldWarningIcon className="h-4 w-4 text-[#DC2626]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis?.unsafePromisesPrevented ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Unverified dates, refunds & credits caught
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Sensitive Leaks Prevented
              </span>
              <LockGuardIcon className="h-4 w-4 text-[#7C3AED]" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis?.sensitiveDataLeaksPrevented ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              PII & restricted advice guardrails
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:col-span-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Average Human Review Turnaround & Policy Mode
              </span>
              <CheckCircleOutlineIcon className="h-4 w-4 text-[#2563EB]" />
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-4">
              <p className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                {kpis?.avgReviewTimeMinutes ?? 6} min
              </p>
              <span className="text-xs text-slate-600">
                16 checkable claims + 14 policy rules checked per customer reply
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Outcome Breakdown + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-bold text-slate-900">Reply Routing Outcomes</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Distribution of verified, reviewed, and blocked customer replies.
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
                Recent Customer Reply Verification Feed
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Live audit trail of drafted, blocked, edited, and sent customer replies.
              </p>
            </div>
            <Link
              href="/replies/reviews"
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              View all replies
            </Link>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {(data?.recentActivity ?? []).length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No reply verification activity recorded yet.
              </p>
            ) : (
              (data?.recentActivity ?? []).slice(0, 8).map((ev) => (
                <Link
                  key={ev.id}
                  href={`/replies/${ev.customerReplyId}`}
                  className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-slate-50/80"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {ev.reply.customerName}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        {ev.reply.channel}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {ev.reply.category}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-600">
                      {ev.action} · {ev.evidenceReference || ev.actorName}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <StatusBadge status={ev.reply.status} />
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
