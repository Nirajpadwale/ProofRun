export const WorkflowTypes = {
  INVOICE_PAYMENT: "INVOICE_PAYMENT",
  CUSTOMER_REFUND: "CUSTOMER_REFUND",
  CUSTOMER_REPLY: "CUSTOMER_REPLY",
  CRM_UPDATE: "CRM_UPDATE",
} as const;

export type WorkflowType = (typeof WorkflowTypes)[keyof typeof WorkflowTypes];

export const UserRoles = {
  FINANCE_REVIEWER: "FINANCE_REVIEWER",
  SUPPORT_AGENT: "SUPPORT_AGENT",
  SUPPORT_LEAD: "SUPPORT_LEAD",
  FINANCE_MANAGER: "FINANCE_MANAGER",
  COMPLIANCE_OFFICER: "COMPLIANCE_OFFICER",
  SALES_REPRESENTATIVE: "SALES_REPRESENTATIVE",
  SALES_MANAGER: "SALES_MANAGER",
  SALES_DIRECTOR: "SALES_DIRECTOR",
  ADMIN: "ADMIN",
} as const;

export type UserRole = (typeof UserRoles)[keyof typeof UserRoles];

export const InvoiceStatuses = {
  PROCESSING: "PROCESSING",
  AUTO_APPROVED: "AUTO_APPROVED",
  NEEDS_REVIEW: "NEEDS_REVIEW",
  BLOCKED: "BLOCKED",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  CORRECTION_REQUESTED: "CORRECTION_REQUESTED",
  ESCALATED: "ESCALATED",
} as const;

export type InvoiceStatus = (typeof InvoiceStatuses)[keyof typeof InvoiceStatuses];

export const RefundStatuses = {
  PROCESSING: "PROCESSING",
  AUTO_APPROVED: "AUTO_APPROVED",
  NEEDS_REVIEW: "NEEDS_REVIEW",
  BLOCKED: "BLOCKED",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  INFO_REQUESTED: "INFO_REQUESTED",
  ESCALATED: "ESCALATED",
} as const;

export type RefundStatus = (typeof RefundStatuses)[keyof typeof RefundStatuses];

export const ReplyStatuses = {
  PROCESSING: "PROCESSING",
  SENT: "SENT",
  NEEDS_REVIEW: "NEEDS_REVIEW",
  BLOCKED: "BLOCKED",
  REJECTED: "REJECTED",
  REVISION_REQUESTED: "REVISION_REQUESTED",
  ESCALATED: "ESCALATED",
} as const;

export type ReplyStatus = (typeof ReplyStatuses)[keyof typeof ReplyStatuses];

export const CrmUpdateStatuses = {
  PROCESSING: "PROCESSING",
  APPLIED: "APPLIED",
  NEEDS_REVIEW: "NEEDS_REVIEW",
  BLOCKED: "BLOCKED",
  REJECTED: "REJECTED",
  REVISION_REQUESTED: "REVISION_REQUESTED",
  ESCALATED: "ESCALATED",
} as const;

export type CrmUpdateStatus = (typeof CrmUpdateStatuses)[keyof typeof CrmUpdateStatuses];

export const CRM_UPDATE_TYPES = [
  "Create new lead",
  "Create new contact",
  "Create new deal",
  "Update deal stage",
  "Update deal value",
  "Update expected close date",
  "Update deal owner",
  "Add deal notes",
  "Add next action",
  "Mark deal as won",
  "Mark deal as lost",
  "Merge duplicate contact",
  "Merge duplicate deal",
] as const;

export type CrmUpdateType = (typeof CRM_UPDATE_TYPES)[number];

export const CRM_DEAL_STAGES = [
  "New",
  "Qualified",
  "Proposal Sent",
  "Negotiation",
  "Won",
  "Lost",
] as const;

export type CrmDealStage = (typeof CRM_DEAL_STAGES)[number];

export const REPLY_CATEGORIES = [
  "Order status",
  "Delivery delay",
  "Product information",
  "Return request",
  "Refund request",
  "Billing question",
  "Technical support",
  "Complaint",
  "Account access",
  "Data-privacy request",
  "Legal or regulatory question",
  "Unknown or unclear request",
] as const;

export type ReplyCategory = (typeof REPLY_CATEGORIES)[number];

export const REPLY_CHANNELS = ["EMAIL", "WHATSAPP", "CHAT", "SUPPORT_TICKET"] as const;
export type ReplyChannel = (typeof REPLY_CHANNELS)[number];

export const ALLOWED_REFUND_REASONS = [
  "Damaged product",
  "Wrong item delivered",
  "Item not received",
  "Duplicate charge",
  "Customer changed mind",
  "Product quality issue",
  "Late delivery",
] as const;

export const RiskLevels = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
} as const;

export type RiskLevel = (typeof RiskLevels)[keyof typeof RiskLevels];

export const ValidationStatuses = {
  PASSED: "PASSED",
  FAILED: "FAILED",
  WARNING: "WARNING",
} as const;

export type ValidationStatus = (typeof ValidationStatuses)[keyof typeof ValidationStatuses];

export const Severities = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
} as const;

export type Severity = (typeof Severities)[keyof typeof Severities];

export const ActorTypes = {
  AI: "AI",
  SYSTEM: "SYSTEM",
  REVIEWER: "REVIEWER",
} as const;

export type ActorType = (typeof ActorTypes)[keyof typeof ActorTypes];

