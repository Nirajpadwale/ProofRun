import { Policy, PurchaseOrder, Vendor } from "@prisma/client";
import { callStructuredJsonLLM } from "@/lib/llm";
import { aiVerificationResponseSchema } from "@/lib/schemas";
import { ExtractedInvoiceData, formatINR, Severity, ValidationStatus } from "@/lib/types";

export interface ValidationDraft {
  claimKey: string;
  ruleCode: string;
  ruleName: string;
  claimName: string;
  extractedValue: string;
  status: ValidationStatus;
  severity: Severity;
  evidenceSource: string;
  explanation: string;
}

export interface EvidenceDraft {
  claimKey?: string;
  sourceType: "VENDOR_MASTER" | "PURCHASE_ORDER" | "INVOICE_HISTORY" | "POLICY" | "GST_FORMAT";
  referenceId: string;
  referenceLabel: string;
  summary: string;
  rawDataJson: string;
}

export interface AIVerificationSummary {
  descriptionMatchesPo: boolean;
  vendorMatchesMaster: boolean;
  suspiciousWordingDetected: boolean;
  internallyConsistent: boolean;
  uncertaintyFlag: boolean;
  confidence: number;
  explanation: string;
}

export interface ValidationOutput {
  results: ValidationDraft[];
  evidence: EvidenceDraft[];
  aiVerification: AIVerificationSummary;
  matchedVendor: Vendor | null;
  matchedPo: PurchaseOrder | null;
  flags: {
    missingMandatoryCount: number;
    duplicateDetected: boolean;
    changedBankAccount: boolean;
    amountMismatch: boolean;
    invalidGst: boolean;
    anyFailed: boolean;
  };
}

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const SUSPICIOUS_PHRASES = [
  "urgent wire",
  "urgent notice",
  "do not call",
  "new bank",
  "new icici",
  "new hdfc",
  "updated account",
  "remit immediately",
  "rush handling",
  "bypass",
];

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

function descriptionOverlapRatio(a: string, b: string): number {
  const wordsA = new Set(tokenize(a));
  const wordsB = new Set(tokenize(b));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let matches = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) matches++;
  }
  return matches / Math.min(wordsA.size, wordsB.size);
}

async function runSemanticVerification(
  data: ExtractedInvoiceData,
  matchedVendor: Vendor | null,
  matchedPo: PurchaseOrder | null,
  results: ValidationDraft[]
): Promise<AIVerificationSummary> {
  const failedRules = results.filter((r) => r.status === "FAILED");
  const descOverlap = matchedPo
    ? descriptionOverlapRatio(data.invoiceDescription, matchedPo.description)
    : 0;
  const suspiciousMatch = SUSPICIOUS_PHRASES.find((phrase) =>
    `${data.invoiceDescription} ${data.rawTextExcerpt ?? ""}`.toLowerCase().includes(phrase)
  );

  // Rule-based baseline (also used as fallback if AI API fails or key is missing)
  const fallbackSummary = (): AIVerificationSummary => {
    const descriptionMatchesPo = matchedPo ? descOverlap >= 0.35 : false;
    const vendorMatchesMaster = Boolean(matchedVendor);
    const suspiciousWordingDetected = Boolean(suspiciousMatch);
    const mathPassed = results.find((r) => r.ruleCode === "TOTAL_MATH")?.status === "PASSED";
    const poPassed = results.find((r) => r.ruleCode === "PO_AMOUNT")?.status === "PASSED";
    const uncertaintyFlag =
      suspiciousWordingDetected ||
      !vendorMatchesMaster ||
      (matchedPo !== null && !descriptionMatchesPo) ||
      !poPassed;

    const parts: string[] = [];
    if (failedRules.length === 0 && !suspiciousWordingDetected) {
      parts.push(
        `All 10 deterministic checks passed for ${data.invoiceNumber}. Vendor "${data.vendorName}", GSTIN ${data.vendorGstNumber}, bank account ${data.bankAccountNumber}, and amount ${formatINR(data.totalAmount, data.currency)} match ${matchedPo?.poNumber ?? "master records"} with full arithmetic consistency.`
      );
    } else {
      parts.push(
        `ProofRun flagged ${failedRules.length} failed rule check(s) on ${data.invoiceNumber}: ${failedRules
          .map((f) => `${f.ruleName} (${f.explanation})`)
          .join(" ")}`
      );
    }
    if (suspiciousWordingDetected) {
      parts.push(
        `Semantic inspection detected high-risk wording ("${suspiciousMatch}") suggestive of payment diversion or unapproved urgency.`
      );
    } else if (matchedPo && !descriptionMatchesPo) {
      parts.push(
        `Invoice description diverges slightly from PO description ("${matchedPo.description}").`
      );
    }

    return {
      descriptionMatchesPo,
      vendorMatchesMaster,
      suspiciousWordingDetected,
      internallyConsistent: mathPassed,
      uncertaintyFlag,
      confidence: failedRules.length === 0 ? 0.96 : 0.88,
      explanation: parts.join(" "),
    };
  };

  const promptPayload = JSON.stringify({
    extracted: {
      vendorName: data.vendorName,
      invoiceNumber: data.invoiceNumber,
      totalAmount: data.totalAmount,
      currency: data.currency,
      poNumber: data.poNumber,
      invoiceDescription: data.invoiceDescription,
      rawExcerpt: data.rawTextExcerpt?.slice(0, 400) ?? "",
    },
    vendorMaster: matchedVendor
      ? { name: matchedVendor.name, bankAccountNumber: matchedVendor.bankAccountNumber }
      : null,
    purchaseOrder: matchedPo
      ? {
          poNumber: matchedPo.poNumber,
          amount: matchedPo.amount,
          description: matchedPo.description,
        }
      : null,
    deterministicFailures: failedRules.map((f) => ({
      rule: f.ruleName,
      explanation: f.explanation,
      severity: f.severity,
    })),
  });

  const systemInstruction = `You are ProofRun's invoice verification analyst.
Review the extracted invoice, master evidence, and deterministic rule results.
Set uncertaintyFlag to false when deterministicFailures is empty and the invoice aligns with the PO and vendor master.
Return ONLY valid JSON with:
{
  "descriptionMatchesPo": boolean,
  "vendorMatchesMaster": boolean,
  "suspiciousWordingDetected": boolean,
  "internallyConsistent": boolean,
  "uncertaintyFlag": boolean,
  "confidence": number (0 to 1),
  "explanation": string (2-3 clear sentences in plain English for a finance reviewer)
}`;

  const llmResult = await callStructuredJsonLLM({
    systemPrompt: systemInstruction,
    userText: promptPayload,
    schema: aiVerificationResponseSchema,
    temperature: 0.1,
  });

  if (llmResult) {
    return llmResult.data;
  }

  return fallbackSummary();
}

