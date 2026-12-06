"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftThinIcon,
  ArrowRightThinIcon,
  BriefcaseDealIcon,
  ChevronDownThinIcon,
  CloseThinIcon,
  DatabaseSyncIcon,
  DocLedgerIcon,
  LockGuardIcon,
  MenuThinIcon,
  MessageBubbleIcon,
  NavSlidersIcon,
  ProofRunLogo,
  ProofRunLogoMark,
  RefundArrowIcon,
  UploadArrowIcon,
} from "@/components/ui/Icons";
import { useSession } from "@/components/layout/SessionProvider";
import { useToast } from "@/components/layout/ToastProvider";
import { formatRoleLabel } from "@/lib/types";

interface ModuleSubLink {
  href: string;
  label: string;
  matchExact?: boolean;
}

interface ModuleGroup {
  id: "invoice" | "refund" | "reply" | "crm";
  label: string;
  dashboardHref: string;
  icon: React.ComponentType<{ className?: string }>;
  links: ModuleSubLink[];
}

const MODULE_GROUPS: ModuleGroup[] = [
  {
    id: "invoice",
    label: "Invoice Guard",
    dashboardHref: "/",
    icon: DocLedgerIcon,
    links: [
      { href: "/", label: "Dashboard", matchExact: true },
      { href: "/reviews", label: "Review Inbox" },
      { href: "/upload", label: "Upload Invoice" },
    ],
  },
  {
    id: "refund",
    label: "Refund Guard",
    dashboardHref: "/refunds",
    icon: RefundArrowIcon,
    links: [
      { href: "/refunds", label: "Dashboard", matchExact: true },
      { href: "/refunds/reviews", label: "Review Inbox" },
      { href: "/refunds/new", label: "New Refund Check" },
    ],
  },
  {
    id: "reply",
    label: "Reply Guard",
    dashboardHref: "/replies",
    icon: MessageBubbleIcon,
    links: [
      { href: "/replies", label: "Dashboard", matchExact: true },
      { href: "/replies/reviews", label: "Review Inbox" },
      { href: "/replies/new", label: "Draft & Verify Reply" },
    ],
  },
  {
    id: "crm",
    label: "CRM Update Guard",
    dashboardHref: "/crm",
    icon: BriefcaseDealIcon,
    links: [
      { href: "/crm", label: "Dashboard", matchExact: true },
      { href: "/crm/reviews", label: "Review Inbox" },
      { href: "/crm/new", label: "New CRM Update" },
    ],
  },
];

const PLATFORM_LINKS = [
  { href: "/portal", label: "API Keys & Billing", icon: DatabaseSyncIcon, matchExact: true },
  { href: "/portal/simulator", label: "Client Simulator", icon: LockGuardIcon },
  { href: "/settings", label: "Policy Settings", icon: NavSlidersIcon },
];

function getActiveModuleId(pathname: string): ModuleGroup["id"] | null {
  if (pathname.startsWith("/crm")) return "crm";
  if (pathname.startsWith("/replies")) return "reply";
  if (pathname.startsWith("/refunds")) return "refund";
  if (
    pathname === "/" ||
    pathname.startsWith("/reviews") ||
    pathname.startsWith("/upload") ||
    pathname.startsWith("/invoices")
  ) {
    return "invoice";
  }
  return null;
}

