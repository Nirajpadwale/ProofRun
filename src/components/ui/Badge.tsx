import React from "react";

const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string; label: string }> = {
  AUTO_APPROVED: {
    bg: "bg-green-50 border-green-200",
    text: "text-[#15803D]",
    dot: "bg-[#16A34A]",
    label: "Auto-approved",
  },
  APPROVED: {
    bg: "bg-green-50 border-green-200",
    text: "text-[#15803D]",
    dot: "bg-[#16A34A]",
    label: "Approved",
  },
  SENT: {
    bg: "bg-green-50 border-green-200",
    text: "text-[#15803D]",
    dot: "bg-[#16A34A]",
    label: "Sent",
  },
  APPLIED: {
    bg: "bg-green-50 border-green-200",
    text: "text-[#15803D]",
    dot: "bg-[#16A34A]",
    label: "Applied",
  },
  NEEDS_REVIEW: {
    bg: "bg-amber-50 border-amber-200",
    text: "text-[#B45309]",
    dot: "bg-[#F59E0B]",
    label: "Needs review",
  },
  REVISION_REQUESTED: {
    bg: "bg-amber-50 border-amber-200",
    text: "text-[#B45309]",
    dot: "bg-[#F59E0B]",
    label: "Revision requested",
  },
  CORRECTION_REQUESTED: {
    bg: "bg-amber-50 border-amber-200",
    text: "text-[#B45309]",
    dot: "bg-[#F59E0B]",
    label: "Correction requested",
  },
  INFO_REQUESTED: {
    bg: "bg-amber-50 border-amber-200",
    text: "text-[#B45309]",
    dot: "bg-[#F59E0B]",
    label: "Info requested",
  },
  BLOCKED: {
    bg: "bg-red-50 border-red-200",
    text: "text-[#B91C1C]",
    dot: "bg-[#DC2626]",
    label: "Blocked",
  },
  REJECTED: {
    bg: "bg-red-50 border-red-200",
    text: "text-[#B91C1C]",
    dot: "bg-[#DC2626]",
    label: "Rejected",
  },
  PROCESSING: {
    bg: "bg-blue-50 border-blue-200",
    text: "text-[#1D4ED8]",
    dot: "bg-[#2563EB]",
    label: "Processing",
  },
  ESCALATED: {
    bg: "bg-violet-50 border-violet-200",
    text: "text-[#6D28D9]",
    dot: "bg-[#7C3AED]",
    label: "Escalated",
  },
};

const RISK_STYLES: Record<string, string> = {
  LOW: "bg-green-50 text-[#15803D] border-green-200",
  MEDIUM: "bg-amber-50 text-[#B45309] border-amber-200",
  HIGH: "bg-orange-50 text-[#C2410C] border-orange-200",
  CRITICAL: "bg-red-50 text-[#B91C1C] border-red-200",
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] ?? {
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-700",
    dot: "bg-slate-500",
    label: status.replace(/_/g, " "),
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-all duration-200 ${style.bg} ${style.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {style.label}
    </span>
  );
}

export function RiskBadge({
  level,
  score,
}: {
  level: string;
  score?: number;
}) {
  const cls = RISK_STYLES[level] ?? "bg-slate-100 text-slate-700 border-slate-200";
  const label = level.charAt(0) + level.slice(1).toLowerCase();

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      <span>{label}</span>
      {typeof score === "number" && <span className="opacity-80">({score})</span>}
    </span>
  );
}

export function ValidationBadge({ status }: { status: string }) {
  if (status === "PASSED") {
    return (
      <span className="inline-flex items-center rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-[#15803D]">
        Passed
      </span>
    );
  }
  if (status === "WARNING" || status === "NEEDS_REVIEW") {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-[#B45309]">
        {status === "NEEDS_REVIEW" ? "Needs review" : "Warning"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-[#B91C1C]">
      Failed
    </span>
  );
}
