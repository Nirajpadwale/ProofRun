"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckCircleOutlineIcon,
  ChevronDownThinIcon,
  CloseThinIcon,
  MenuThinIcon,
  NavGridIcon,
  NavInboxIcon,
  NavSlidersIcon,
  ProofRunLogoMark,
  BriefcaseDealIcon,
  DatabaseSyncIcon,
  LockGuardIcon,
  MessageBubbleIcon,
  RefundArrowIcon,
  UploadArrowIcon,
  UserProfileThinIcon,
} from "@/components/ui/Icons";
import { useSession } from "@/components/layout/SessionProvider";
import { useToast } from "@/components/layout/ToastProvider";
import { formatRoleLabel } from "@/lib/types";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: NavGridIcon },
  { href: "/reviews", label: "Review Inbox", icon: NavInboxIcon },
  { href: "/refunds", label: "Refunds", icon: RefundArrowIcon },
  { href: "/replies", label: "Customer Replies", icon: MessageBubbleIcon },
  { href: "/crm", label: "CRM Updates", icon: BriefcaseDealIcon },
  { href: "/settings", label: "Policy Settings", icon: NavSlidersIcon },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, users, switchUser, refreshSession, isSwitching } = useSession();
  const { addToast } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const roleMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target as Node)) {
        setRoleMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setRoleMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const handleSelectUser = async (nextId: string) => {
    setRoleMenuOpen(false);
    if (nextId === user.id) return;
    await switchUser(nextId);
    const chosen = users.find((u) => u.id === nextId);
    if (chosen) {
      addToast({
        title: `Switched to ${chosen.name}`,
        description: `Active role: ${formatRoleLabel(chosen.role)}`,
        variant: "info",
      });
    }
  };

  const isRefundSection = pathname.startsWith("/refunds");
  const isReplySection = pathname.startsWith("/replies");
  const isCrmSection = pathname.startsWith("/crm");

  return (
    <div className="min-h-screen bg-[#FAFBFF] text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Left: Brand + Primary Navigation */}
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2 whitespace-nowrap"
            >
              <ProofRunLogoMark className="h-7 w-7 shrink-0" />
              <span className="text-[17px] font-bold tracking-tight text-slate-900">
                Proof<span className="text-[#2563EB]">Run</span>
              </span>
            </Link>

            <nav
              aria-label="Primary"
              className="hidden items-center gap-0.5 lg:flex"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[12.5px] font-medium transition-colors ${
                      isActive
                        ? "bg-blue-50/90 font-semibold text-[#2563EB]"
                        : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right: API Portal + Role/Company Switcher + Primary Action CTA */}
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/portal"
              title="API Keys, Modules & Usage Billing"
              aria-label="API Keys, Modules & Usage Billing"
              className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors sm:inline-flex ${
                pathname.startsWith("/portal")
                  ? "border-blue-300 bg-blue-50 text-[#2563EB]"
                  : "border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-white hover:text-[#2563EB]"
              }`}
            >
              <DatabaseSyncIcon className="h-4 w-4" />
            </Link>

            <div ref={roleMenuRef} className="relative hidden sm:block">
              <button
                type="button"
                disabled={isSwitching}
                onClick={() => setRoleMenuOpen((prev) => !prev)}
                aria-expanded={roleMenuOpen}
                aria-haspopup="listbox"
                aria-label="Switch active reviewer role"
                className="inline-flex h-9 max-w-[175px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-semibold whitespace-nowrap text-slate-800 transition-colors hover:border-slate-300 hover:bg-white"
              >
                <UserProfileThinIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span className="truncate">
                  {user.name} · {formatRoleLabel(user.role)}
                </span>
                <ChevronDownThinIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              </button>

              {roleMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Account, company portal, and roles"
                  className="animate-fade-slide absolute right-0 mt-2 max-h-[28rem] w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg shadow-slate-900/8"
                >
                  <div className="mb-1 rounded-lg bg-slate-50 px-3 py-2 text-[11px]">
                    <p className="font-bold text-slate-900">
                      {user.organizationName || "Acme Manufacturing Pvt. Ltd."}
                    </p>
                    <p className="text-slate-500">
                      {user.isAuthenticatedUser ? "Registered Company Session" : "Acme Demo Sandbox"}
                    </p>
                  </div>

                  <div className="mb-1.5 grid grid-cols-2 gap-1 border-b border-slate-100 pb-2 text-[11px]">
                    <Link
                      href="/portal"
                      onClick={() => setRoleMenuOpen(false)}
                      className="rounded-lg bg-blue-50/70 px-2.5 py-1.5 font-semibold text-[#1D4ED8] hover:bg-blue-100"
                    >
                      API Keys & Billing
                    </Link>
                    <Link
                      href="/portal/simulator"
                      onClick={() => setRoleMenuOpen(false)}
                      className="rounded-lg bg-violet-50/70 px-2.5 py-1.5 font-semibold text-[#6D28D9] hover:bg-violet-100"
                    >
                      Client Simulator
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setRoleMenuOpen(false)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Register Company
                    </Link>
                    <Link
                      href="/login"
                      onClick={() => setRoleMenuOpen(false)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Company Login
                    </Link>
                  </div>

                  {users.map((u) => {
                    const selected = u.id === user.id;
                    const roleSub =
                      u.role === "ADMIN"
                        ? "Admin · Full policy & approval access"
                        : u.role === "FINANCE_MANAGER"
                        ? "Finance Manager · High-value refunds (>₹5,000)"
                        : u.role === "SUPPORT_LEAD"
                        ? "Support Lead · Refunds up to ₹5,000"
                        : u.role === "SUPPORT_AGENT"
                        ? "Support Agent · Intake & case view only"
                        : u.role === "COMPLIANCE_OFFICER"
                        ? "Compliance Officer · Read-only audit & policy view"
                        : u.role === "SALES_REPRESENTATIVE"
                        ? "Sales Rep · Submit CRM update proposals"
                        : u.role === "SALES_MANAGER"
                        ? "Sales Manager · Deals up to ₹10,00,000"
                        : u.role === "SALES_DIRECTOR"
                        ? "Sales Director · Very high-value deals (>₹10L)"
                        : "Finance Reviewer · Invoice verification";
                    return (
                      <button
                        key={u.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          if (user.isAuthenticatedUser && u.id !== user.id) {
                            setRoleMenuOpen(false);
                            window.location.href = "/login";
                            return;
                          }
                          void handleSelectUser(u.id);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                          selected
                            ? "bg-blue-50 font-semibold text-[#1D4ED8]"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{u.name}</p>
                          <p className="text-[11px] text-slate-500">{roleSub}</p>
                        </div>
                        {selected && (
                          <CheckCircleOutlineIcon className="h-4 w-4 shrink-0 text-[#2563EB]" />
                        )}
                      </button>
                    );
                  })}

                  {user.isAuthenticatedUser && (
                    <button
                      type="button"
                      onClick={async () => {
                        setRoleMenuOpen(false);
                        await fetch("/api/auth/logout", { method: "POST" });
                        await refreshSession();
                        addToast({
                          title: "Switched to Acme Demo Workspace",
                          variant: "info",
                        });
                      }}
                      className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <LockGuardIcon className="h-3.5 w-3.5" />
                      Switch to Acme Demo Workspace
                    </button>
                  )}
                </div>
              )}
            </div>

            <Link
              href={
                isCrmSection
                  ? "/crm/new"
                  : isReplySection
                  ? "/replies/new"
                  : isRefundSection
                  ? "/refunds/new"
                  : "/upload"
              }
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#2563EB] px-3 text-[12.5px] font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 active:scale-[0.99]"
            >
              {isCrmSection ? (
                <BriefcaseDealIcon className="h-3.5 w-3.5 shrink-0" />
              ) : isReplySection ? (
                <MessageBubbleIcon className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <UploadArrowIcon className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                {isCrmSection
                  ? "New CRM Update"
                  : isReplySection
                  ? "New Customer Reply"
                  : isRefundSection
                  ? "New Refund Request"
                  : "Upload Invoice"}
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav"
              aria-label="Toggle navigation menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              {mobileMenuOpen ? (
                <CloseThinIcon className="h-4 w-4" />
              ) : (
                <MenuThinIcon className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div
            id="mobile-nav"
            className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {[
                ...NAV_ITEMS,
                { href: "/upload", label: "Upload Invoice", icon: UploadArrowIcon },
                { href: "/refunds/new", label: "New Refund Request", icon: RefundArrowIcon },
                { href: "/replies/new", label: "New Customer Reply", icon: MessageBubbleIcon },
                { href: "/crm/new", label: "New CRM Update", icon: BriefcaseDealIcon },
                { href: "/portal", label: "API Keys & Billing", icon: DatabaseSyncIcon },
                { href: "/portal/simulator", label: "Client Website Simulator", icon: LockGuardIcon },
                { href: "/register", label: "Register Company", icon: UserProfileThinIcon },
                { href: "/login", label: "Company Login", icon: LockGuardIcon },
              ].map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive
                        ? "bg-blue-50 font-semibold text-[#2563EB]"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              {user.isAuthenticatedUser && (
                <button
                  type="button"
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    await fetch("/api/auth/logout", { method: "POST" });
                    await refreshSession();
                    addToast({
                      title: "Switched to Acme Demo Workspace",
                      variant: "info",
                    });
                  }}
                  className="mt-1 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700"
                >
                  <LockGuardIcon className="h-4 w-4 shrink-0" />
                  <span>Switch to Acme Demo Workspace</span>
                </button>
              )}
            </nav>
            <div className="mt-3 border-t border-slate-100 pt-3 sm:hidden">
              <p className="text-xs font-medium text-slate-500">Active Role</p>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {users.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleSelectUser(u.id)}
                    className={`rounded-lg border px-2.5 py-2 text-left text-xs font-semibold ${
                      u.id === user.id
                        ? "border-blue-200 bg-blue-50 text-[#1D4ED8]"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {u.name} · {formatRoleLabel(u.role)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {children}
      </main>
    </div>
  );
}
