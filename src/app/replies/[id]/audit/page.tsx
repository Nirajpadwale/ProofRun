"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ReplySubNav } from "@/components/replies/ReplySubNav";
import { RiskBadge, StatusBadge } from "@/components/ui/Badge";
import { ArrowLeftThinIcon } from "@/components/ui/Icons";

interface ReplyAuditPayload {
  reply: {
    id: string;
    category: string;
    status: string;
    riskScore: number;
    riskLevel: string;
    channel: string;
    customerName: string;
    orderNumber: string;
    createdAt: string;
    processedAt: string | null;
    sentAt: string | null;
  };
  events: Array<{
    id: string;
    actorType: string;
    actorName: string;
    action: string;
    result: string;
    evidenceReference: string;
    detailsJson: string;
    createdAt: string;
  }>;
}

export default function ReplyAuditTrailPage() {
  const params = useParams<{ id: string }>();
  const replyId = params?.id;
  const [data, setData] = useState<ReplyAuditPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!replyId) return;
    fetch(`/api/replies/audit/${replyId}`)
      .then((res) => res.json())
      .then((json: ReplyAuditPayload) => setData(json))
      .finally(() => setLoading(false));
  }, [replyId]);

  return (
    <div className="space-y-6">
      <ReplySubNav />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href={`/replies/${replyId}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline"
          >
            <ArrowLeftThinIcon className="h-3.5 w-3.5" />
            Back to Reply Verification Detail
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Customer Reply Audit Trail
          </h1>
          {data?.reply && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={data.reply.status} />
              <RiskBadge level={data.reply.riskLevel} score={data.reply.riskScore} />
              <span className="text-xs font-semibold text-slate-600">
                {data.reply.customerName} · {data.reply.channel} · {data.reply.category}
                {data.reply.orderNumber ? ` · ${data.reply.orderNumber}` : ""}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        {loading ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading audit events...</p>
        ) : !data?.events?.length ? (
          <p className="py-8 text-center text-sm text-slate-500">No audit events recorded.</p>
        ) : (
          <ol className="relative space-y-6 border-l border-slate-200 pl-6">
            {data.events.map((ev) => (
              <li key={ev.id} className="relative">
                <span
                  className={`absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-white ${
                    ev.actorType === "AI"
                      ? "bg-[#7C3AED]"
                      : ev.actorType === "REVIEWER"
                      ? "bg-[#16A34A]"
                      : "bg-[#2563EB]"
                  }`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {ev.actorType}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{ev.action}</span>
                  </div>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {new Date(ev.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Actor: <span className="font-semibold text-slate-800">{ev.actorName}</span> · Result:{" "}
                  <span className="font-semibold text-slate-800">{ev.result}</span>
                </p>
                {ev.evidenceReference && (
                  <p className="mt-1 text-xs text-slate-500">
                    Evidence / Ref: {ev.evidenceReference}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
