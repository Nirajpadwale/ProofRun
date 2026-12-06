import { z } from "zod";

export const lineItemSchema = z.object({
  description: z.string().min(1),
  quantity: z.number().nonnegative(),
  unitPrice: z.number().nonnegative(),
  amount: z.number().nonnegative(),
});

export const extractedInvoiceSchema = z.object({
  vendorName: z.string().default(""),
  vendorGstNumber: z.string().default(""),
  invoiceNumber: z.string().default(""),
  invoiceDate: z.string().default(""),
  dueDate: z.string().default(""),
  invoiceAmount: z.number().nonnegative().default(0),
  currency: z
    .string()
    .default("INR")
    .transform((v) => (/^[A-Za-z]{3}$/.test(v.trim()) ? v.trim().toUpperCase() : "INR")),
  lineItems: z.array(lineItemSchema).default([]),
  subtotal: z.number().nonnegative().default(0),
  taxAmount: z.number().nonnegative().default(0),
  totalAmount: z.number().nonnegative().default(0),
  poNumber: z.string().default(""),
  bankAccountNumber: z.string().default(""),
  invoiceDescription: z.string().default(""),
  rawTextExcerpt: z.string().optional(),
});

export const aiVerificationResponseSchema = z.object({
  descriptionMatchesPo: z.boolean(),
  vendorMatchesMaster: z.boolean(),
  suspiciousWordingDetected: z.boolean(),
  internallyConsistent: z.boolean(),
  uncertaintyFlag: z.boolean(),
  confidence: z.number().min(0).max(1),
  explanation: z.string().min(1),
});

export const reviewerDecisionSchema = z.object({
  comment: z.string().max(1000).optional().default(""),
});

export const policyUpdateSchema = z.object({
  maxAutoApprovalAmount: z.number().min(0).max(100000000),
  humanApprovalThreshold: z.number().min(0).max(100000000),
  blockDuplicateInvoices: z.boolean(),
  blockChangedBankAccounts: z.boolean(),
  requirePoMatching: z.boolean(),
  requireGstValidation: z.boolean(),
  approvalRoles: z.array(z.enum(["FINANCE_REVIEWER", "ADMIN"])).min(1),
});

// Customer Refund Guard Schemas
export const extractedRefundSchema = z.object({
  customerName: z.string().default(""),
  customerEmail: z.string().default(""),
  orderId: z.string().default(""),
  productName: z.string().default(""),
  productCategory: z.string().default(""),
  purchaseDate: z.string().default(""),
  deliveryDate: z.string().default(""),
  refundReason: z.string().default(""),
  requestedAmount: z.number().nonnegative().default(0),
  currency: z
    .string()
    .default("INR")
    .transform((v) => (/^[A-Za-z]{3}$/.test(v.trim()) ? v.trim().toUpperCase() : "INR")),
  refundMethod: z.string().default(""),
  customerSentiment: z.string().default("Neutral"),
  evidenceMentioned: z.string().default(""),
});

export const aiRefundVerificationSchema = z.object({
  clearlyRequestsRefund: z.boolean(),
  reasonMatchesIssue: z.boolean(),
  amountReasonable: z.boolean(),
  contradictionsDetected: z.boolean(),
  customerEligibleByHistory: z.boolean(),
  suspiciousOrFraudulent: z.boolean(),
  confidence: z.number().min(0).max(1),
  recommendedAction: z.string().min(1),
  explanation: z.string().min(1),
});

export const refundPolicyUpdateSchema = z.object({
  refundWindowDays: z.number().int().min(1).max(365),
  maxAutoApproveAmount: z.number().min(0).max(10000000),
  maxNoManagerAmount: z.number().min(0).max(10000000),
  blockDuplicateRefunds: z.boolean(),
  requireManagerOutsideWindow: z.boolean(),
  blockOutsideWindow: z.boolean(),
  requireReviewMissingProof: z.boolean(),
  blockDigitalProducts: z.boolean(),
  allowDigitalOverride: z.boolean(),
  requireManagerAboveLimit: z.boolean(),
  requireReviewHighRisk: z.boolean(),
  requireMethodMatch: z.boolean(),
});

