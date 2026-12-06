import React from "react";
import Image from "next/image";

interface IconProps {
  className?: string;
}

export function ProofRunLogoMark({ className = "h-7 w-7" }: IconProps) {
  return (
    <Image
      src="/logo-mark.png"
      alt="ProofRun"
      width={40}
      height={40}
      priority
      className={`${className} shrink-0 object-contain select-none`}
    />
  );
}

export function ProofRunLogo({ className = "h-9 w-auto" }: IconProps) {
  return (
    <Image
      src="/logo.png"
      alt="ProofRun — The Seatbelt for AI Work"
      width={180}
      height={48}
      priority
      className={`${className} shrink-0 object-contain select-none`}
    />
  );
}

export function NavGridIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <rect
        x="2"
        y="2"
        width="5"
        height="5"
        rx="1.25"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <rect
        x="9"
        y="2"
        width="5"
        height="5"
        rx="1.25"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <rect
        x="2"
        y="9"
        width="5"
        height="5"
        rx="1.25"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <rect
        x="9"
        y="9"
        width="5"
        height="5"
        rx="1.25"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

export function NavInboxIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M2.5 4.25C2.5 3.42 3.17 2.75 4 2.75H12C12.83 2.75 13.5 3.42 13.5 4.25V11.75C13.5 12.58 12.83 13.25 12 13.25H4C3.17 13.25 2.5 12.58 2.5 11.75V4.25Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M2.5 9.5H5.4L6.3 11H9.7L10.6 9.5H13.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function NavSlidersIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M2.5 4.5H13.5M2.5 11.5H13.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle
        cx="5.5"
        cy="4.5"
        r="1.6"
        fill="#FFFFFF"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <circle
        cx="10.5"
        cy="11.5"
        r="1.6"
        fill="#FFFFFF"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

export function UploadArrowIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M8 10.5V3M8 3L5 6M8 3L11 6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3 10.5V12C3 12.55 3.45 13 4 13H12C12.55 13 13 12.55 13 12V10.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DocLedgerIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 2.25H9.75L12.5 5V13C12.5 13.41 12.16 13.75 11.75 13.75H4C3.59 13.75 3.25 13.41 3.25 13V3C3.25 2.59 3.59 2.25 4 2.25Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M5.5 7.75H10.25M5.5 10.5H8.75"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CheckCircleOutlineIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M5.6 8.1L7.25 9.75L10.6 6.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AlertTriangleOutlineIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M8 2.5L14 13H2L8 2.5Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M8 6.5V9.25" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="8" cy="11.1" r="0.7" fill="currentColor" />
    </svg>
  );
}

export function BanShieldIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M4.2 4.2L11.8 11.8"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RupeeMetricIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.5 3.25H11.5M4.5 6.25H11.5M4.5 3.25H7.25C8.9 3.25 9.75 4.1 9.75 5.5C9.75 6.9 8.9 7.85 7.25 7.85H4.75L9.75 13"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ClockOutlineIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M8 4.75V8.25L10.25 9.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AuditTrailIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <circle cx="4.5" cy="4" r="1.5" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="4.5" cy="12" r="1.5" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M4.5 5.5V10.5M8.25 4H13M8.25 8H13M8.25 12H11.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DatabaseSourceIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <ellipse cx="8" cy="4" rx="5" ry="1.8" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M3 4V12C3 13 5.24 13.8 8 13.8C10.76 13.8 13 13 13 12V4"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M3 8C3 9 5.24 9.8 8 9.8C10.76 9.8 13 9 13 8"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

export function VerifyPulseIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M2 8.25H4.6L6.2 4.25L9.2 11.75L11 8.25H14"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ArrowRightThinIcon({ className = "h-3.5 w-3.5" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 8H12.5M12.5 8L8.75 4.25M12.5 8L8.75 11.75"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ArrowLeftThinIcon({ className = "h-3.5 w-3.5" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M12.5 8H3.5M3.5 8L7.25 4.25M3.5 8L7.25 11.75"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ChevronDownThinIcon({ className = "h-3.5 w-3.5" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.5 6.25L8 9.75L11.5 6.25"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SearchThinIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M10.5 10.5L13.5 13.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function UserProfileThinIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <circle cx="8" cy="5.25" r="2.5" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M3.25 13.25C3.75 10.85 5.65 9.5 8 9.5C10.35 9.5 12.25 10.85 12.75 13.25"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CloseThinIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.25 4.25L11.75 11.75M11.75 4.25L4.25 11.75"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MenuThinIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 6H16.5M3.5 10H16.5M3.5 14H16.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RefundArrowIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M5.5 4.25L2.75 7L5.5 9.75"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3 7H9.5C11.57 7 13.25 8.68 13.25 10.75C13.25 12.15 12.15 13.25 10.75 13.25H6.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MessageBubbleIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M2.5 4C2.5 3.17 3.17 2.5 4 2.5H12C12.83 2.5 13.5 3.17 13.5 4V10C13.5 10.83 12.83 11.5 12 11.5H6L3 13.75V11.5H4C3.17 11.5 2.5 10.83 2.5 10V4Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M5 6H11M5 8.5H8.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PackageOrderIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M8 2L13.5 4.8V11.2L8 14L2.5 11.2V4.8L8 2Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M2.5 4.8L8 7.6L13.5 4.8M8 7.6V14"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function KnowledgeBookIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M3 3.25C3 2.56 3.56 2 4.25 2H12.5V13.5H4.25C3.56 13.5 3 12.94 3 12.25V3.25Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M3 11.5H12.5M6 5H10M6 7.5H9.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function LockGuardIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <rect
        x="3.5"
        y="7"
        width="9"
        height="6.5"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M5.5 7V5C5.5 3.62 6.62 2.5 8 2.5C9.38 2.5 10.5 3.62 10.5 5V7"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="8" cy="10.25" r="0.85" fill="currentColor" />
    </svg>
  );
}

export function SendPlaneIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M13.5 2.5L7.25 8.75M13.5 2.5L9.5 13.5L7.25 8.75L2.5 6.5L13.5 2.5Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShieldWarningIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M8 1.75L13.25 3.75V7.75C13.25 11.15 10.95 13.65 8 14.5C5.05 13.65 2.75 11.15 2.75 7.75V3.75L8 1.75Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M8 5.25V8.5M8 10.75H8.01"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BriefcaseDealIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <rect
        x="2"
        y="4.5"
        width="12"
        height="9"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M5.75 4.5V3.25C5.75 2.56 6.31 2 7 2H9C9.69 2 10.25 2.56 10.25 3.25V4.5"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="M2 8.25H14" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function DatabaseSyncIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <ellipse cx="8" cy="4" rx="5" ry="1.75" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M3 4V8C3 8.97 5.24 9.75 8 9.75C10.76 9.75 13 8.97 13 8V4"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M3 8V12C3 12.97 5.24 13.75 8 13.75C10.76 13.75 13 12.97 13 12V8"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}
