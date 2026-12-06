"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { RiskBadge, StatusBadge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PaginationControls } from "@/components/ui/PaginationControls";
import type { PaginationMeta } from "@/lib/shared/pagination";
import { ArrowRightThinIcon, SearchThinIcon, UploadArrowIcon } from "@/components/ui/Icons";
import { formatINR } from "@/lib/types";

interface InboxInvoice {
  id: string;
  invoiceNumber: string;
  vendorName: string;
  totalAmount: number;
  currency: string;
  poNumber: string;
  riskScore: number;
  riskLevel: string;
  status: string;
  failedCount: number;
  hasDuplicateRisk: boolean;
  hasBankRisk: boolean;
  isHistorical: boolean;
  uploadedAt: string;
}

const FILTERS = [
  { key: "all", label: "All" },
  { key: "needs_review", label: "Needs review" },
  { key: "blocked", label: "Blocked" },
  { key: "auto_approved", label: "Auto-approved" },
  { key: "high_risk", label: "High risk" },
  { key: "duplicate_risk", label: "Duplicate risk" },
  { key: "bank_risk", label: "Bank-account risk" },
] as const;

export default function ReviewsPage() {
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [invoices, setInvoices] = useState<InboxInvoice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    params.set("filter", filter);
    params.set("page", String(page));
    params.set("limit", "25");
    if (search.trim()) params.set("search", search.trim());
    fetch(`/api/invoices?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setInvoices(data.invoices ?? []);
          setPagination(data.pagination ?? null);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [filter, page, search]);

  return (
    <div className="animate-fade-slide space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Review Inbox</h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect flagged, blocked, and auto-approved invoices with claim-level evidence.
          </p>
        </div>

        <Link
          href="/upload"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
        >
          <UploadArrowIcon className="h-4 w-4" />
          <span>Upload Invoice</span>
        </Link>
      </div>

      {/* Filters + Search */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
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

          <div role="search" className="w-full lg:w-72">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLoading(true);
                const params = new URLSearchParams();
                params.set("filter", filter);
                if (search.trim()) params.set("search", search.trim());
                fetch(`/api/invoices?${params.toString()}`, { cache: "no-store" })
                  .then((res) => (res.ok ? res.json() : null))
                  .then((data) => {
                    if (data) setInvoices(data.invoices ?? []);
                  })
                  .finally(() => setLoading(false));
              }}
              className="relative"
            >
              <SearchThinIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-600" />
              <label htmlFor="inbox-search" className="sr-only">
                Search invoice number, vendor, or PO
              </label>
              <input
                id="inbox-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search invoice #, vendor, PO..."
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
      ) : invoices.length === 0 ? (
        <EmptyState
          title="No invoices match this filter"
          description="Try selecting 'All' or upload an invoice to inspect its verification pipeline."
          actionLabel="Upload Invoice"
          actionHref="/upload"
        />
      ) : (
        <Card className="overflow-hidden">
          <div
            role="region"
            aria-label="Invoices verification queue"
            className="overflow-x-auto"
          >
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <caption className="sr-only">
                Invoices verification queue showing risk score, policy checks, and approval
                status
              </caption>
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                    Invoice #
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Vendor
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">
                    Amount
                  </th>
                  <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                    PO Number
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
                    Uploaded
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="transition-colors hover:bg-blue-50/30">
                    <td className="px-4 py-3.5 font-bold whitespace-nowrap tabular-nums text-slate-900">
                      <Link href={`/invoices/${inv.id}`} className="hover:text-[#2563EB]">
                        {inv.invoiceNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-700">
                      {inv.vendorName}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold whitespace-nowrap tabular-nums text-slate-900">
                      {formatINR(inv.totalAmount, inv.currency)}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs whitespace-nowrap text-slate-600">
                      {inv.poNumber || "—"}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <RiskBadge level={inv.riskLevel} score={inv.riskScore} />
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <StatusBadge status={inv.status} />
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                          inv.failedCount > 0
                            ? "bg-red-50 text-[#B91C1C]"
                            : "bg-green-50 text-[#15803D]"
                        }`}
                      >
                        {inv.failedCount} failed
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs whitespace-nowrap tabular-nums text-slate-500">
                      {new Date(inv.uploadedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <Link
                        href={`/invoices/${inv.id}`}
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
            itemLabel="invoices"
          />
        </Card>
      )}
    </div>
  );
}
