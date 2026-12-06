"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { RiskBadge, StatusBadge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { RefundSubNav } from "@/components/refunds/RefundSubNav";
import {
  ArrowLeftThinIcon,
  AuditTrailIcon,
  UserProfileThinIcon,
  VerifyPulseIcon,
} from "@/components/ui/Icons";
import { formatINR } from "@/lib/types";

interface RefundAuditResponse {
  refundRequest: {
    id: string;
    orderNumberRaw: string;
    customerNameRaw: string;
    productNameRaw: string;
    requestedAmount: number;
    currency: string;
    status: string;
    riskScore: number;
    riskLevel: string;
  };
  events: Array<{
    id: string;
    actorType: string;
    actorName: string;
    action: string;
    result: string;
    evidenceReference: string;
    createdAt: string;
  }>;
}

const ACTOR_STYLES: Record<string, { badge: string; iconBg: string; label: string }> = {
  AI: {
    badge: "bg-violet-50 text-[#6D28D9] border-violet-200",
    iconBg: "bg-[#7C3AED] text-white",
    label: "AI",
  },
  SYSTEM: {
    badge: "bg-blue-50 text-[#1D4ED8] border-blue-200",
    iconBg: "bg-[#2563EB] text-white",
    label: "System",
  },
  REVIEWER: {
    badge: "bg-green-50 text-[#15803D] border-green-200",
    iconBg: "bg-[#15803D] text-white",
    label: "Reviewer",
  },
};

export default function RefundAuditTrailPage() {
  const params = useParams<{ id: string }>();
  const refundId = params?.id;
  const [data, setData] = useState<RefundAuditResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!refundId) return;
    fetch(`/api/refunds/audit/${refundId}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => setData(json))
      .finally(() => setLoading(false));
  }, [refundId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-12 animate-pulse rounded-xl bg-slate-200/70" />
        <div className="h-96 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        title="Refund audit trail not found"
        description="Unable to locate audit events for this refund request."
        actionLabel="Back to Refund Inbox"
        actionHref="/refunds/reviews"
      />
    );
  }

  const { refundRequest: rr, events } = data;

  return (
    <div className="animate-fade-slide space-y-6">
      <RefundSubNav />

      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
        <div>
          <Link
            href={`/refunds/${rr.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#2563EB]"
          >
            <ArrowLeftThinIcon className="h-3.5 w-3.5" />
            <span>Back to Refund Detail</span>
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <AuditTrailIcon className="h-5 w-5 text-[#7C3AED]" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Refund Audit Trail · {rr.orderNumberRaw}
            </h1>
            <StatusBadge status={rr.status} />
            <RiskBadge level={rr.riskLevel} score={rr.riskScore} />
          </div>
          <p className="mt-1 text-xs tabular-nums text-slate-600">
            {rr.customerNameRaw} · {rr.productNameRaw} ·{" "}
            {formatINR(rr.requestedAmount, rr.currency)} · {events.length} recorded events
          </p>
        </div>

        <Link
          href="/refunds/reviews"
          className="inline-flex h-9 shrink-0 items-center rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          Refund Inbox
        </Link>
      </div>

      <Card className="p-6">
        <ol className="relative space-y-5 border-l-2 border-slate-200 pl-6">
          {events.map((ev) => {
            const style = ACTOR_STYLES[ev.actorType] ?? ACTOR_STYLES.SYSTEM;
            return (
              <li key={ev.id} className="relative">
                <span
                  className={`absolute -left-[33px] flex h-6 w-6 items-center justify-center rounded-full ring-4 ring-white ${style.iconBg}`}
                  aria-hidden="true"
                >
                  {ev.actorType === "REVIEWER" ? (
                    <UserProfileThinIcon className="h-3.5 w-3.5" />
                  ) : (
                    <VerifyPulseIcon className="h-3.5 w-3.5" />
                  )}
                </span>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${style.badge}`}
                      >
                        {style.label}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{ev.action}</span>
                    </div>
                    <time className="text-xs font-medium tabular-nums text-slate-500">
                      {new Date(ev.createdAt).toLocaleString()}
                    </time>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
                    <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-800">
                      Result: {ev.result}
                    </span>
                    <span className="text-slate-600">
                      Actor:{" "}
                      <span className="font-semibold text-slate-800">{ev.actorName}</span>
                    </span>
                    {ev.evidenceReference && (
                      <span className="text-slate-600">
                        Evidence:{" "}
                        <span className="font-mono font-semibold text-[#2563EB]">
                          {ev.evidenceReference}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </Card>
    </div>
  );
}