function getBreadcrumb(pathname: string): { section: string; title: string } {
  if (pathname === "/") return { section: "Invoice Guard", title: "Dashboard" };
  if (pathname.startsWith("/reviews"))
    return { section: "Invoice Guard", title: "Review Inbox" };
  if (pathname.startsWith("/upload"))
    return { section: "Invoice Guard", title: "Upload Invoice" };
  if (pathname.startsWith("/invoices")) {
    return {
      section: "Invoice Guard",
      title: pathname.endsWith("/audit") ? "Audit Trail" : "Verification Workspace",
    };
  }
  if (pathname === "/refunds") return { section: "Refund Guard", title: "Dashboard" };
  if (pathname.startsWith("/refunds/reviews"))
    return { section: "Refund Guard", title: "Review Inbox" };
  if (pathname.startsWith("/refunds/new"))
    return { section: "Refund Guard", title: "New Refund Check" };
  if (pathname.startsWith("/refunds/")) {
    return {
      section: "Refund Guard",
      title: pathname.endsWith("/audit") ? "Audit Trail" : "Verification Workspace",
    };
  }
  if (pathname === "/replies") return { section: "Reply Guard", title: "Dashboard" };
  if (pathname.startsWith("/replies/reviews"))
    return { section: "Reply Guard", title: "Review Inbox" };
  if (pathname.startsWith("/replies/new"))
    return { section: "Reply Guard", title: "Draft & Verify Reply" };
  if (pathname.startsWith("/replies/")) {
    return {
      section: "Reply Guard",
      title: pathname.endsWith("/audit") ? "Audit Trail" : "Verification Workspace",
    };
  }
  if (pathname === "/crm") return { section: "CRM Update Guard", title: "Dashboard" };
  if (pathname.startsWith("/crm/reviews"))
    return { section: "CRM Update Guard", title: "Review Inbox" };
  if (pathname.startsWith("/crm/new"))
    return { section: "CRM Update Guard", title: "New CRM Update" };
  if (pathname.startsWith("/crm/")) {
    return {
      section: "CRM Update Guard",
      title: pathname.endsWith("/audit") ? "Audit Trail" : "Verification Workspace",
    };
  }
  if (pathname === "/portal/simulator")
    return { section: "Developer Platform", title: "Client Website Simulator" };
  if (pathname.startsWith("/portal"))
    return { section: "Developer Platform", title: "API Keys & Billing" };
  if (pathname.startsWith("/settings"))
    return { section: "Administration", title: "Policy Settings" };
  return { section: "ProofRun", title: "Workspace" };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return "PR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, refreshSession } = useSession();
  const { addToast } = useToast();

  const isAuthPage = pathname === "/login" || pathname === "/register";

  const activeModuleId = useMemo(() => getActiveModuleId(pathname), [pathname]);
  const breadcrumb = useMemo(() => getBreadcrumb(pathname), [pathname]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const roleMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    document.title = `ProofRun — ${breadcrumb.title} (${breadcrumb.section})`;
  }, [breadcrumb.section, breadcrumb.title]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const drawerEl = mobileDrawerRef.current;
    const focusables = drawerEl?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    focusables?.[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileDrawerOpen(false);
        mobileMenuTriggerRef.current?.focus();
        return;
      }
      if (event.key === "Tab" && focusables && focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileDrawerOpen]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (roleMenuRef.current && !roleMenuRef.current.contains(event.target as Node)) {
        setRoleMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  if (isAuthPage) {
    return <>{children}</>;
  }

  const displayName = user?.name || "Workspace User";
  const displayEmail = user?.email || "";
  const displayRole = user?.role ? formatRoleLabel(user.role) : "Member";
  const displayOrg = user?.organizationName || "ProofRun Workspace";

  const handleSignOut = async () => {
    setRoleMenuOpen(false);
    setMobileDrawerOpen(false);
    await fetch("/api/auth/logout", { method: "POST" });
    await refreshSession();
    addToast({
      title: "Signed out",
      description: "Redirecting to ProofRun sign-in.",
      variant: "info",
    });
    router.push("/login");
  };

  const toggleGroup = (id: string) => {
    setExpandedOverrides((prev) => {
      const current = prev[id] ?? (activeModuleId === id || id === "invoice");
      return { ...prev, [id]: !current };
    });
  };

  const isLinkActive = (link: ModuleSubLink | { href: string; matchExact?: boolean }) => {
    if (link.matchExact) return pathname === link.href;
    return pathname === link.href || pathname.startsWith(`${link.href}/`);
  };

  const primaryCta =
    activeModuleId === "crm"
      ? { href: "/crm/new", label: "New CRM Update", icon: BriefcaseDealIcon }
      : activeModuleId === "reply"
        ? { href: "/replies/new", label: "New Customer Reply", icon: MessageBubbleIcon }
        : activeModuleId === "refund"
          ? { href: "/refunds/new", label: "New Refund Check", icon: RefundArrowIcon }
          : pathname.startsWith("/portal")
            ? { href: "/portal/simulator", label: "Test Simulator", icon: LockGuardIcon }
            : { href: "/upload", label: "Upload Invoice", icon: UploadArrowIcon };

  const PrimaryCtaIcon = primaryCta.icon;

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        {/* Brand Row */}
        <div
          className={`flex h-16 items-center border-b border-slate-200/80 px-4 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          <Link
            href="/"
            aria-label="ProofRun Command Center"
            className="flex items-center overflow-hidden"
          >
            {collapsed ? (
              <ProofRunLogoMark className="h-8 w-8" />
            ) : (
              <ProofRunLogo className="h-8 w-auto" />
            )}
          </Link>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:inline-flex"
          >
            {collapsed ? (
              <ArrowRightThinIcon className="h-3.5 w-3.5" />
            ) : (
              <ArrowLeftThinIcon className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Navigation Groups */}
        <nav aria-label="Workspace modules" className="space-y-5 overflow-y-auto px-3 py-4">
          {/* Guard Modules */}
          <div>
            {!collapsed && (
              <p className="mb-2 px-2 text-[10px] font-bold tracking-wider text-slate-600 uppercase">
                Guard Modules
              </p>
            )}
            <div className="space-y-1">
              {MODULE_GROUPS.map((group) => {
                const Icon = group.icon;
                const isGroupActive = activeModuleId === group.id;
                const isOpen =
                  expandedOverrides[group.id] ?? (isGroupActive || group.id === "invoice");

                if (collapsed) {
                  return (
                    <Link
                      key={group.id}
                      href={group.dashboardHref}
                      onClick={() => setMobileDrawerOpen(false)}
                      aria-label={group.label}
                      title={group.label}
                      className={`flex h-10 w-full items-center justify-center rounded-xl transition-colors ${
                        isGroupActive
                          ? "bg-blue-50 text-[#2563EB]"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </Link>
                  );
                }

                return (
                  <div key={group.id} className="space-y-0.5">
                    <div
                      className={`flex items-center justify-between rounded-xl transition-colors ${
                        isGroupActive
                          ? "bg-blue-50/80 text-[#1D4ED8]"
                          : "text-slate-700 hover:bg-slate-100/80"
                      }`}
                    >
                      <Link
                        href={group.dashboardHref}
                        onClick={() => setMobileDrawerOpen(false)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-[13px] font-semibold"
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isGroupActive ? "text-[#2563EB]" : "text-slate-600"
                          }`}
                        />
                        <span className="truncate">{group.label}</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.id)}
                        aria-label={`Toggle ${group.label} links`}
                        aria-expanded={isOpen}
                        className="mr-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-600 hover:bg-white/70 hover:text-slate-900"
                      >
                        <ChevronDownThinIcon
                          className={`h-3.5 w-3.5 transition-transform ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                    </div>

                    {isOpen && (
                      <div className="ml-4 space-y-0.5 border-l border-slate-200 pl-2.5">
                        {group.links.map((sub) => {
                          const active = isLinkActive(sub);
                          return (
                            <Link
                              key={sub.href}
                              href={sub.href}
                              onClick={() => setMobileDrawerOpen(false)}
                              aria-current={active ? "page" : undefined}
                              className={`block rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors ${
                                active
                                  ? "bg-blue-50 font-semibold text-[#1D4ED8]"
                                  : "font-medium text-slate-600 hover:bg-slate-100/70 hover:text-slate-900"
                              }`}
                            >
                              {sub.label}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Platform & Developers */}
          <div>
            {!collapsed && (
              <p className="mb-2 px-2 text-[10px] font-bold tracking-wider text-slate-600 uppercase">
                Platform & Developers
              </p>
            )}
            <div className="space-y-1">
              {PLATFORM_LINKS.map((item) => {
                const Icon = item.icon;
                const active = isLinkActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label={collapsed ? item.label : undefined}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center rounded-xl transition-colors ${
                      collapsed
                        ? "h-10 justify-center"
                        : "gap-2.5 px-2.5 py-2 text-[13px] font-semibold"
                    } ${
                      active
                        ? "bg-blue-50 text-[#1D4ED8]"
                        : "text-slate-700 hover:bg-slate-100/80 hover:text-slate-900"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-[#2563EB]" : "text-slate-600"
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>
      </div>

      {/* Bottom Tenant Status Card */}
      <div className="border-t border-slate-200/80 p-3">
        {collapsed ? (
          <Link
            href="/portal"
            title={displayOrg}
            className="flex h-10 w-full items-center justify-center rounded-xl bg-slate-100 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-[#2563EB]"
          >
            {getInitials(displayOrg)}
          </Link>
        ) : (
          <div className="rounded-2xl border border-slate-200/90 bg-[#FAFBFF] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                Active Workspace
              </span>
            </div>
            <p className="mt-1.5 truncate text-xs font-bold text-slate-900">{displayOrg}</p>
            <div className="mt-2.5 flex items-center gap-2">
              <Link
                href="/portal"
                className="inline-flex h-7 w-full items-center justify-center rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                API Keys & Billing →
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFBFF] text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-lg focus:bg-[#2563EB] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Primary sidebar navigation"
        className={`fixed inset-y-0 left-0 z-40 hidden border-r border-slate-200/90 bg-white transition-all duration-200 lg:block ${
          sidebarCollapsed ? "w-[72px]" : "w-64"
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileDrawerOpen && (
        <div
          ref={mobileDrawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className="fixed inset-0 z-50 lg:hidden"
        >
          <button
            type="button"
            aria-label="Close navigation backdrop"
            className="fixed inset-0 h-full w-full cursor-default bg-slate-900/35 backdrop-blur-xs"
            onClick={() => {
              setMobileDrawerOpen(false);
              mobileMenuTriggerRef.current?.focus();
            }}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 border-r border-slate-200 bg-white shadow-xl">
            <div className="flex justify-end px-3 pt-3 lg:hidden">
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  mobileMenuTriggerRef.current?.focus();
                }}
                aria-label="Close navigation drawer"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
              >
                <CloseThinIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="h-[calc(100%-2.75rem)]">{renderSidebarContent(false)}</div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div
        className={`flex min-h-screen flex-col transition-all duration-200 ${
          sidebarCollapsed ? "lg:pl-[72px]" : "lg:pl-64"
        }`}
      >
        {/* Top Sticky Navbar */}
        <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            {/* Left: Mobile Drawer Trigger + Breadcrumb */}
            <div className="flex min-w-0 items-center gap-3">
              <button
                ref={mobileMenuTriggerRef}
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileDrawerOpen}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
              >
                <MenuThinIcon className="h-5 w-5" />
              </button>

              <Link href="/" className="shrink-0 lg:hidden" aria-label="ProofRun Home">
                <ProofRunLogoMark className="h-7 w-7" />
              </Link>

              <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
                <span className="font-medium text-slate-600">{breadcrumb.section}</span>
                <span aria-hidden="true" className="text-slate-500">
                  /
                </span>
                <span className="truncate font-bold text-slate-900">{breadcrumb.title}</span>
              </div>
            </div>

            {/* Right: Contextual Primary Action + API Shortcut + Account Menu */}
            <div className="flex shrink-0 items-center gap-2.5">
              <Link
                href="/portal"
                title="API Keys & Billing"
                className={`hidden h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors md:inline-flex ${
                  pathname.startsWith("/portal")
                    ? "border-blue-300 bg-blue-50 text-[#2563EB]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <DatabaseSyncIcon className="h-3.5 w-3.5 text-slate-500" />
                <span>API Portal</span>
              </Link>

              <Link
                href={primaryCta.href}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 active:scale-[0.99]"
              >
                <PrimaryCtaIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{primaryCta.label}</span>
              </Link>

              {/* Profile & Account Menu */}
              <div ref={roleMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setRoleMenuOpen((prev) => !prev)}
                  aria-expanded={roleMenuOpen}
                  aria-haspopup="dialog"
                  className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1 text-left transition-colors hover:border-slate-300 hover:bg-slate-50"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[11px] font-bold text-[#2563EB]"
                  >
                    {getInitials(displayName)}
                  </span>
                  <div className="hidden max-w-[140px] leading-tight sm:block">
                    <p className="truncate text-xs font-bold text-slate-900">{displayName}</p>
                    <p className="truncate text-[10px] font-medium text-slate-600">
                      {displayRole}
                    </p>
                  </div>
                  <span className="sr-only">Account menu</span>
                  <ChevronDownThinIcon className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                </button>

                {roleMenuOpen && (
                  <div
                    role="dialog"
                    aria-label="Account and workspace controls"
                    className="animate-fade-slide absolute right-0 mt-2 max-h-[30rem] w-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/8"
                  >
                    <div className="rounded-xl bg-[#FAFBFF] px-3 py-2.5 text-xs">
                      <p className="font-bold text-slate-900">{displayName}</p>
                      {displayEmail && (
                        <p className="truncate text-[11px] text-slate-600">{displayEmail}</p>
                      )}
                      <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-1.5 text-[11px]">
                        <span className="truncate font-semibold text-slate-700">
                          {displayOrg}
                        </span>
                        <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                          {displayRole}
                        </span>
                      </div>
                    </div>

                    <div className="my-1.5 space-y-0.5 border-b border-slate-100 pb-1.5 text-xs">
                      <Link
                        href="/portal"
                        onClick={() => setRoleMenuOpen(false)}
                        className="flex items-center justify-between rounded-lg px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <span>API Keys & Billing</span>
                        <span aria-hidden="true" className="text-slate-600">
                          →
                        </span>
                      </Link>
                      <Link
                        href="/portal/simulator"
                        onClick={() => setRoleMenuOpen(false)}
                        className="flex items-center justify-between rounded-lg px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <span>Client Website Simulator</span>
                        <span aria-hidden="true" className="text-slate-600">
                          →
                        </span>
                      </Link>
                      <Link
                        href="/settings"
                        onClick={() => setRoleMenuOpen(false)}
                        className="flex items-center justify-between rounded-lg px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <span>Policy Settings</span>
                        <span aria-hidden="true" className="text-slate-600">
                          →
                        </span>
                      </Link>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
                    >
                      <LockGuardIcon className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 focus:outline-none sm:px-6 sm:py-8 lg:px-8"
        >
          {children}
        </main>

        {/* Semantic Footer */}
        <footer className="border-t border-slate-200/80 bg-white/80">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-slate-600 sm:px-6 lg:px-8">
            <p className="font-medium">
              ProofRun — Pre-Execution Verification Layer for AI Workflows
            </p>
            <p>WCAG 2.1 AA · Verified against business records &amp; policy controls</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