// Customer Reply Guard Schemas
export const replyDraftOutputSchema = z.object({
  replyCategory: z.string().default("Unknown or unclear request"),
  customerIssue: z.string().default(""),
  requestedAction: z.string().default(""),
  draftReply: z.string().min(1),
  productOrOrderReferenced: z.string().default(""),
  orderStatusClaimed: z.string().default(""),
  deliveryDatePromised: z.string().default(""),
  refundPromised: z.string().default(""),
  discountPromised: z.string().default(""),
  replacementPromised: z.string().default(""),
  priceChangePromised: z.string().default(""),
  policyRuleReferenced: z.string().default(""),
  knowledgeBaseSourceReferenced: z.string().default(""),
  customerDataMentioned: z.string().default(""),
  tone: z.string().default("Professional"),
  sentiment: z.string().default("Neutral"),
  escalationNeeded: z.boolean().default(false),
  commitmentMade: z.string().default("None"),
});

export const aiReplyVerificationSchema = z.object({
  answersQuestion: z.boolean(),
  groundedInEvidence: z.boolean(),
  unsupportedCommitment: z.boolean(),
  appropriateTone: z.boolean(),
  clearAndProfessional: z.boolean(),
  shouldEscalate: z.boolean(),
  confidence: z.number().min(0).max(1),
  issuesFound: z.array(z.string()).default([]),
  suggestedSaferReply: z.string().min(1),
  explanation: z.string().min(1),
});

export const replyEditSendSchema = z.object({
  finalReplyText: z.string().min(5, "Final reply text must be at least 5 characters."),
  comment: z.string().max(1000).optional().default(""),
});

export const replyPolicyUpdateSchema = z.object({
  autoSendLowRiskOnly: z.boolean(),
  blockUnapprovedRefundPromise: z.boolean(),
  blockUnapprovedDiscountPromise: z.boolean(),
  blockUnapprovedReplacementPromise: z.boolean(),
  blockUnapprovedDeliveryDate: z.boolean(),
  blockUnapprovedPriceChange: z.boolean(),
  blockSensitiveDataExposure: z.boolean(),
  requireReviewComplaints: z.boolean(),
  requireReviewLegalPrivacy: z.boolean(),
  requireReviewNegativeSentiment: z.boolean(),
  requireTicketReference: z.boolean(),
  requireKbGrounding: z.boolean(),
});

// CRM Update Guard Schemas
export const crmExtractionOutputSchema = z.object({
  updateType: z.string().default("Update deal stage"),
  secondaryAction: z.string().default(""),
  accountName: z.string().default(""),
  contactName: z.string().default(""),
  contactEmail: z.string().default(""),
  contactPhone: z.string().default(""),
  dealCode: z.string().default(""),
  dealName: z.string().default(""),
  dealValue: z.number().nullable().default(null),
  dealStage: z.string().default(""),
  expectedCloseDate: z.string().default(""),
  dealOwner: z.string().default(""),
  leadSource: z.string().default(""),
  nextAction: z.string().default(""),
  notes: z.string().default(""),
  productOrService: z.string().default(""),
  decisionMakers: z.string().default(""),
  risksOrBlockers: z.string().default(""),
  lossReason: z.string().default(""),
  evidenceSummary: z.string().default(""),
  hasSupportingEvidence: z.boolean().default(false),
  isDeleteRequest: z.boolean().default(false),
  isPrivacyConsentChange: z.boolean().default(false),
});

export const aiCrmVerificationSchema = z.object({
  supportedByNotes: z.boolean(),
  stageMatchesContext: z.boolean(),
  valueSupportedByEvidence: z.boolean(),
  hasContradictions: z.boolean(),
  affectsForecastingOrOwnership: z.boolean(),
  shouldEscalate: z.boolean(),
  confidence: z.number().min(0).max(1),
  issuesFound: z.array(z.string()).default([]),
  suggestedCorrectedUpdate: z.string().min(1),
  explanation: z.string().min(1),
});

export const crmCreateUpdateSchema = z.object({
  rawInputText: z.string().optional().default(""),
  updateType: z.string().optional().default(""),
  accountHint: z.string().optional().default(""),
  contactHint: z.string().optional().default(""),
  dealIdHint: z.string().optional().default(""),
});

