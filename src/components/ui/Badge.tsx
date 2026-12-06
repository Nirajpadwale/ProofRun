import React from "react";

const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string; label: string }> =
  {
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
      text: "text-[#92400E]",
      dot: "bg-[#F59E0B]",
      label: "Needs review",
    },
    REVISION_REQUESTED: {
      bg: "bg-amber-50 border-amber-200",
      text: "text-[#92400E]",
      dot: "bg-[#F59E0B]",
      label: "Revision requested",
    },
    CORRECTION_REQUESTED: {
      bg: "bg-amber-50 border-amber-200",
      text: "text-[#92400E]",
      dot: "bg-[#F59E0B]",
      label: "Correction requested",
    },
    INFO_REQUESTED: {
      bg: "bg-amber-50 border-amber-200",
      text: "text-[#92400E]",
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
  MEDIUM: "bg-amber-50 text-[#92400E] border-amber-200",
  HIGH: "bg-orange-50 text-[#9A3412] border-orange-200",
  CRITICAL: "bg-red-50 text-[#B91C1C] border-red-200",
};

function StatusGlyph({ status }: { status: string }) {
  if (
    status === "AUTO_APPROVED" ||
    status === "APPROVED" ||
    status === "SENT" ||
    status === "APPLIED"
  ) {
    return (
      <svg viewBox="0 0 12 12" fill="none" className="h-3 w-3 shrink-0" aria-hidden="true">
        <path
          d="M2.5 6.2L4.9 8.5L9.5 3.6"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (status === "BLOCKED" || status === "REJECTED") {
    return (
      <svg viewBox="0 0 12 12" fill="none" className="h-3 w-3 shrink-0" aria-hidden="true">
        <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
        <path
          d="M3.8 8.2L8.2 3.8"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (
    status === "NEEDS_REVIEW" ||
    status === "REVISION_REQUESTED" ||
    status === "CORRECTION_REQUESTED" ||
    status === "INFO_REQUESTED" ||
    status === "ESCALATED"
  ) {
    return (
      <svg viewBox="0 0 12 12" fill="none" className="h-3 w-3 shrink-0" aria-hidden="true">
        <path
          d="M6 2L10.6 10H1.4L6 2Z"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path d="M6 5.1V7.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="6" cy="8.7" r="0.6" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 12 12" fill="none" className="h-3 w-3 shrink-0" aria-hidden="true">
      <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M6 3.5V6.2L7.7 7.2"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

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
      <StatusGlyph status={status} />
      <span>{style.label}</span>
    </span>
  );
}

export function RiskBadge({ level, score }: { level: string; score?: number }) {
  const cls = RISK_STYLES[level] ?? "bg-slate-100 text-slate-700 border-slate-200";
  const label = level.charAt(0) + level.slice(1).toLowerCase();

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${cls}`}
    >
      {level === "LOW" ? (
        <svg viewBox="0 0 12 12" fill="none" className="h-3 w-3 shrink-0" aria-hidden="true">
          <path
            d="M2.5 6.2L4.9 8.5L9.5 3.6"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : level === "CRITICAL" ? (
        <svg viewBox="0 0 12 12" fill="none" className="h-3 w-3 shrink-0" aria-hidden="true">
          <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
          <path
            d="M4 4L8 8M8 4L4 8"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 12 12" fill="none" className="h-3 w-3 shrink-0" aria-hidden="true">
          <path
            d="M6 2L10.6 10H1.4L6 2Z"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M6 5.1V7.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      )}
      <span>{label}</span>
      {typeof score === "number" && <span>({score})</span>}
    </span>
  );
}

export function ValidationBadge({ status }: { status: string }) {
  if (status === "PASSED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-[#15803D]">
        <svg viewBox="0 0 12 12" fill="none" className="h-3 w-3 shrink-0" aria-hidden="true">
          <path
            d="M2.5 6.2L4.9 8.5L9.5 3.6"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>Passed</span>
      </span>
    );
  }
  if (status === "WARNING" || status === "NEEDS_REVIEW") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
        <svg viewBox="0 0 12 12" fill="none" className="h-3 w-3 shrink-0" aria-hidden="true">
          <path
            d="M6 2L10.6 10H1.4L6 2Z"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M6 5.1V7.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
        <span>{status === "NEEDS_REVIEW" ? "Needs review" : "Warning"}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-[#B91C1C]">
      <svg viewBox="0 0 12 12" fill="none" className="h-3 w-3 shrink-0" aria-hidden="true">
        <path
          d="M3.5 3.5L8.5 8.5M8.5 3.5L3.5 8.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <span>Failed</span>
    </span>
  );
}
