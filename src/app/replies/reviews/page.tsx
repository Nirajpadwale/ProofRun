"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ReplySubNav } from "@/components/replies/ReplySubNav";
import { RiskBadge, StatusBadge } from "@/components/ui/Badge";
import { PaginationControls } from "@/components/ui/PaginationControls";
import type { PaginationMeta } from "@/lib/shared/pagination";
import { SearchThinIcon, ShieldWarningIcon } from "@/components/ui/Icons";

interface ReplyListRow {
  id: string;
  customerName: string;
  customerEmail: string;
  channel: string;
  ticketReference: string;
  orderNumber: string;
  category: string;
  sentiment: string;
  draftReply: string;
  finalReply: string;
  riskScore: number;
  riskLevel: string;
  status: string;
  failedCount: number;
  hasUnsupportedPromise: boolean;
  hasPrivacyLegalRisk: boolean;
  isHistorical: boolean;
  sentAt: string | null;
  createdAt: string;
}

const REPLY_FILTERS = [
  { key: "all", label: "All" },
  { key: "needs_review", label: "Needs Review" },
  { key: "blocked", label: "Blocked" },
  { key: "sent", label: "Sent" },
  { key: "high_risk", label: "High Risk" },
  { key: "unsupported_promise", label: "Unsupported Promise" },
  { key: "privacy_legal_risk", label: "Privacy / Legal Risk" },
  { key: "complaints", label: "Complaints" },
  { key: "negative_sentiment", label: "Negative Sentiment" },
  { key: "escalated", label: "Escalated" },
];

export default function ReplyReviewsPage() {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [replies, setReplies] = useState<ReplyListRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadReplies = useCallback(
    async (nextFilter: string, nextSearch: string, nextPage: number) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({
          filter: nextFilter,
          search: nextSearch,
          page: String(nextPage),
          limit: "25",
        });
        const res = await fetch(`/api/replies?${qs.toString()}`);
        const data = await res.json();
        setReplies(data.replies ?? []);
        setPagination(data.pagination ?? null);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadReplies(filter, search, page);
    }, 150);
    return () => clearTimeout(timer);
  }, [filter, page, search, loadReplies]);

  return (
    <div className="space-y-6">
      <ReplySubNav />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Customer Reply Review Inbox
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Filter blocked drafts, unsafe promises, complaints, and privacy-sensitive replies
            before customer delivery.
          </p>
        </div>
        <Link
          href="/replies/new"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
        >
          New Customer Reply
        </Link>
      </div>

      {/* Filter & Search Bar */}
      <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div role="search" className="relative block">
          <SearchThinIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-600" />
          <label htmlFor="reply-inbox-search" className="sr-only">
            Search customer replies
          </label>
          <input
            id="reply-inbox-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by customer, email, order ID (ORD-2001), category, or draft text..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/50 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reply filters">
          {REPLY_FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setFilter(f.key);
                  setPage(1);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-[#2563EB] bg-blue-50 text-[#1D4ED8]"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Replies Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              Customer reply verification queue showing customer, channel, draft preview, risk,
              and delivery status
            </caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th scope="col" className="px-4 py-3">
                  Customer / Order
                </th>
                <th scope="col" className="px-4 py-3">
                  Channel
                </th>
                <th scope="col" className="px-4 py-3">
                  Category & Sentiment
                </th>
                <th scope="col" className="px-4 py-3">
                  Draft Preview
                </th>
                <th scope="col" className="px-4 py-3">
                  Failed Checks
                </th>
                <th scope="col" className="px-4 py-3">
                  Risk
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                    Loading customer reply queue...
                  </td>
                </tr>
              ) : replies.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                    No customer replies match the selected filter.
                  </td>
                </tr>
              ) : (
                replies.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-semibold text-slate-900">{row.customerName}</p>
                      <p className="text-xs text-slate-500">
                        {row.orderNumber || "No order linked"}
                        {row.ticketReference ? ` · ${row.ticketReference}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {row.channel}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="text-xs font-semibold text-slate-800">{row.category}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Sentiment: {row.sentiment}
                      </p>
                    </td>
                    <td className="max-w-xs px-4 py-3.5 align-top">
                      <p className="line-clamp-2 text-xs text-slate-600">
                        {row.finalReply || row.draftReply}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      {row.failedCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-[#B91C1C] tabular-nums">
                          <ShieldWarningIcon className="h-3 w-3" />
                          {row.failedCount} failed
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-500">0 failed</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <RiskBadge level={row.riskLevel} score={row.riskScore} />
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right align-top">
                      <Link
                        href={`/replies/${row.id}`}
                        className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-[#2563EB]"
                      >
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          pagination={pagination}
          onPageChange={setPage}
          itemLabel="customer replies"
        />
      </div>
    </div>
  );
}