export interface LineItemDTO {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface ExtractedInvoiceData {
  vendorName: string;
  vendorGstNumber: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  invoiceAmount: number;
  currency: string;
  lineItems: LineItemDTO[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  poNumber: string;
  bankAccountNumber: string;
  invoiceDescription: string;
  rawTextExcerpt?: string;
}

export interface ExtractedRefundData {
  customerName: string;
  customerEmail: string;
  orderId: string;
  productName: string;
  productCategory: string;
  purchaseDate: string;
  deliveryDate: string;
  refundReason: string;
  requestedAmount: number;
  currency: string;
  refundMethod: string;
  customerSentiment: string;
  evidenceMentioned: string;
}

export interface ExtractedReplyData {
  customerIssue: string;
  requestedAction: string;
  replyCategory: string;
  productOrOrderReferenced: string;
  orderStatusClaimed: string;
  deliveryDatePromised: string;
  refundPromised: string;
  discountPromised: string;
  replacementPromised: string;
  priceChangePromised: string;
  policyRuleReferenced: string;
  knowledgeBaseSourceReferenced: string;
  customerDataMentioned: string;
  tone: string;
  sentiment: string;
  escalationNeeded: boolean;
  commitmentMade: string;
}

export interface ExtractedCrmUpdateData {
  updateType: string;
  secondaryAction: string;
  accountName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  dealCode: string;
  dealName: string;
  dealValue: number | null;
  dealStage: string;
  expectedCloseDate: string;
  dealOwner: string;
  leadSource: string;
  nextAction: string;
  notes: string;
  productOrService: string;
  decisionMakers: string;
  risksOrBlockers: string;
  lossReason: string;
  evidenceSummary: string;
  hasSupportingEvidence: boolean;
  isDeleteRequest: boolean;
  isPrivacyConsentChange: boolean;
}

export interface RiskBreakdownItem {
  factor: string;
  points: number;
  reason: string;
}

export interface DemoSessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organizationId?: string;
  organizationName?: string;
  isAuthenticatedUser?: boolean;
}

export interface ProofRunModulePricing {
  key: WorkflowType;
  title: string;
  description: string;
  pricePerCallInr: number;
  dashboardHref: string;
}

export const MODULE_PRICING_CATALOG: ProofRunModulePricing[] = [
  {
    key: "INVOICE_PAYMENT",
    title: "Invoice Payment Verification",
    description: "Validates uploaded invoices against vendor master, POs, GST, and duplicate history before payout.",
    pricePerCallInr: 5,
    dashboardHref: "/",
  },
  {
    key: "CUSTOMER_REFUND",
    title: "Customer Refund Guard",
    description: "Verifies refund requests against order history, return window, proof of damage, and duplicate claims.",
    pricePerCallInr: 4,
    dashboardHref: "/refunds",
  },
  {
    key: "CUSTOMER_REPLY",
    title: "Customer Reply Guard",
    description: "Checks AI customer support replies for unapproved promises, PII exposure, and KB alignment.",
    pricePerCallInr: 2,
    dashboardHref: "/replies",
  },
  {
    key: "CRM_UPDATE",
    title: "CRM Update Guard",
    description: "Validates proposed CRM deal stage, value, owner, close date, and duplicate contacts before updating.",
    pricePerCallInr: 4,
    dashboardHref: "/crm",
  },
];

export const DEMO_USERS: DemoSessionUser[] = [
  {
    id: "user-reviewer-1",
    name: "Aarav Mehta",
    email: "aarav.mehta@proofrun.demo",
    role: "FINANCE_REVIEWER",
    organizationId: "org-acme",
    organizationName: "Acme Manufacturing Pvt. Ltd.",
  },
  {
    id: "user-support-agent-1",
    name: "Neha Kapoor",
    email: "neha.kapoor@proofrun.demo",
    role: "SUPPORT_AGENT",
  },
  {
    id: "user-support-lead-1",
    name: "Vikram Rao",
    email: "vikram.rao@proofrun.demo",
    role: "SUPPORT_LEAD",
  },
  {
    id: "user-finance-manager-1",
    name: "Rohan Deshmukh",
    email: "rohan.deshmukh@proofrun.demo",
    role: "FINANCE_MANAGER",
  },
  {
    id: "user-compliance-1",
    name: "Meera Iyer",
    email: "meera.iyer@proofrun.demo",
    role: "COMPLIANCE_OFFICER",
  },
  {
    id: "user-sales-rep-1",
    name: "Karan Verma",
    email: "karan.verma@proofrun.demo",
    role: "SALES_REPRESENTATIVE",
  },
  {
    id: "user-sales-mgr-1",
    name: "Siddharth Menon",
    email: "siddharth.menon@proofrun.demo",
    role: "SALES_MANAGER",
  },
  {
    id: "user-sales-dir-1",
    name: "Ananya Deshmukh",
    email: "ananya.deshmukh@proofrun.demo",
    role: "SALES_DIRECTOR",
  },
  {
    id: "user-admin-1",
    name: "Priya Nair",
    email: "priya.nair@proofrun.demo",
    role: "ADMIN",
  },
];

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case "ADMIN":
      return "Admin";
    case "FINANCE_MANAGER":
      return "Finance Manager";
    case "SUPPORT_LEAD":
      return "Support Lead";
    case "SUPPORT_AGENT":
      return "Support Agent";
    case "COMPLIANCE_OFFICER":
      return "Compliance Officer";
    case "SALES_REPRESENTATIVE":
      return "Sales Representative";
    case "SALES_MANAGER":
      return "Sales Manager";
    case "SALES_DIRECTOR":
      return "Sales Director";
    default:
      return "Finance Reviewer";
  }
}

export function formatINR(amount: number, currency = "INR"): string {
  const safeCurrency = /^[A-Za-z]{3}$/.test((currency || "").trim())
    ? currency.trim().toUpperCase()
    : "INR";
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.abs(safeAmount - Math.round(safeAmount)) > 0.001;

  try {
    return new Intl.NumberFormat(safeCurrency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency: safeCurrency,
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  }
}
