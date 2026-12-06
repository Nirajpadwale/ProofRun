import React from "react";

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/[0.03] transition-shadow duration-200 ${className}`}
    >
      {children}
    </div>
  );
}
