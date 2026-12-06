"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CrmSubNav } from "@/components/crm/CrmSubNav";
import { RiskBadge, StatusBadge } from "@/components/ui/Badge";
import { PaginationControls } from "@/components/ui/PaginationControls";
import type { PaginationMeta } from "@/lib/shared/pagination";
import { SearchThinIcon, ShieldWarningIcon } from "@/components/ui/Icons";

interface CrmReviewRow {
  id: string;
  accountName: string;
  contactName: string;
  dealName: string;
  dealCode: string;
  updateType: string;
  proposedChange: string;
  riskScore: number;
  riskLevel: string;
  status: string;
  failedCount: number;
  flaggedCount: number;
  createdAt: string;
}

const CRM_FILTERS = [
  { key: "all", label: "All" },
  { key: "needs_review", label: "Needs review" },
  { key: "blocked", label: "Blocked" },
  { key: "auto_approved", label: "Auto-approved" },
  { key: "high_risk", label: "High risk" },
  { key: "duplicate_risk", label: "Duplicate risk" },
  { key: "deal_value_risk", label: "Deal-value risk" },
  { key: "stage_transition_risk", label: "Stage-transition risk" },
  { key: "forecast_impacting", label: "Forecast-impacting update" },
];

export default function CrmReviewsPage() {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [updates, setUpdates] = useState<CrmReviewRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadUpdates = useCallback(
    async (nextFilter: string, nextSearch: string, nextPage: number) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({
          filter: nextFilter,
          search: nextSearch,
          page: String(nextPage),
          limit: "25",
        });
        const res = await fetch(`/api/crm/updates?${qs.toString()}`);
        const data = await res.json();
        setUpdates(data.updates ?? []);
        setPagination(data.pagination ?? null);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadUpdates(filter, search, page);
    }, 150);
    return () => clearTimeout(timer);
  }, [filter, page, search, loadUpdates]);

  return (
    <div className="space-y-6">
      <CrmSubNav />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            CRM Update Review Inbox
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect flagged CRM proposals, duplicate contacts, unverified value changes, and
            forecasting updates before modifying revenue records.
          </p>
        </div>
        <Link
          href="/crm/new"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
        >
          New CRM Update
        </Link>
      </div>

      {/* Filter & Search Bar */}
      <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div role="search" className="relative block">
          <SearchThinIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-600" />
          <label htmlFor="crm-inbox-search" className="sr-only">
            Search CRM updates
          </label>
          <input
            id="crm-inbox-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by account, contact, deal ID (DEAL-2001), update type, or summary..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/50 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="CRM update filters">
          {CRM_FILTERS.map((f) => {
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

      {/* CRM Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              CRM update verification inbox showing account, deal, proposed change, risk, and
              status
            </caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th scope="col" className="px-4 py-3">
                  Account & Contact
                </th>
                <th scope="col" className="px-4 py-3">
                  Deal
                </th>
                <th scope="col" className="px-4 py-3">
                  Update Type
                </th>
                <th scope="col" className="px-4 py-3">
                  Proposed Change
                </th>
                <th scope="col" className="px-4 py-3">
                  Checks Flagged
                </th>
                <th scope="col" className="px-4 py-3">
                  Risk
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3">
                  Requested
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                    Loading CRM verification inbox...
                  </td>
                </tr>
              ) : updates.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                    No CRM updates match the selected filter.
                  </td>
                </tr>
              ) : (
                updates.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-semibold text-slate-900">{row.accountName}</p>
                      <p className="text-xs text-slate-500">{row.contactName}</p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="text-xs font-semibold text-slate-800">{row.dealName}</p>
                      {row.dealCode && (
                        <p className="text-[11px] font-medium text-slate-500">
                          {row.dealCode}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {row.updateType}
                      </span>
                    </td>
                    <td className="max-w-xs px-4 py-3.5 align-top">
                      <p className="line-clamp-2 text-xs text-slate-600">
                        {row.proposedChange}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      {row.flaggedCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-[#B91C1C] tabular-nums">
                          <ShieldWarningIcon className="h-3 w-3" />
                          {row.flaggedCount} flagged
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
                    <td className="px-4 py-3.5 align-top text-xs text-slate-500 tabular-nums">
                      {new Date(row.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3.5 text-right align-top">
                      <Link
                        href={`/crm/${row.id}`}
                        className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-[#2563EB]"
                      >
                        Review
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
          itemLabel="CRM updates"
        />
      </div>
    </div>
  );
}
