"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MessageBubbleIcon,
  NavGridIcon,
  NavInboxIcon,
} from "@/components/ui/Icons";

const SUB_TABS = [
  { href: "/replies", label: "Reply Dashboard", icon: NavGridIcon, exact: true },
  { href: "/replies/new", label: "New Customer Reply", icon: MessageBubbleIcon, exact: true },
  { href: "/replies/reviews", label: "Reply Review Inbox", icon: NavInboxIcon, exact: false },
];

export function ReplySubNav() {
  const pathname = usePathname();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white px-3 py-2 shadow-xs">
      <nav aria-label="Customer Reply Guard sections" className="flex flex-wrap items-center gap-1">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = tab.exact
            ? pathname === tab.href
            : pathname.startsWith(tab.href);

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`inline-flex h-8 items-center gap-2 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? "bg-blue-50 text-[#2563EB]"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
      <span className="hidden text-[11px] font-semibold tracking-wider text-slate-600 uppercase sm:inline">
        Workflow: Customer Reply Guard
      </span>
    </div>
  );
}