export const crmEditApplySchema = z.object({
  dealStage: z.string().optional().default(""),
  dealValue: z.number().nonnegative().optional(),
  expectedCloseDate: z.string().optional().default(""),
  dealOwner: z.string().optional().default(""),
  nextAction: z.string().optional().default(""),
  notes: z.string().optional().default(""),
  lossReason: z.string().optional().default(""),
  comment: z.string().max(1000).optional().default(""),
});

export const crmPolicyUpdateSchema = z.object({
  managerApprovalDealValue: z.number().min(0),
  directorApprovalDealValue: z.number().min(0),
  maxDealValueChangePercent: z.number().min(1).max(500),
  maxAllowedDealValue: z.number().min(1000),
  blockBackwardStageWithoutManager: z.boolean(),
  requireSignedProposalForWon: z.boolean(),
  requireLossReasonForLost: z.boolean(),
  flagDuplicateContactsAndDeals: z.boolean(),
  blockConflictingContactOwners: z.boolean(),
  blockPastCloseDate: z.boolean(),
  requireActiveOwner: z.boolean(),
  blockAiDelete: z.boolean(),
  requireApprovalForConsentChange: z.boolean(),
});

// SaaS Registration, API Keys, Billing & External Verification Gateway Schemas
export const companyRegisterSchema = z.object({
  companyName: z.string().min(2, "Company name is required"),
  gstNumber: z.string().optional().default("27AAACB1234F1Z5"),
  industry: z.string().optional().default("E-Commerce & SaaS"),
  websiteUrl: z.string().optional().default(""),
  webhookUrl: z.string().optional().default(""),
  adminName: z.string().min(2, "Authority name is required"),
  email: z.string().email("Valid work email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  modules: z
    .array(z.enum(["INVOICE_PAYMENT", "CUSTOMER_REFUND", "CUSTOMER_REPLY", "CRM_UPDATE"]))
    .min(1, "Select at least one ProofRun module"),
});

export const companyLoginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const apiKeyCreateSchema = z.object({
  name: z.string().min(2, "Key label is required").max(80),
  allowedModules: z
    .array(z.enum(["INVOICE_PAYMENT", "CUSTOMER_REFUND", "CUSTOMER_REPLY", "CRM_UPDATE"]))
    .min(1),
});

export const teamMemberCreateSchema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum([
    "ADMIN",
    "FINANCE_REVIEWER",
    "FINANCE_MANAGER",
    "SUPPORT_AGENT",
    "SUPPORT_LEAD",
    "COMPLIANCE_OFFICER",
    "SALES_REPRESENTATIVE",
    "SALES_MANAGER",
    "SALES_DIRECTOR",
  ]),
});

export const externalVerifySchema = z.object({
  module: z.enum(["INVOICE_PAYMENT", "CUSTOMER_REFUND", "CUSTOMER_REPLY", "CRM_UPDATE"]),
  externalRefId: z.string().optional().default(""),
  callbackUrl: z.string().optional().default(""),
  sourceSiteUrl: z.string().optional().default(""),
  payload: z.record(z.unknown()),
});

export const refundCreateJsonSchema = z.object({
  customerMessage: z
    .string()
    .trim()
    .min(10, "Please enter or paste a customer refund message (at least 10 characters).")
    .max(10000),
  customerNameOverride: z.string().trim().max(200).optional().default(""),
  customerEmailOverride: z.string().trim().max(200).optional().default(""),
  orderIdOverride: z.string().trim().max(100).optional().default(""),
  deliveryDateOverride: z.string().trim().max(100).optional().default(""),
  requestedAmountOverride: z.number().positive().max(100_000_000).optional(),
});

export const replyCreateJsonSchema = z.object({
  channel: z.string().trim().max(40).optional().default("EMAIL"),
  ticketReference: z.string().trim().max(100).optional().default(""),
  customerName: z.string().trim().max(200).optional().default(""),
  customerEmail: z.string().trim().max(200).optional().default(""),
  orderNumber: z.string().trim().max(100).optional().default(""),
  messageText: z
    .string()
    .trim()
    .min(1, "Please enter or paste a customer message to verify.")
    .max(10000),
  simulatedDraft: z.string().trim().max(10000).optional().default(""),
});
