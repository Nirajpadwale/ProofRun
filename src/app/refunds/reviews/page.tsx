"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { RiskBadge, StatusBadge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PaginationControls } from "@/components/ui/PaginationControls";
import type { PaginationMeta } from "@/lib/shared/pagination";
import { RefundSubNav } from "@/components/refunds/RefundSubNav";
import { ArrowRightThinIcon, RefundArrowIcon, SearchThinIcon } from "@/components/ui/Icons";
import { formatINR } from "@/lib/types";

interface RefundInboxRow {
  id: string;
  customerName: string;
  orderId: string;
  productName: string;
  requestedAmount: number;
  currency: string;
  refundReason: string;
  riskScore: number;
  riskLevel: string;
  status: string;
  failedCount: number;
  createdAt: string;
}

const FILTERS = [
  { key: "all", label: "All" },
  { key: "needs_review", label: "Needs review" },
  { key: "blocked", label: "Blocked" },
  { key: "auto_approved", label: "Auto-approved" },
  { key: "high_risk", label: "High risk" },
  { key: "duplicate_risk", label: "Duplicate refund risk" },
  { key: "missing_evidence", label: "Missing evidence" },
  { key: "above_limit", label: "Above approval limit" },
] as const;

export default function RefundReviewInboxPage() {
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [refunds, setRefunds] = useState<RefundInboxRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    params.set("filter", filter);
    params.set("page", String(page));
    params.set("limit", "25");
    if (search.trim()) params.set("search", search.trim());
    fetch(`/api/refunds?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setRefunds(data.refunds ?? []);
          setPagination(data.pagination ?? null);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [filter, page, search]);

  return (
    <div className="animate-fade-slide space-y-6">
      <RefundSubNav />

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Refund Review Inbox
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect flagged, high-value, duplicate-risk, and auto-approved refund requests.
          </p>
        </div>

        <Link
          href="/refunds/new"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
        >
          <RefundArrowIcon className="h-4 w-4" />
          <span>New Refund Request</span>
        </Link>
      </div>

      {/* Filters + Search */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTERS.map((f) => {
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => {
                    setFilter(f.key);
                    setPage(1);
                  }}
                  aria-pressed={active}
                  className={`h-8 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div role="search" className="w-full xl:w-72">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLoading(true);
                const params = new URLSearchParams();
                params.set("filter", filter);
                if (search.trim()) params.set("search", search.trim());
                fetch(`/api/refunds?${params.toString()}`, { cache: "no-store" })
                  .then((res) => (res.ok ? res.json() : null))
                  .then((data) => {
                    if (data) setRefunds(data.refunds ?? []);
                  })
                  .finally(() => setLoading(false));
              }}
              className="relative"
            >
              <SearchThinIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-600" />
              <label htmlFor="refund-inbox-search" className="sr-only">
                Search customer, order ID, or product
              </label>
              <input
                id="refund-inbox-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search customer, ORD-..., product..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </form>
          </div>
        </div>
      </Card>

      {loading ? (
        <Card className="p-6">
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        </Card>
      ) : refunds.length === 0 ? (
        <EmptyState
          title="No refund requests match this filter"
          description="Try switching to 'All' or submit a new refund request."
          actionLabel="New Refund Request"
          actionHref="/refunds/new"
        />
      ) : (
        <Card className="overflow-hidden">
          <div
            role="region"
            aria-label="Refund verification queue"
            className="overflow-x-auto"
          >
            <table className="w-full min-w-[1020px] border-collapse text-left text-sm">
              <caption className="sr-only">
                Refund verification queue listing customer, order ID, requested amount, policy
                checks, and status
              </caption>
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                    Customer
                  </th>
                  <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                    Order ID
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Product
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">
                    Refund Amount
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Reason
                  </th>
                  <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                    Risk Level
                  </th>
                  <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                    Checks
                  </th>
                  <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                    Requested
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {refunds.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-blue-50/30">
                    <td className="px-4 py-3.5 font-semibold whitespace-nowrap text-slate-900">
                      <Link href={`/refunds/${item.id}`} className="hover:text-[#2563EB]">
                        {item.customerName}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold whitespace-nowrap text-slate-700">
                      {item.orderId}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{item.productName}</td>
                    <td className="px-4 py-3.5 text-right font-semibold whitespace-nowrap tabular-nums text-slate-900">
                      {formatINR(item.requestedAmount, item.currency)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{item.refundReason}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <RiskBadge level={item.riskLevel} score={item.riskScore} />
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                          item.failedCount > 0
                            ? "bg-red-50 text-[#B91C1C]"
                            : "bg-green-50 text-[#15803D]"
                        }`}
                      >
                        {item.failedCount} failed
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs whitespace-nowrap tabular-nums text-slate-500">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <Link
                        href={`/refunds/${item.id}`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB]"
                      >
                        <span>Review</span>
                        <ArrowRightThinIcon className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationControls
            pagination={pagination}
            onPageChange={setPage}
            itemLabel="refund requests"
          />
        </Card>
      )}
    </div>
  );
}