/**
 * Runs deterministic and semantic invoice policy checks against Vendor Master,
 * Purchase Orders, GST slab math, and historical invoice duplicates.
 */
export async function validateInvoiceClaims(params: {
  currentInvoiceId: string;
  data: ExtractedInvoiceData;
  vendors: Vendor[];
  purchaseOrders: PurchaseOrder[];
  existingInvoices: Array<{
    id: string;
    invoiceNumber: string;
    uploadedAt: Date;
    totalAmount: number;
    status: string;
  }>;
  policy: Policy;
}): Promise<ValidationOutput> {
  const { currentInvoiceId, data, vendors, purchaseOrders, existingInvoices, policy } = params;

  const results: ValidationDraft[] = [];
  const evidence: EvidenceDraft[] = [];

  // Lookup trusted master records
  const matchedVendor =
    vendors.find((v) => normalizeText(v.name) === normalizeText(data.vendorName)) ?? null;

  const matchedPo =
    purchaseOrders.find((po) => normalizeText(po.poNumber) === normalizeText(data.poNumber)) ??
    null;

  const duplicateMatch = existingInvoices.find(
    (inv) =>
      inv.id !== currentInvoiceId &&
      normalizeText(inv.invoiceNumber) === normalizeText(data.invoiceNumber) &&
      data.invoiceNumber.trim().length > 0
  );

  // Record EvidenceLinks
  if (matchedVendor) {
    evidence.push({
      claimKey: "vendorName",
      sourceType: "VENDOR_MASTER",
      referenceId: matchedVendor.id,
      referenceLabel: `Vendor Master: ${matchedVendor.name}`,
      summary: `GSTIN ${matchedVendor.gstNumber} • Bank ${matchedVendor.bankAccountNumber} (${matchedVendor.bankName})`,
      rawDataJson: JSON.stringify(matchedVendor),
    });
  }

  if (matchedPo) {
    evidence.push({
      claimKey: "poNumber",
      sourceType: "PURCHASE_ORDER",
      referenceId: matchedPo.id,
      referenceLabel: matchedPo.poNumber,
      summary: `Approved amount ${formatINR(matchedPo.amount, matchedPo.currency)} • ${matchedPo.description}`,
      rawDataJson: JSON.stringify(matchedPo),
    });
  }

  if (duplicateMatch) {
    evidence.push({
      claimKey: "invoiceNumber",
      sourceType: "INVOICE_HISTORY",
      referenceId: duplicateMatch.id,
      referenceLabel: `Historical Invoice ${duplicateMatch.invoiceNumber}`,
      summary: `Previously recorded (${duplicateMatch.status}) for ${formatINR(duplicateMatch.totalAmount)}`,
      rawDataJson: JSON.stringify(duplicateMatch),
    });
  }

  evidence.push({
    claimKey: "invoiceAmount",
    sourceType: "POLICY",
    referenceId: policy.id,
    referenceLabel: "Active Approval Policy",
    summary: `Max auto-approve: ${formatINR(policy.maxAutoApprovalAmount)} • Human threshold: ${formatINR(policy.humanApprovalThreshold)}`,
    rawDataJson: JSON.stringify(policy),
  });

  // Rule 1: Duplicate invoice number detection
  const duplicateDetected = Boolean(duplicateMatch);
  results.push({
    claimKey: "invoiceNumber",
    ruleCode: "DUP_INVOICE",
    ruleName: "Duplicate invoice number detection",
    claimName: "Invoice number",
    extractedValue: data.invoiceNumber || "Missing",
    status: duplicateDetected ? "FAILED" : "PASSED",
    severity: duplicateDetected ? "CRITICAL" : "LOW",
    evidenceSource: duplicateMatch
      ? `Invoice History (${duplicateMatch.invoiceNumber})`
      : "Invoice History Ledger",
    explanation: duplicateMatch
      ? `Duplicate invoice detected: ${data.invoiceNumber} already exists in invoice history.`
      : `No duplicate record found for ${data.invoiceNumber || "invoice number"}.`,
  });

  // Rule 2: Invoice total validation (subtotal + tax == total)
  const expectedTotal = data.subtotal + data.taxAmount;
  const mathDiff = Math.abs(expectedTotal - data.totalAmount);
  const mathValid = data.totalAmount > 0 && mathDiff <= 2;
  results.push({
    claimKey: "totalAmount",
    ruleCode: "TOTAL_MATH",
    ruleName: "Invoice total validation",
    claimName: "Total amount",
    extractedValue: formatINR(data.totalAmount, data.currency),
    status: mathValid ? "PASSED" : "FAILED",
    severity: mathValid ? "LOW" : "HIGH",
    evidenceSource: "Line & Tax Arithmetic",
    explanation: mathValid
      ? `Subtotal (${formatINR(data.subtotal, data.currency)}) + tax (${formatINR(data.taxAmount, data.currency)}) equals total (${formatINR(data.totalAmount, data.currency)}).`
      : `Subtotal + tax (${formatINR(expectedTotal, data.currency)}) does not equal extracted total (${formatINR(data.totalAmount, data.currency)}).`,
  });

  // Rule 3: PO amount validation
  let poAmountValid = true;
  let poAmountExplanation = "PO matching disabled by policy.";
  let poSeverity: Severity = "LOW";
  let amountMismatch = !mathValid;

  if (policy.requirePoMatching) {
    if (!matchedPo) {
      poAmountValid = false;
      amountMismatch = true;
      poSeverity = "HIGH";
      poAmountExplanation = `Purchase order ${data.poNumber || "(missing)"} was not found in approved PO records.`;
    } else if (data.totalAmount > matchedPo.amount) {
      poAmountValid = false;
      amountMismatch = true;
      poSeverity = "HIGH";
      const diff = data.totalAmount - matchedPo.amount;
      poAmountExplanation = `Invoice amount exceeds approved purchase-order amount by ${formatINR(diff, data.currency)}.`;
    } else {
      poAmountValid = true;
      poSeverity = "LOW";
      poAmountExplanation = `Invoice amount (${formatINR(data.totalAmount, data.currency)}) is within approved ${matchedPo.poNumber} limit (${formatINR(matchedPo.amount, matchedPo.currency)}).`;
    }
  } else if (matchedPo && data.totalAmount > matchedPo.amount) {
    poAmountValid = false;
    amountMismatch = true;
    poSeverity = "MEDIUM";
    const diff = data.totalAmount - matchedPo.amount;
    poAmountExplanation = `Invoice amount exceeds ${matchedPo.poNumber} by ${formatINR(diff, data.currency)}.`;
  }

  results.push({
    claimKey: "invoiceAmount",
    ruleCode: "PO_AMOUNT",
    ruleName: "PO amount validation",
    claimName: "Invoice amount",
    extractedValue: formatINR(data.invoiceAmount, data.currency),
    status: poAmountValid ? "PASSED" : "FAILED",
    severity: poSeverity,
    evidenceSource: matchedPo ? matchedPo.poNumber : "Purchase Order Registry",
    explanation: poAmountExplanation,
  });

  // Rule 4: Vendor validation
  const vendorValid = Boolean(matchedVendor);
  results.push({
    claimKey: "vendorName",
    ruleCode: "VENDOR_MATCH",
    ruleName: "Vendor validation",
    claimName: "Vendor name",
    extractedValue: data.vendorName || "Missing",
    status: vendorValid ? "PASSED" : "FAILED",
    severity: vendorValid ? "LOW" : "HIGH",
    evidenceSource: matchedVendor
      ? `Vendor Master (${matchedVendor.name})`
      : "Vendor Master Registry",
    explanation: matchedVendor
      ? `Vendor "${data.vendorName}" matched verified supplier ${matchedVendor.name}.`
      : `Vendor "${data.vendorName || "Unknown"}" is not registered in the approved vendor master.`,
  });

  // Rule 5: GST format & vendor GST validation
  let gstFormatValid = true;
  let gstExplanation = "GST validation disabled by policy.";
  const gstUpper = data.vendorGstNumber.trim().toUpperCase();
  if (policy.requireGstValidation) {
    if (!gstUpper || !GSTIN_REGEX.test(gstUpper)) {
      gstFormatValid = false;
      gstExplanation = `GST number "${data.vendorGstNumber || "Missing"}" is missing or invalid Indian GSTIN format.`;
    } else if (matchedVendor && matchedVendor.gstNumber.toUpperCase() !== gstUpper) {
      gstFormatValid = false;
      gstExplanation = `Extracted GSTIN ${gstUpper} does not match vendor master GSTIN ${matchedVendor.gstNumber}.`;
    } else {
      gstFormatValid = true;
      gstExplanation = `GSTIN ${gstUpper} matches valid Indian 15-character GSTIN format${matchedVendor ? " and vendor master" : ""}.`;
    }
  }
  results.push({
    claimKey: "vendorGstNumber",
    ruleCode: "GST_FORMAT",
    ruleName: "GST validation",
    claimName: "Vendor GST number",
    extractedValue: data.vendorGstNumber || "Missing",
    status: gstFormatValid ? "PASSED" : "FAILED",
    severity: gstFormatValid ? "LOW" : "MEDIUM",
    evidenceSource: matchedVendor
      ? `GSTIN Format & ${matchedVendor.name}`
      : "GSTIN Regex Validator",
    explanation: gstExplanation,
  });

  // Rule 6: GST calculation validation
  const taxRate = data.subtotal > 0 ? (data.taxAmount / data.subtotal) * 100 : 0;
  const standardSlabs = [0, 5, 12, 18, 28];
  const closestSlab = standardSlabs.reduce((prev, curr) =>
    Math.abs(curr - taxRate) < Math.abs(prev - taxRate) ? curr : prev
  );
  const expectedTax = (data.subtotal * closestSlab) / 100;
  const gstCalcValid =
    !policy.requireGstValidation ||
    (data.subtotal > 0 &&
      Math.abs(expectedTax - data.taxAmount) <= Math.max(15, data.subtotal * 0.005));

  results.push({
    claimKey: "taxAmount",
    ruleCode: "GST_CALC",
    ruleName: "GST calculation validation",
    claimName: "Tax amount",
    extractedValue: formatINR(data.taxAmount, data.currency),
    status: gstCalcValid ? "PASSED" : "FAILED",
    severity: gstCalcValid ? "LOW" : "MEDIUM",
    evidenceSource: `Indian GST Slab (${closestSlab}%)`,
    explanation: gstCalcValid
      ? `Tax amount (${formatINR(data.taxAmount, data.currency)}) aligns with the ${closestSlab}% GST slab on subtotal ${formatINR(data.subtotal, data.currency)}.`
      : `Tax amount (${formatINR(data.taxAmount, data.currency)}) deviates from standard Indian GST slabs for subtotal ${formatINR(data.subtotal, data.currency)}.`,
  });

  // Rule 7: Due-date validation
  const todayStr = new Date().toISOString().slice(0, 10);
  const parsedDue = Date.parse(data.dueDate);
  const dueDateValid =
    Boolean(data.dueDate) && !Number.isNaN(parsedDue) && data.dueDate >= todayStr;
  results.push({
    claimKey: "dueDate",
    ruleCode: "DUE_DATE",
    ruleName: "Due-date validation",
    claimName: "Due date",
    extractedValue: data.dueDate || "Missing",
    status: dueDateValid ? "PASSED" : "FAILED",
    severity: dueDateValid ? "LOW" : "MEDIUM",
    evidenceSource: `System Clock (${todayStr})`,
    explanation: dueDateValid
      ? `Due date ${data.dueDate} is a valid present or future settlement date.`
      : `Due date "${data.dueDate || "Missing"}" is invalid or already past due.`,
  });

  // Rule 8: Bank-account validation
  const bankMatches =
    Boolean(matchedVendor) &&
    normalizeText(data.bankAccountNumber) === normalizeText(matchedVendor!.bankAccountNumber);
  const changedBankAccount =
    Boolean(matchedVendor) &&
    (!data.bankAccountNumber ||
      normalizeText(data.bankAccountNumber) !==
        normalizeText(matchedVendor!.bankAccountNumber));

  results.push({
    claimKey: "bankAccountNumber",
    ruleCode: "BANK_ACCOUNT",
    ruleName: "Bank-account validation",
    claimName: "Bank account number",
    extractedValue: data.bankAccountNumber || "Missing",
    status: bankMatches ? "PASSED" : "FAILED",
    severity: changedBankAccount ? "CRITICAL" : bankMatches ? "LOW" : "HIGH",
    evidenceSource: matchedVendor
      ? `Vendor Master (${matchedVendor.bankAccountNumber})`
      : "Vendor Bank Registry",
    explanation: bankMatches
      ? `Bank account ${data.bankAccountNumber} matches verified vendor master account.`
      : matchedVendor
        ? `Vendor bank account changed since last payment: invoice specifies ${data.bankAccountNumber || "Missing"}, expected ${matchedVendor.bankAccountNumber}.`
        : `Cannot verify bank account ${data.bankAccountNumber || "Missing"} without matched vendor record.`,
  });

  // Rule 9: Mandatory-field validation
  const mandatoryChecks = [
    { label: "Vendor name", ok: Boolean(data.vendorName.trim()) },
    { label: "Invoice number", ok: Boolean(data.invoiceNumber.trim()) },
    { label: "Invoice amount", ok: data.invoiceAmount > 0 },
    { label: "Invoice date", ok: Boolean(data.invoiceDate.trim()) },
    { label: "PO number", ok: Boolean(data.poNumber.trim()) },
  ];
  const missingMandatory = mandatoryChecks.filter((c) => !c.ok).map((c) => c.label);
  const mandatoryValid = missingMandatory.length === 0;
  results.push({
    claimKey: "poNumber",
    ruleCode: "MANDATORY_FIELDS",
    ruleName: "Mandatory-field validation",
    claimName: "Mandatory fields",
    extractedValue: mandatoryValid
      ? "All 5 fields present"
      : `Missing: ${missingMandatory.join(", ")}`,
    status: mandatoryValid ? "PASSED" : "FAILED",
    severity: mandatoryValid ? "LOW" : "HIGH",
    evidenceSource: "ProofRun Required Schema",
    explanation: mandatoryValid
      ? "Vendor name, invoice number, invoice amount, invoice date, and PO number are all present."
      : `Missing mandatory field(s): ${missingMandatory.join(", ")}.`,
  });

  // Rule 10: Currency validation
  const currencyValid = matchedPo
    ? data.currency.toUpperCase() === matchedPo.currency.toUpperCase()
    : data.currency.toUpperCase() === "INR";
  results.push({
    claimKey: "currency",
    ruleCode: "CURRENCY_MATCH",
    ruleName: "Currency validation",
    claimName: "Currency",
    extractedValue: data.currency || "Missing",
    status: currencyValid ? "PASSED" : "FAILED",
    severity: currencyValid ? "LOW" : "MEDIUM",
    evidenceSource: matchedPo
      ? `${matchedPo.poNumber} (${matchedPo.currency})`
      : "Organization Currency (INR)",
    explanation: currencyValid
      ? `Invoice currency (${data.currency}) matches ${matchedPo ? matchedPo.poNumber : "organization"} currency.`
      : `Invoice currency (${data.currency}) does not match expected currency (${matchedPo?.currency ?? "INR"}).`,
  });

  const aiVerification = await runSemanticVerification(
    data,
    matchedVendor,
    matchedPo,
    results
  );

  return {
    results,
    evidence,
    aiVerification,
    matchedVendor,
    matchedPo,
    flags: {
      missingMandatoryCount: missingMandatory.length,
      duplicateDetected,
      changedBankAccount,
      amountMismatch,
      invalidGst: !gstFormatValid || !gstCalcValid,
      anyFailed: results.some((r) => r.status === "FAILED"),
    },
  };
}
