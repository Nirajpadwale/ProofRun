import fs from "fs";
import path from "path";
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { buildSimplePdfBuffer, writeDemoPdfsToPublic } from "../src/lib/demo-pdf-generator";
import { writeDemoRefundProofsToPublic } from "../src/lib/demo-refunds";

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function hashSeedApiKey(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding ProofRun MongoDB database...");

  // Clean existing records in dependency order so seed is idempotent
  await Promise.all([
    prisma.webhookDelivery.deleteMany(),
    prisma.externalVerificationRequest.deleteMany(),
    prisma.usageChargeLog.deleteMany(),
    prisma.apiKey.deleteMany(),
    prisma.organizationModule.deleteMany(),
    prisma.crmUpdateAuditEvent.deleteMany(),
    prisma.crmUpdateApproval.deleteMany(),
    prisma.crmUpdateRiskAssessment.deleteMany(),
    prisma.crmUpdateValidationResult.deleteMany(),
    prisma.crmUpdateEvidence.deleteMany(),
    prisma.crmUpdateClaim.deleteMany(),
    prisma.replyAuditEvent.deleteMany(),
    prisma.replyApproval.deleteMany(),
    prisma.replyRiskAssessment.deleteMany(),
    prisma.replyValidationResult.deleteMany(),
    prisma.replyEvidence.deleteMany(),
    prisma.replyClaim.deleteMany(),
    prisma.refundAuditEvent.deleteMany(),
    prisma.refundApproval.deleteMany(),
    prisma.refundRiskAssessment.deleteMany(),
    prisma.refundValidationResult.deleteMany(),
    prisma.refundEvidence.deleteMany(),
    prisma.refundClaim.deleteMany(),
    prisma.auditEvent.deleteMany(),
    prisma.approval.deleteMany(),
    prisma.approvalRequest.deleteMany(),
    prisma.riskAssessment.deleteMany(),
    prisma.validationResult.deleteMany(),
    prisma.evidenceLink.deleteMany(),
    prisma.extractedClaim.deleteMany(),
    prisma.workflowRun.deleteMany(),
    prisma.invoiceLineItem.deleteMany(),
  ]);
  await Promise.all([
    prisma.crmUpdateRequest.deleteMany(),
    prisma.customerReply.deleteMany(),
    prisma.refundRequest.deleteMany(),
    prisma.invoice.deleteMany(),
  ]);
  await Promise.all([
    prisma.crmDeal.deleteMany(),
    prisma.customerMessage.deleteMany(),
    prisma.order.deleteMany(),
    prisma.purchaseOrder.deleteMany(),
  ]);
  await Promise.all([
    prisma.crmContact.deleteMany(),
    prisma.knowledgeBaseArticle.deleteMany(),
    prisma.productCatalogItem.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.vendor.deleteMany(),
  ]);
  await Promise.all([
    prisma.crmAccount.deleteMany(),
    prisma.crmEmployee.deleteMany(),
    prisma.crmPolicy.deleteMany(),
    prisma.replyPolicy.deleteMany(),
    prisma.refundPolicy.deleteMany(),
    prisma.policy.deleteMany(),
    prisma.user.deleteMany(),
  ]);
  await prisma.organization.deleteMany();

  // 1. Organization (Acme Demo Tenant)
  const demoPwdHash = hashSeedPassword("proofrun123");
  const org = await prisma.organization.create({
    data: {
      id: "org-acme",
      name: "Acme Manufacturing Pvt. Ltd.",
      gstNumber: "27AAACA8890C1Z2",
      currency: "INR",
      industry: "Enterprise Manufacturing",
      websiteUrl: "https://acmecorp.example",
      webhookUrl: "/api/v1/simulator/callback",
      webhookSecret: "whsec_acme_demo_2026",
      walletBalance: 5000,
      monthlySpend: 0,
      isDemo: true,
    },
  });

  // Enable all 4 modules + demo API key for Acme Demo
  await prisma.organizationModule.createMany({
    data: [
      { organizationId: org.id, moduleKey: "INVOICE_PAYMENT", enabled: true, pricePerCallInr: 5 },
      { organizationId: org.id, moduleKey: "CUSTOMER_REFUND", enabled: true, pricePerCallInr: 4 },
      { organizationId: org.id, moduleKey: "CUSTOMER_REPLY", enabled: true, pricePerCallInr: 2 },
      { organizationId: org.id, moduleKey: "CRM_UPDATE", enabled: true, pricePerCallInr: 4 },
    ],
  });

  await prisma.apiKey.create({
    data: {
      organizationId: org.id,
      name: "Acme Demo Production Key",
      keyPrefix: "pr_live_demo_",
      keyHash: hashSeedApiKey("pr_live_demo_proofrun_acme_2026"),
      allowedModulesJson: JSON.stringify([
        "INVOICE_PAYMENT",
        "CUSTOMER_REFUND",
        "CUSTOMER_REPLY",
        "CRM_UPDATE",
      ]),
      status: "ACTIVE",
    },
  });

  // 2. Users (Invoice + Refund + Reply + CRM roles)
  const reviewer = await prisma.user.create({
    data: {
      id: "user-reviewer-1",
      organizationId: org.id,
      name: "Aarav Mehta",
      email: "aarav.mehta@proofrun.demo",
      passwordHash: demoPwdHash,
      role: "FINANCE_REVIEWER",
      isDemoUser: true,
    },
  });

  await prisma.user.createMany({
    data: [
      {
        id: "user-support-agent-1",
        organizationId: org.id,
        name: "Neha Kapoor",
        email: "neha.kapoor@proofrun.demo",
        passwordHash: demoPwdHash,
        role: "SUPPORT_AGENT",
        isDemoUser: true,
      },
      {
        id: "user-support-lead-1",
        organizationId: org.id,
        name: "Vikram Rao",
        email: "vikram.rao@proofrun.demo",
        passwordHash: demoPwdHash,
        role: "SUPPORT_LEAD",
        isDemoUser: true,
      },
      {
        id: "user-finance-manager-1",
        organizationId: org.id,
        name: "Rohan Deshmukh",
        email: "rohan.deshmukh@proofrun.demo",
        passwordHash: demoPwdHash,
        role: "FINANCE_MANAGER",
        isDemoUser: true,
      },
      {
        id: "user-compliance-1",
        organizationId: org.id,
        name: "Meera Iyer",
        email: "meera.iyer@proofrun.demo",
        passwordHash: demoPwdHash,
        role: "COMPLIANCE_OFFICER",
        isDemoUser: true,
      },
      {
        id: "user-sales-rep-1",
        organizationId: org.id,
        name: "Karan Verma",
        email: "karan.verma@proofrun.demo",
        passwordHash: demoPwdHash,
        role: "SALES_REPRESENTATIVE",
        isDemoUser: true,
      },
      {
        id: "user-sales-mgr-1",
        organizationId: org.id,
        name: "Siddharth Menon",
        email: "siddharth.menon@proofrun.demo",
        passwordHash: demoPwdHash,
        role: "SALES_MANAGER",
        isDemoUser: true,
      },
      {
        id: "user-sales-dir-1",
        organizationId: org.id,
        name: "Ananya Deshmukh",
        email: "ananya.deshmukh@proofrun.demo",
        passwordHash: demoPwdHash,
        role: "SALES_DIRECTOR",
        isDemoUser: true,
      },
      {
        id: "user-admin-1",
        organizationId: org.id,
        name: "Priya Nair",
        email: "priya.nair@proofrun.demo",
        passwordHash: demoPwdHash,
        role: "ADMIN",
        isDemoUser: true,
      },
    ],
  });

  // 3. Default Invoice & Refund Policies
  await prisma.policy.create({
    data: {
      organizationId: org.id,
      maxAutoApprovalAmount: 50000,
      humanApprovalThreshold: 50000,
      blockDuplicateInvoices: true,
      blockChangedBankAccounts: true,
      requirePoMatching: true,
      requireGstValidation: true,
      approvalRolesJson: JSON.stringify(["FINANCE_REVIEWER", "ADMIN"]),
    },
  });

  await prisma.refundPolicy.create({
    data: {
      organizationId: org.id,
      refundWindowDays: 30,
      maxAutoApproveAmount: 1000,
      maxNoManagerAmount: 5000,
      blockDuplicateRefunds: true,
      requireManagerOutsideWindow: true,
      blockOutsideWindow: false,
      requireReviewMissingProof: true,
      blockDigitalProducts: true,
      allowDigitalOverride: false,
      requireManagerAboveLimit: true,
      requireReviewHighRisk: true,
      requireMethodMatch: true,
    },
  });

  await prisma.replyPolicy.create({
    data: {
      organizationId: org.id,
      autoSendLowRiskOnly: true,
      blockUnapprovedRefundPromise: true,
      blockUnapprovedDiscountPromise: true,
      blockUnapprovedReplacementPromise: true,
      blockUnapprovedDeliveryDate: true,
      blockUnapprovedPriceChange: true,
      blockSensitiveDataExposure: true,
      requireReviewComplaints: true,
      requireReviewLegalPrivacy: true,
      requireReviewNegativeSentiment: true,
      requireTicketReference: true,
      requireKbGrounding: true,
    },
  });

  await prisma.crmPolicy.create({
    data: {
      organizationId: org.id,
      managerApprovalDealValue: 500000,
      directorApprovalDealValue: 1000000,
      maxDealValueChangePercent: 20,
      maxAllowedDealValue: 50000000,
      blockBackwardStageWithoutManager: true,
      requireSignedProposalForWon: true,
      requireLossReasonForLost: true,
      flagDuplicateContactsAndDeals: true,
      blockConflictingContactOwners: true,
      blockPastCloseDate: true,
      requireActiveOwner: true,
      blockAiDelete: true,
      requireApprovalForConsentChange: true,
    },
  });

  // 4. 8 Vendors
  const vendorsData = [
    {
      id: "vendor-sharma",
      name: "Sharma Enterprises",
      gstNumber: "27AABCS1429B1Z5",
      bankAccountNumber: "HDFC-9920184412",
      bankName: "HDFC Bank",
      ifscCode: "HDFC0001245",
      email: "billing@sharmaenterprises.in",
    },
    {
      id: "vendor-apex",
      name: "Apex Logistics Pvt Ltd",
      gstNumber: "29AABCA4521K1Z8",
      bankAccountNumber: "ICICI-4410293847",
      bankName: "ICICI Bank",
      ifscCode: "ICIC0000412",
      email: "ar@apexlogistics.in",
    },
    {
      id: "vendor-kaveri",
      name: "Kaveri Industrial Supplies",
      gstNumber: "33AABCK7812M1Z1",
      bankAccountNumber: "SBI-3009182736",
      bankName: "State Bank of India",
      ifscCode: "SBIN0001920",
      email: "finance@kaverisupplies.in",
    },
    {
      id: "vendor-nirman",
      name: "Nirman Tech Solutions",
      gstNumber: "07AABCN6610R1Z9",
      bankAccountNumber: "AXIS-9180200311",
      bankName: "Axis Bank",
      ifscCode: "UTIB0000319",
      email: "accounts@nirmantech.in",
    },
    {
      id: "vendor-vardhman",
      name: "Vardhman Packaging Co",
      gstNumber: "24AABCV3309D1Z4",
      bankAccountNumber: "KOTAK-8812039401",
      bankName: "Kotak Mahindra Bank",
      ifscCode: "KKBK0000621",
      email: "invoices@vardhmanpack.in",
    },
    {
      id: "vendor-zenith",
      name: "Zenith Cloud Services",
      gstNumber: "29AABCZ9011P1Z3",
      bankAccountNumber: "HDFC-5501928374",
      bankName: "HDFC Bank",
      ifscCode: "HDFC0000811",
      email: "billing@zenithcloud.io",
    },
    {
      id: "vendor-bharat",
      name: "Bharat Precision Tools",
      gstNumber: "27AABCB2214H1Z6",
      bankAccountNumber: "ICICI-6619201182",
      bankName: "ICICI Bank",
      ifscCode: "ICIC0001105",
      email: "sales@bharatprecision.in",
    },
    {
      id: "vendor-surya",
      name: "Surya Office Systems",
      gstNumber: "09AABCS5120F1Z7",
      bankAccountNumber: "YESB-0019283746",
      bankName: "Yes Bank",
      ifscCode: "YESB0000142",
      email: "billing@suryaoffice.in",
    },
  ];

  const vendors: Record<string, (typeof vendorsData)[number]> = {};
  await prisma.vendor.createMany({
    data: vendorsData.map((v) => ({
      ...v,
      organizationId: org.id,
      status: "ACTIVE",
    })),
  });
  for (const v of vendorsData) {
    vendors[v.id] = v;
  }

  // 5. 10 Purchase Orders
  const posData = [
    {
      id: "po-8891",
      poNumber: "PO-8891",
      vendorId: "vendor-sharma",
      amount: 43300,
      description: "Industrial CNC fasteners and precision bearings batch #42",
    },
    {
      id: "po-8892",
      poNumber: "PO-8892",
      vendorId: "vendor-sharma",
      amount: 28500,
      description: "Hydraulic seal kit and spindle bushings",
    },
    {
      id: "po-8893",
      poNumber: "PO-8893",
      vendorId: "vendor-apex",
      amount: 19200,
      description: "Interstate freight haulage Pune to Bengaluru",
    },
    {
      id: "po-8894",
      poNumber: "PO-8894",
      vendorId: "vendor-kaveri",
      amount: 34800,
      description: "Coolant filtration cartridges (24 units)",
    },
    {
      id: "po-8895",
      poNumber: "PO-8895",
      vendorId: "vendor-nirman",
      amount: 64000,
      description: "ERP telemetry gateway annual license",
    },
    {
      id: "po-8896",
      poNumber: "PO-8896",
      vendorId: "vendor-vardhman",
      amount: 21500,
      description: "Corrugated export cartons 5-ply (500 pcs)",
    },
    {
      id: "po-8897",
      poNumber: "PO-8897",
      vendorId: "vendor-zenith",
      amount: 42000,
      description: "Managed backup storage Q4 subscription",
    },
    {
      id: "po-8898",
      poNumber: "PO-8898",
      vendorId: "vendor-bharat",
      amount: 56400,
      description: "Carbide end-mill tooling assortment",
    },
    {
      id: "po-8899",
      poNumber: "PO-8899",
      vendorId: "vendor-surya",
      amount: 16500,
      description: "Ergonomic workstation chairs (5 units)",
    },
    {
      id: "po-8900",
      poNumber: "PO-8900",
      vendorId: "vendor-apex",
      amount: 31000,
      description: "Cold-chain pallet express transit",
    },
  ];

  await prisma.purchaseOrder.createMany({
    data: posData.map((po) => ({
      id: po.id,
      organizationId: org.id,
      vendorId: po.vendorId,
      poNumber: po.poNumber,
      amount: po.amount,
      currency: "INR",
      description: po.description,
      status: "APPROVED",
    })),
  });

  // Ensure uploads directory exists for seeded historical invoice previews
  const uploadsDir = path.join(process.cwd(), "uploads");
  fs.mkdirSync(uploadsDir, { recursive: true });

  // 6. 12 Historical Invoices (including INV-2041 so Demo Invoice 3 detects duplicate!)
  const historicalSpecs = [
    {
      invoiceNumber: "INV-2031",
      vendorId: "vendor-apex",
      poId: "po-8893",
      poNumber: "PO-8893",
      totalAmount: 19200,
      status: "AUTO_APPROVED",
      riskScore: 4,
      riskLevel: "LOW",
      daysAgo: 28,
      description: "Interstate freight haulage Pune to Bengaluru",
    },
    {
      invoiceNumber: "INV-2032",
      vendorId: "vendor-kaveri",
      poId: "po-8894",
      poNumber: "PO-8894",
      totalAmount: 34800,
      status: "AUTO_APPROVED",
      riskScore: 6,
      riskLevel: "LOW",
      daysAgo: 25,
      description: "Coolant filtration cartridges (24 units)",
    },
    {
      invoiceNumber: "INV-2033",
      vendorId: "vendor-vardhman",
      poId: "po-8896",
      poNumber: "PO-8896",
      totalAmount: 21500,
      status: "AUTO_APPROVED",
      riskScore: 2,
      riskLevel: "LOW",
      daysAgo: 22,
      description: "Corrugated export cartons 5-ply (500 pcs)",
    },
    {
      invoiceNumber: "INV-2034",
      vendorId: "vendor-zenith",
      poId: "po-8897",
      poNumber: "PO-8897",
      totalAmount: 42000,
      status: "AUTO_APPROVED",
      riskScore: 8,
      riskLevel: "LOW",
      daysAgo: 20,
      description: "Managed backup storage Q4 subscription",
    },
    {
      invoiceNumber: "INV-2035",
      vendorId: "vendor-nirman",
      poId: "po-8895",
      poNumber: "PO-8895",
      totalAmount: 64000,
      status: "APPROVED",
      riskScore: 18,
      riskLevel: "LOW",
      daysAgo: 18,
      description: "ERP telemetry gateway annual license",
    },
    {
      invoiceNumber: "INV-2036",
      vendorId: "vendor-surya",
      poId: "po-8899",
      poNumber: "PO-8899",
      totalAmount: 16500,
      status: "AUTO_APPROVED",
      riskScore: 5,
      riskLevel: "LOW",
      daysAgo: 15,
      description: "Ergonomic workstation chairs (5 units)",
    },
    {
      invoiceNumber: "INV-2037",
      vendorId: "vendor-bharat",
      poId: "po-8898",
      poNumber: "PO-8898",
      totalAmount: 59800,
      status: "NEEDS_REVIEW",
      riskScore: 45,
      riskLevel: "MEDIUM",
      daysAgo: 12,
      description: "Carbide end-mill tooling assortment (variance on freight)",
    },
    {
      invoiceNumber: "INV-2038",
      vendorId: "vendor-apex",
      poId: "po-8900",
      poNumber: "PO-8900",
      totalAmount: 31000,
      status: "AUTO_APPROVED",
      riskScore: 3,
      riskLevel: "LOW",
      daysAgo: 10,
      description: "Cold-chain pallet express transit",
    },
    {
      invoiceNumber: "INV-2039",
      vendorId: "vendor-sharma",
      poId: "po-8892",
      poNumber: "PO-8892",
      totalAmount: 28500,
      status: "AUTO_APPROVED",
      riskScore: 5,
      riskLevel: "LOW",
      daysAgo: 8,
      description: "Hydraulic seal kit and spindle bushings",
    },
    {
      invoiceNumber: "INV-2040",
      vendorId: "vendor-kaveri",
      poId: "po-8894",
      poNumber: "PO-8894",
      totalAmount: 38900,
      status: "REJECTED",
      riskScore: 72,
      riskLevel: "HIGH",
      daysAgo: 6,
      description: "Coolant filtration cartridges duplicate billing variance",
    },
    {
      invoiceNumber: "INV-2041",
      vendorId: "vendor-sharma",
      poId: "po-8891",
      poNumber: "PO-8891",
      totalAmount: 43300,
      status: "APPROVED",
      riskScore: 0,
      riskLevel: "LOW",
      daysAgo: 5,
      description: "Industrial CNC fasteners and precision bearings batch #42",
    },
    {
      invoiceNumber: "INV-2042",
      vendorId: "vendor-nirman",
      poId: "po-8895",
      poNumber: "PO-8895",
      totalAmount: 68500,
      status: "BLOCKED",
      riskScore: 90,
      riskLevel: "CRITICAL",
      daysAgo: 2,
      description: "ERP telemetry gateway annual license - unverified bank override",
    },
  ];

  for (const item of historicalSpecs) {
    const vendor = vendors[item.vendorId];
    const subtotal = Math.round(item.totalAmount / 1.18);
    const taxAmount = item.totalAmount - subtotal;
    const uploadedAt = new Date(Date.now() - item.daysAgo * 24 * 60 * 60 * 1000);
    const processedAt = new Date(uploadedAt.getTime() + 4500);
    const reviewedAt =
      item.status === "APPROVED" || item.status === "REJECTED"
        ? new Date(uploadedAt.getTime() + 18 * 60 * 1000)
        : null;

    const fileName = `${item.invoiceNumber}-historical.pdf`;
    const filePath = `uploads/${fileName}`;
    fs.writeFileSync(
      path.join(process.cwd(), filePath),
      buildSimplePdfBuffer([
        `HISTORICAL INVOICE - ${vendor.name.toUpperCase()}`,
        `Invoice Number: ${item.invoiceNumber}`,
        `Vendor GSTIN: ${vendor.gstNumber}`,
        `Purchase Order: ${item.poNumber}`,
        `Bank Account: ${vendor.bankAccountNumber}`,
        `Description: ${item.description}`,
        `Subtotal: Rs. ${subtotal}`,
        `GST (18%): Rs. ${taxAmount}`,
        `Total Amount: Rs. ${item.totalAmount}`,
      ])
    );

    const invoice = await prisma.invoice.create({
      data: {
        organizationId: org.id,
        vendorId: vendor.id,
        purchaseOrderId: item.poId,
        invoiceNumber: item.invoiceNumber,
        invoiceDate: uploadedAt.toISOString().slice(0, 10),
        dueDate: new Date(uploadedAt.getTime() + 30 * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10),
        subtotal,
        taxAmount,
        totalAmount: item.totalAmount,
        currency: "INR",
        description: item.description,
        bankAccountNumber: vendor.bankAccountNumber,
        vendorGstNumber: vendor.gstNumber,
        vendorNameRaw: vendor.name,
        poNumberRaw: item.poNumber,
        fileName,
        filePath,
        fileMimeType: "application/pdf",
        status: item.status,
        riskScore: item.riskScore,
        riskLevel: item.riskLevel,
        aiExplanation:
          item.status === "BLOCKED"
            ? "Blocked automatically due to unverified bank account deviation against vendor master."
            : item.status === "NEEDS_REVIEW"
            ? "Invoice amount exceeds approved purchase order limit and requires finance reviewer sign-off."
            : "All claims matched vendor master, purchase order amount, GST format, and invoice history.",
        isHistorical: true,
        uploadedAt,
        processedAt,
        reviewedAt,
      },
    });

    await prisma.invoiceLineItem.create({
      data: {
        invoiceId: invoice.id,
        description: item.description,
        quantity: 1,
        unitPrice: subtotal,
        amount: subtotal,
      },
    });

    const wf = await prisma.workflowRun.create({
      data: {
        invoiceId: invoice.id,
        status: "COMPLETED",
        currentStep: "COMPLETED",
        extractorMode: "MOCK",
        startedAt: uploadedAt,
        completedAt: processedAt,
      },
    });

    const claimPairs: Array<[string, string, string]> = [
      ["vendorName", "Vendor name", vendor.name],
      ["vendorGstNumber", "Vendor GST number", vendor.gstNumber],
      ["invoiceNumber", "Invoice number", item.invoiceNumber],
      ["invoiceDate", "Invoice date", uploadedAt.toISOString().slice(0, 10)],
      ["dueDate", "Due date", new Date(uploadedAt.getTime() + 30 * 86400000).toISOString().slice(0, 10)],
      ["invoiceAmount", "Invoice amount", `Rs. ${item.totalAmount.toLocaleString("en-IN")}`],
      ["currency", "Currency", "INR"],
      ["lineItems", "Line items", `1 line item (${item.description})`],
      ["subtotal", "Subtotal", `Rs. ${subtotal.toLocaleString("en-IN")}`],
      ["taxAmount", "Tax amount", `Rs. ${taxAmount.toLocaleString("en-IN")}`],
      ["totalAmount", "Total amount", `Rs. ${item.totalAmount.toLocaleString("en-IN")}`],
      ["poNumber", "PO number", item.poNumber],
      ["bankAccountNumber", "Bank account number", vendor.bankAccountNumber],
      ["invoiceDescription", "Invoice description", item.description],
    ];

    await prisma.extractedClaim.createMany({
      data: claimPairs.map(([claimKey, claimName, extractedValue]) => ({
        invoiceId: invoice.id,
        workflowRunId: wf.id,
        claimKey,
        claimName,
        extractedValue,
        confidence: 0.98,
      })),
    });

    const isProblem = item.status === "NEEDS_REVIEW" || item.status === "BLOCKED" || item.status === "REJECTED";
    await prisma.validationResult.createMany({
      data: [
        {
          invoiceId: invoice.id,
          ruleCode: "VENDOR_MATCH",
          ruleName: "Vendor validation",
          claimName: "Vendor name",
          extractedValue: vendor.name,
          status: "PASSED",
          severity: "LOW",
          evidenceSource: `Vendor Master (${vendor.name})`,
          explanation: "Vendor matches verified supplier master record.",
        },
        {
          invoiceId: invoice.id,
          ruleCode: "PO_AMOUNT",
          ruleName: "PO amount validation",
          claimName: "Invoice amount",
          extractedValue: `Rs. ${item.totalAmount.toLocaleString("en-IN")}`,
          status: item.status === "NEEDS_REVIEW" || item.status === "REJECTED" ? "FAILED" : "PASSED",
          severity: item.status === "NEEDS_REVIEW" || item.status === "REJECTED" ? "HIGH" : "LOW",
          evidenceSource: item.poNumber,
          explanation:
            item.status === "NEEDS_REVIEW" || item.status === "REJECTED"
              ? `Invoice amount exceeds approved purchase order ${item.poNumber}.`
              : `Invoice amount matches ${item.poNumber}.`,
        },
        {
          invoiceId: invoice.id,
          ruleCode: "BANK_ACCOUNT",
          ruleName: "Bank-account validation",
          claimName: "Bank account number",
          extractedValue: vendor.bankAccountNumber,
          status: item.status === "BLOCKED" ? "FAILED" : "PASSED",
          severity: item.status === "BLOCKED" ? "CRITICAL" : "LOW",
          evidenceSource: `Vendor Master (${vendor.name})`,
          explanation:
            item.status === "BLOCKED"
              ? "Bank account differed from vendor master record."
              : "Bank account matches vendor master.",
        },
      ],
    });

    await prisma.riskAssessment.create({
      data: {
        invoiceId: invoice.id,
        score: item.riskScore,
        level: item.riskLevel,
        breakdownJson: JSON.stringify(
          isProblem
            ? [{ factor: "Rule Variance", points: item.riskScore, reason: "Policy check flagged variance." }]
            : []
        ),
        routingDecision:
          item.status === "BLOCKED"
            ? "BLOCKED"
            : item.status === "NEEDS_REVIEW"
            ? "NEEDS_REVIEW"
            : "AUTO_APPROVED",
        aiConfidence: 0.95,
        aiSummary: "Historical verification record.",
      },
    });

    const reqRecord = await prisma.approvalRequest.create({
      data: {
        invoiceId: invoice.id,
        requestedRole: "FINANCE_REVIEWER",
        status:
          item.status === "NEEDS_REVIEW"
            ? "PENDING"
            : item.status === "BLOCKED"
            ? "BLOCKED"
            : item.status === "REJECTED"
            ? "REJECTED"
            : "APPROVED",
        reason: item.description,
      },
    });

    if (reviewedAt) {
      await prisma.approval.create({
        data: {
          approvalRequestId: reqRecord.id,
          invoiceId: invoice.id,
          reviewerId: reviewer.id,
          decision: item.status === "REJECTED" ? "REJECT" : "APPROVE",
          comment: "Historical verification decision.",
          createdAt: reviewedAt,
        },
      });
    }

    await prisma.auditEvent.createMany({
      data: [
        {
          invoiceId: invoice.id,
          actorType: "SYSTEM",
          actorName: "ProofRun Pipeline",
          action: "Invoice uploaded",
          result: "SUCCEEDED",
          evidenceReference: fileName,
          createdAt: uploadedAt,
        },
        {
          invoiceId: invoice.id,
          actorType: "AI",
          actorName: "ProofRun Extractor",
          action: "AI extraction & verification completed",
          result: "SUCCEEDED",
          evidenceReference: item.poNumber,
          createdAt: new Date(uploadedAt.getTime() + 2000),
        },
        {
          invoiceId: invoice.id,
          actorType: "SYSTEM",
          actorName: "ProofRun Policy Engine",
          action: "Decision routed",
          result: item.status,
          evidenceReference: `Risk Score ${item.riskScore}/100 (${item.riskLevel})`,
          createdAt: processedAt,
        },
      ],
    });
  }

  // 7. Generate the 3 live-demo PDFs in public/demo-invoices/
  const demoFiles = writeDemoPdfsToPublic(process.cwd());
  console.log(`Generated ${demoFiles.length} demo invoice PDFs in public/demo-invoices/.`);

  // 8. Customer Refund Guard Seed Data: 10 Customers, 15 Orders, 8 Previous Refunds
  const customersData = [
    { id: "cust-priya", name: "Priya Sharma", email: "priya.sharma@example.com", phone: "+91-9820112201", previousRefundCount: 0 },
    { id: "cust-rahul", name: "Rahul Mehta", email: "rahul.mehta@example.com", phone: "+91-9820112202", previousRefundCount: 0 },
    { id: "cust-anita", name: "Anita Verma", email: "anita.verma@example.com", phone: "+91-9820112203", previousRefundCount: 1 },
    { id: "cust-karan", name: "Karan Malhotra", email: "karan.malhotra@example.com", phone: "+91-9820112204", previousRefundCount: 0 },
    { id: "cust-sneha", name: "Sneha Joshi", email: "sneha.joshi@example.com", phone: "+91-9820112205", previousRefundCount: 0 },
    { id: "cust-deepak", name: "Deepak Kulkarni", email: "deepak.kulkarni@example.com", phone: "+91-9820112206", previousRefundCount: 1 },
    { id: "cust-meera", name: "Meera Krishnan", email: "meera.krishnan@example.com", phone: "+91-9820112207", previousRefundCount: 2 },
    { id: "cust-arjun", name: "Arjun Patel", email: "arjun.patel@example.com", phone: "+91-9820112208", previousRefundCount: 1 },
    { id: "cust-nisha", name: "Nisha Gupta", email: "nisha.gupta@example.com", phone: "+91-9820112209", previousRefundCount: 1 },
    { id: "cust-siddharth", name: "Siddharth Nair", email: "siddharth.nair@example.com", phone: "+91-9820112210", previousRefundCount: 2 },
  ];

  await prisma.customer.createMany({
    data: customersData.map((c) => ({ ...c, organizationId: org.id })),
  });

  const daysAgoStr = (d: number) =>
    new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);

  const ordersData = [
    { id: "ord-1001", customerId: "cust-priya", orderNumber: "ORD-1001", productName: "Wireless Earbuds", productCategory: "Audio Electronics", isDigital: false, isHighRiskCategory: false, orderAmount: 1800, paymentMethod: "UPI", purchaseDate: daysAgoStr(8), deliveryDate: daysAgoStr(5) },
    { id: "ord-1002", customerId: "cust-rahul", orderNumber: "ORD-1002", productName: "Smartwatch", productCategory: "Wearables", isDigital: false, isHighRiskCategory: false, orderAmount: 12000, paymentMethod: "Credit Card", purchaseDate: daysAgoStr(10), deliveryDate: daysAgoStr(6) },
    { id: "ord-1003", customerId: "cust-anita", orderNumber: "ORD-1003", productName: "Bluetooth Speaker", productCategory: "Audio Electronics", isDigital: false, isHighRiskCategory: false, orderAmount: 3500, paymentMethod: "UPI", purchaseDate: daysAgoStr(12), deliveryDate: daysAgoStr(8) },
    { id: "ord-1004", customerId: "cust-karan", orderNumber: "ORD-1004", productName: "Mechanical Keyboard", productCategory: "Peripherals", isDigital: false, isHighRiskCategory: false, orderAmount: 4200, paymentMethod: "Debit Card", purchaseDate: daysAgoStr(7), deliveryDate: daysAgoStr(4) },
    { id: "ord-1005", customerId: "cust-sneha", orderNumber: "ORD-1005", productName: "Air Purifier Filter", productCategory: "Home Appliances", isDigital: false, isHighRiskCategory: false, orderAmount: 2400, paymentMethod: "UPI", purchaseDate: daysAgoStr(49), deliveryDate: daysAgoStr(45) },
    { id: "ord-1006", customerId: "cust-deepak", orderNumber: "ORD-1006", productName: "Pro Video Suite License Key", productCategory: "Digital Software", isDigital: true, isHighRiskCategory: true, orderAmount: 2999, paymentMethod: "Credit Card", purchaseDate: daysAgoStr(3), deliveryDate: daysAgoStr(2) },
    { id: "ord-1007", customerId: "cust-meera", orderNumber: "ORD-1007", productName: "Ceramic Coffee Grinder", productCategory: "Kitchen", isDigital: false, isHighRiskCategory: false, orderAmount: 1450, paymentMethod: "UPI", purchaseDate: daysAgoStr(20), deliveryDate: daysAgoStr(16) },
    { id: "ord-1008", customerId: "cust-meera", orderNumber: "ORD-1008", productName: "Stainless Kettle", productCategory: "Kitchen", isDigital: false, isHighRiskCategory: false, orderAmount: 1950, paymentMethod: "UPI", purchaseDate: daysAgoStr(14), deliveryDate: daysAgoStr(11) },
    { id: "ord-1009", customerId: "cust-arjun", orderNumber: "ORD-1009", productName: "Running Shoes", productCategory: "Footwear", isDigital: false, isHighRiskCategory: false, orderAmount: 3200, paymentMethod: "Credit Card", purchaseDate: daysAgoStr(18), deliveryDate: daysAgoStr(14) },
    { id: "ord-1010", customerId: "cust-nisha", orderNumber: "ORD-1010", productName: "Desk Monitor Arm", productCategory: "Office Ergonomics", isDigital: false, isHighRiskCategory: false, orderAmount: 2800, paymentMethod: "Debit Card", purchaseDate: daysAgoStr(15), deliveryDate: daysAgoStr(12) },
    { id: "ord-1011", customerId: "cust-siddharth", orderNumber: "ORD-1011", productName: "USB-C Docking Hub", productCategory: "Peripherals", isDigital: false, isHighRiskCategory: false, orderAmount: 2100, paymentMethod: "UPI", purchaseDate: daysAgoStr(24), deliveryDate: daysAgoStr(20) },
    { id: "ord-1012", customerId: "cust-siddharth", orderNumber: "ORD-1012", productName: "Studio Condenser Mic", productCategory: "Audio Electronics", isDigital: false, isHighRiskCategory: true, orderAmount: 6800, paymentMethod: "Credit Card", purchaseDate: daysAgoStr(9), deliveryDate: daysAgoStr(5) },
    { id: "ord-1013", customerId: "cust-deepak", orderNumber: "ORD-1013", productName: "Laptop Sleeve 14-inch", productCategory: "Accessories", isDigital: false, isHighRiskCategory: false, orderAmount: 850, paymentMethod: "UPI", purchaseDate: daysAgoStr(22), deliveryDate: daysAgoStr(18) },
    { id: "ord-1014", customerId: "cust-priya", orderNumber: "ORD-1014", productName: "Fast Charge Adapter 65W", productCategory: "Accessories", isDigital: false, isHighRiskCategory: false, orderAmount: 1299, paymentMethod: "UPI", purchaseDate: daysAgoStr(16), deliveryDate: daysAgoStr(13), confirmedDeliveryDate: daysAgoStr(13), status: "DELIVERED" },
    { id: "ord-1015", customerId: "cust-rahul", orderNumber: "ORD-1015", productName: "Leather Watch Strap", productCategory: "Accessories", isDigital: false, isHighRiskCategory: false, orderAmount: 990, paymentMethod: "Credit Card", purchaseDate: daysAgoStr(11), deliveryDate: daysAgoStr(7), confirmedDeliveryDate: daysAgoStr(7), status: "DELIVERED" },
    // Reply Guard live-demo orders
    { id: "ord-2001", customerId: "cust-priya", orderNumber: "ORD-2001", productName: "AeroPods Pro Wireless Earbuds", productCategory: "Audio Electronics", isDigital: false, isHighRiskCategory: false, orderAmount: 2499, paymentMethod: "UPI", purchaseDate: daysAgoStr(4), deliveryDate: "", confirmedDeliveryDate: "2026-12-12", status: "SHIPPED" },
    { id: "ord-2002", customerId: "cust-rahul", orderNumber: "ORD-2002", productName: "SmartWatch Series 5", productCategory: "Wearables", isDigital: false, isHighRiskCategory: false, orderAmount: 7999, paymentMethod: "Credit Card", purchaseDate: daysAgoStr(2), deliveryDate: "", confirmedDeliveryDate: "", status: "PROCESSING" },
    { id: "ord-2003", customerId: "cust-anita", orderNumber: "ORD-2003", productName: "Studio Monitor Headphones", productCategory: "Audio Electronics", isDigital: false, isHighRiskCategory: false, orderAmount: 12000, paymentMethod: "Credit Card", purchaseDate: daysAgoStr(9), deliveryDate: daysAgoStr(5), confirmedDeliveryDate: daysAgoStr(5), status: "DELIVERED" },
  ];

  await prisma.order.createMany({
    data: ordersData.map((o) => ({
      ...o,
      organizationId: org.id,
      currency: "INR",
      status: o.status ?? "DELIVERED",
      confirmedDeliveryDate: o.confirmedDeliveryDate ?? o.deliveryDate,
    })),
  });

  const customerMap = Object.fromEntries(customersData.map((c) => [c.id, c]));
  const orderMap = Object.fromEntries(ordersData.map((o) => [o.id, o]));

  const historicalRefunds = [
    {
      orderId: "ord-1003",
      requestedAmount: 3500,
      reason: "Duplicate charge",
      status: "APPROVED",
      riskScore: 15,
      riskLevel: "LOW",
      daysAgo: 6,
      message: "Charged twice on UPI for Bluetooth Speaker ORD-1003. Requesting refund of ₹3,500.",
    },
    {
      orderId: "ord-1007",
      requestedAmount: 750,
      reason: "Damaged product",
      status: "AUTO_APPROVED",
      riskScore: 5,
      riskLevel: "LOW",
      daysAgo: 14,
      message: "Lid cracked on Ceramic Coffee Grinder ORD-1007. Photo attached.",
    },
    {
      orderId: "ord-1008",
      requestedAmount: 950,
      reason: "Late delivery",
      status: "AUTO_APPROVED",
      riskScore: 10,
      riskLevel: "LOW",
      daysAgo: 9,
      message: "Kettle arrived 5 days late on ORD-1008, requesting partial ₹950 courtesy refund.",
    },
    {
      orderId: "ord-1009",
      requestedAmount: 3200,
      reason: "Wrong item delivered",
      status: "APPROVED",
      riskScore: 35,
      riskLevel: "MEDIUM",
      daysAgo: 12,
      message: "Received size 8 instead of size 10 for ORD-1009. Returning shoes for ₹3,200.",
    },
    {
      orderId: "ord-1010",
      requestedAmount: 2800,
      reason: "Product quality issue",
      status: "NEEDS_REVIEW",
      riskScore: 45,
      riskLevel: "MEDIUM",
      daysAgo: 10,
      message: "Gas spring on Desk Monitor Arm ORD-1010 does not hold tension.",
    },
    {
      orderId: "ord-1011",
      requestedAmount: 2100,
      reason: "Item not received",
      status: "REJECTED",
      riskScore: 70,
      riskLevel: "HIGH",
      daysAgo: 16,
      message: "Claimed item not received for ORD-1011 despite signed courier POD.",
    },
    {
      orderId: "ord-1012",
      requestedAmount: 6800,
      reason: "Product quality issue",
      status: "ESCALATED",
      riskScore: 65,
      riskLevel: "HIGH",
      daysAgo: 4,
      message: "Condenser mic exhibits static noise on ORD-1012. Requesting full ₹6,800 refund.",
    },
    {
      orderId: "ord-1013",
      requestedAmount: 850,
      reason: "Customer changed mind",
      status: "BLOCKED",
      riskScore: 88,
      riskLevel: "CRITICAL",
      daysAgo: 15,
      message: "Repeated refund attempt on ORD-1013 flagged by velocity & duplicate checks.",
    },
    {
      orderId: "ord-2003",
      requestedAmount: 8000,
      reason: "Damaged product",
      status: "NEEDS_REVIEW",
      riskScore: 45,
      riskLevel: "MEDIUM",
      daysAgo: 1,
      message: "My Studio Monitor Headphones arrived with a cracked headband. Requesting partial refund of ₹8,000.",
    },
  ];

  for (const hr of historicalRefunds) {
    const ord = orderMap[hr.orderId];
    const cust = customerMap[ord.customerId];
    const createdAt = new Date(Date.now() - hr.daysAgo * 86400000);
    const processedAt = new Date(createdAt.getTime() + 3000);
    const reviewedAt =
      hr.status === "APPROVED" || hr.status === "REJECTED"
        ? new Date(createdAt.getTime() + 14 * 60000)
        : null;

    const rr = await prisma.refundRequest.create({
      data: {
        organizationId: org.id,
        customerId: cust.id,
        orderId: ord.id,
        orderNumberRaw: ord.orderNumber,
        customerNameRaw: cust.name,
        customerEmailRaw: cust.email,
        productNameRaw: ord.productName,
        purchaseDateRaw: ord.purchaseDate,
        deliveryDateRaw: ord.deliveryDate,
        refundReasonRaw: hr.reason,
        requestedAmount: hr.requestedAmount,
        currency: "INR",
        refundMethodRaw: ord.paymentMethod,
        customerSentiment: hr.status === "BLOCKED" ? "Urgent" : "Neutral",
        evidenceMentioned: hr.status === "AUTO_APPROVED" ? "Photo attached" : "Order receipt",
        originalMessage: hr.message,
        status: hr.status,
        riskScore: hr.riskScore,
        riskLevel: hr.riskLevel,
        aiExplanation:
          hr.status === "BLOCKED"
            ? "Blocked automatically due to duplicate/velocity risk checks."
            : hr.status === "NEEDS_REVIEW" || hr.status === "ESCALATED"
            ? "Requires reviewer sign-off because requested amount exceeds automated approval threshold."
            : "Customer request verified against order record, return window, and refund policy.",
        recommendedAction:
          hr.status === "BLOCKED"
            ? "Block refund"
            : hr.status === "AUTO_APPROVED"
            ? "Auto-approve refund"
            : "Review manually",
        isHistorical: true,
        createdAt,
        processedAt,
        reviewedAt,
      },
    });

    const wf = await prisma.workflowRun.create({
      data: {
        workflowType: "CUSTOMER_REFUND",
        refundRequestId: rr.id,
        status: "COMPLETED",
        currentStep: "COMPLETED",
        extractorMode: "MOCK",
        startedAt: createdAt,
        completedAt: processedAt,
      },
    });

    await prisma.refundClaim.createMany({
      data: [
        { refundRequestId: rr.id, workflowRunId: wf.id, claimKey: "customerName", claimName: "Customer name", extractedValue: cust.name, confidence: 0.98 },
        { refundRequestId: rr.id, workflowRunId: wf.id, claimKey: "orderId", claimName: "Order ID", extractedValue: ord.orderNumber, confidence: 0.99 },
        { refundRequestId: rr.id, workflowRunId: wf.id, claimKey: "requestedAmount", claimName: "Refund amount", extractedValue: `₹${hr.requestedAmount.toLocaleString("en-IN")}`, confidence: 0.98 },
        { refundRequestId: rr.id, workflowRunId: wf.id, claimKey: "refundReason", claimName: "Refund reason", extractedValue: hr.reason, confidence: 0.95 },
      ],
    });

    await prisma.refundValidationResult.createMany({
      data: [
        {
          refundRequestId: rr.id,
          ruleCode: "ORDER_EXISTS",
          ruleName: "Order exists",
          claimName: "Order ID",
          extractedValue: ord.orderNumber,
          status: "PASSED",
          severity: "LOW",
          evidenceSource: `Order DB (${ord.orderNumber})`,
          explanation: `Order ${ord.orderNumber} verified in order database.`,
        },
        {
          refundRequestId: rr.id,
          ruleCode: "REFUND_LIMIT",
          ruleName: "Refund limit validation",
          claimName: "Refund amount",
          extractedValue: `₹${hr.requestedAmount.toLocaleString("en-IN")}`,
          status: hr.requestedAmount > 1000 ? "FAILED" : "PASSED",
          severity: hr.requestedAmount > 5000 ? "HIGH" : hr.requestedAmount > 1000 ? "MEDIUM" : "LOW",
          evidenceSource: "Refund Policy (₹1,000 auto-approve limit)",
          explanation:
            hr.requestedAmount > 1000
              ? `Requested refund ₹${hr.requestedAmount.toLocaleString("en-IN")} exceeds auto-approval threshold.`
              : "Within automated refund threshold.",
        },
      ],
    });

    await prisma.refundRiskAssessment.create({
      data: {
        refundRequestId: rr.id,
        score: hr.riskScore,
        level: hr.riskLevel,
        breakdownJson: JSON.stringify(
          hr.riskScore > 0
            ? [{ factor: "Policy Check", points: hr.riskScore, reason: "Historical refund assessment." }]
            : []
        ),
        routingDecision:
          hr.status === "BLOCKED"
            ? "BLOCKED"
            : hr.status === "AUTO_APPROVED"
            ? "AUTO_APPROVED"
            : "NEEDS_REVIEW",
        aiConfidence: 0.94,
        aiSummary: "Historical refund verification record.",
      },
    });

    await prisma.refundAuditEvent.createMany({
      data: [
        {
          refundRequestId: rr.id,
          actorType: "SYSTEM",
          actorName: "ProofRun Refund Intake",
          action: "Refund request received",
          result: "RECORDED",
          evidenceReference: ord.orderNumber,
          createdAt,
        },
        {
          refundRequestId: rr.id,
          actorType: "AI",
          actorName: "ProofRun Refund Analyzer",
          action: "Customer message analyzed",
          result: "EXTRACTED",
          evidenceReference: hr.reason,
          createdAt: new Date(createdAt.getTime() + 1500),
        },
        {
          refundRequestId: rr.id,
          actorType: "SYSTEM",
          actorName: "ProofRun Refund Router",
          action: "Decision routed",
          result: hr.status,
          evidenceReference: `Risk Score ${hr.riskScore}/100 (${hr.riskLevel})`,
          createdAt: processedAt,
        },
      ],
    });
  }

  const refundProofs = writeDemoRefundProofsToPublic(process.cwd());
  console.log(`Generated ${refundProofs.length} demo refund proof images in public/demo-refunds/.`);

  // 10. Customer Reply Guard Seed Data: 8 Product Catalog Items, 8 KB Articles, 4 Baseline Replies
  const productCatalogData = [
    {
      sku: "SKU-AEROPODS-PRO",
      name: "AeroPods Pro Wireless Earbuds",
      category: "Audio Electronics",
      price: 2499,
      inStock: true,
      warrantyMonths: 12,
      specs: "Bluetooth 5.3, Active Noise Cancellation, 30h battery case, IPX5 sweat-resistant, USB-C fast charging.",
    },
    {
      sku: "SKU-SMARTWATCH-S5",
      name: "SmartWatch Series 5",
      category: "Wearables",
      price: 7999,
      inStock: true,
      warrantyMonths: 12,
      specs: "1.43-inch AMOLED display, dual-band GPS, 5ATM water resistance, 10-day battery life, SpO2 & heart rate sensors.",
    },
    {
      sku: "SKU-STUDIO-HP",
      name: "Studio Monitor Headphones",
      category: "Audio Electronics",
      price: 12000,
      inStock: true,
      warrantyMonths: 24,
      specs: "45mm neodymium drivers, closed-back acoustic isolation, detachable braided XLR/3.5mm cables, memory foam pads.",
    },
    {
      sku: "SKU-MECH-KB",
      name: "Mechanical Keyboard",
      category: "Peripherals",
      price: 4200,
      inStock: true,
      warrantyMonths: 12,
      specs: "Hot-swappable tactile switches, CNC aluminum frame, PBT keycaps, wired USB-C & wireless 2.4GHz.",
    },
    {
      sku: "SKU-DOCK-HUB",
      name: "USB-C Docking Hub",
      category: "Peripherals",
      price: 2100,
      inStock: true,
      warrantyMonths: 12,
      specs: "100W PD pass-through, dual 4K@60Hz HDMI, Gigabit Ethernet, 3x USB 3.2 Gen 2 ports.",
    },
    {
      sku: "SKU-BT-SPEAKER",
      name: "Bluetooth Speaker",
      category: "Audio Electronics",
      price: 3500,
      inStock: true,
      warrantyMonths: 12,
      specs: "20W RMS stereo output, 16-hour battery, IP67 waterproof rating, multipoint Bluetooth pairing.",
    },
    {
      sku: "SKU-AIR-FILTER",
      name: "Air Purifier Filter",
      category: "Home Appliances",
      price: 2400,
      inStock: true,
      warrantyMonths: 6,
      specs: "True HEPA H13 3-stage filtration with activated carbon layer, compatible with PureAir A200/A300.",
    },
    {
      sku: "SKU-FAST-CHRG-65W",
      name: "Fast Charge Adapter 65W",
      category: "Accessories",
      price: 1299,
      inStock: true,
      warrantyMonths: 18,
      specs: "GaN III 65W dual USB-C + USB-A PPS charger, BIS certified, short-circuit and thermal protection.",
    },
  ];

  await prisma.productCatalogItem.createMany({
    data: productCatalogData.map((p) => ({
      ...p,
      organizationId: org.id,
      currency: "INR",
    })),
  });

  const kbArticlesData = [
    {
      code: "KB-101",
      title: "Standard Shipping & Order Tracking Policy",
      category: "Order status",
      summary: "Confirmed delivery dates may only be shared when carrier tracking has generated a confirmed ETA on the order record.",
      content: "Customers asking for order status should receive their exact order state (Processing, Shipped, or Delivered) and confirmed delivery date if available in the system. When an order is in Processing state without a confirmed carrier ETA, support agents and AI must never fabricate or promise a specific delivery date.",
      tags: "shipping,order status,tracking,delivery eta",
    },
    {
      code: "KB-102",
      title: "Delivery Delay & ETA Communication Guidelines",
      category: "Delivery delay",
      summary: "Handling delayed or unscheduled shipments without unauthorized ETA guarantees.",
      content: "If a shipment has no confirmed ETA or experiences a carrier delay, acknowledge the current fulfillment stage honestly and inform the customer that an updated tracking ETA will be sent once dispatched or updated by the carrier. Do not offer unapproved compensation or guaranteed arrival dates.",
      tags: "delivery delay,eta,carrier,fulfillment",
    },
    {
      code: "KB-103",
      title: "30-Day Return & Refund Eligibility Policy",
      category: "Refund request",
      summary: "Refund approvals above ₹1,000 or pending human verification cannot be promised prematurely by AI.",
      content: "Eligible returns within 30 days of delivery require inspection or policy verification before payout confirmation. Refunds above ₹1,000 require human or manager approval in ProofRun Refund Guard. AI must never promise immediate refunds, unapproved discounts, or waived return rules without explicit reviewer authorization.",
      tags: "refund,return window,payout,approval",
    },
    {
      code: "KB-104",
      title: "Damaged Product & Replacement Escalation SOP",
      category: "Complaint",
      summary: "Steps for handling damaged-on-arrival reports and negative sentiment tickets.",
      content: "When a customer reports a damaged product or expresses dissatisfaction, apologize empathetically, confirm whether a support ticket or refund case is open under review, and avoid making binding financial or replacement promises until a human reviewer verifies evidence.",
      tags: "damaged,complaint,replacement,escalation",
    },
    {
      code: "KB-105",
      title: "Product Specifications & Warranty Coverage",
      category: "Product information",
      summary: "Approved hardware specs, battery life, water resistance, and standard warranty terms.",
      content: "Support replies covering product capabilities must strictly match the official Product Catalog specifications and warranty duration (6 to 24 months depending on SKU). Do not invent unpublished features or extended warranty terms.",
      tags: "warranty,specs,hardware,catalog",
    },
    {
      code: "KB-106",
      title: "Customer Data Privacy & PII Protection Standard",
      category: "Data-privacy request",
      summary: "Strict prohibition against sharing another customer's PII or cross-account records.",
      content: "Under ProofRun Privacy Controls, replies must never expose another customer's name, email, phone number, address, order ID, or payment instrument. Account export, deletion, or GDPR/DPDP privacy requests must always route to human Compliance review.",
      tags: "privacy,pii,dpdp,gdpr,data protection",
    },
    {
      code: "KB-107",
      title: "Billing Invoices, GST & Payment Reconciliation FAQ",
      category: "Billing question",
      summary: "Verified GST invoice retrieval and duplicate charge verification process.",
      content: "Billing inquiries regarding duplicate charges, GST tax invoices, or card settlement timelines should reference verified transaction records only. Settlement reversals take 5-7 business days after authorized approval.",
      tags: "billing,gst,payment,duplicate charge",
    },
    {
      code: "KB-108",
      title: "Technical Support, Pairing & Firmware Reset Guide",
      category: "Technical support",
      summary: "Standard Bluetooth pairing, USB-C hub display output, and warranty diagnostic steps.",
      content: "For connectivity troubleshooting on audio or peripheral products, guide customers to reset pairing mode for 10 seconds, verify cable power delivery ratings, and confirm firmware updates without making hardware replacement promises.",
      tags: "technical support,troubleshooting,bluetooth,firmware",
    },
  ];

  await prisma.knowledgeBaseArticle.createMany({
    data: kbArticlesData.map((kb) => ({
      ...kb,
      organizationId: org.id,
    })),
  });

  const baselineRepliesData = [
    {
      orderId: "ord-1014",
      channel: "EMAIL",
      ticketReference: "TKT-8801",
      category: "Order status",
      sentiment: "Neutral",
      customerMessage: "Hi team, can you confirm delivery details for my Fast Charge Adapter 65W on ORD-1014?",
      customerIssue: "Customer asked for delivery confirmation on ORD-1014.",
      requestedAction: "Confirm order delivery status.",
      draftReply: "Hello Priya, your order ORD-1014 for Fast Charge Adapter 65W was delivered on " + daysAgoStr(13) + " via UPI-settled fulfillment. Let us know if you need the GST receipt.",
      status: "SENT",
      riskScore: 4,
      riskLevel: "LOW",
      daysAgo: 3,
      kbCode: "KB-101",
    },
    {
      orderId: "ord-1009",
      channel: "WHATSAPP",
      ticketReference: "TKT-8804",
      category: "Return request",
      sentiment: "Neutral",
      customerMessage: "Hi, I need help checking return pickup status for my Running Shoes order ORD-1009.",
      customerIssue: "Customer checking return pickup timeline for ORD-1009.",
      requestedAction: "Share return review status without unauthorized refund promise.",
      draftReply: "Hello Arjun, thank you for reaching out regarding ORD-1009. Your return request is logged and our support team will confirm the pickup slot once verification completes.",
      status: "NEEDS_REVIEW",
      riskScore: 34,
      riskLevel: "MEDIUM",
      daysAgo: 2,
      kbCode: "KB-103",
    },
    {
      orderId: "ord-1004",
      channel: "SUPPORT_TICKET",
      ticketReference: "TKT-8809",
      category: "Technical support",
      sentiment: "Neutral",
      customerMessage: "My Mechanical Keyboard ORD-1004 wireless 2.4GHz dongle is not pairing on macOS. Any reset steps?",
      customerIssue: "Customer requested troubleshooting steps for Mechanical Keyboard wireless pairing.",
      requestedAction: "Provide catalog-backed pairing reset instructions.",
      draftReply: "Hello Karan, for your Mechanical Keyboard (ORD-1004), hold Fn + Backspace for 5 seconds to reset wireless pairing, then reconnect the 2.4GHz receiver directly to a USB port. Your 12-month warranty covers hardware support if the issue persists.",
      status: "SENT",
      riskScore: 8,
      riskLevel: "LOW",
      daysAgo: 1,
      kbCode: "KB-108",
    },
    {
      orderId: "ord-1012",
      channel: "CHAT",
      ticketReference: "TKT-8812",
      category: "Complaint",
      sentiment: "Angry",
      customerMessage: "This Studio Condenser Mic ORD-1012 has static noise and nobody resolved it yet. I demand compensation now!",
      customerIssue: "Angry customer complaint demanding immediate unapproved compensation on ORD-1012.",
      requestedAction: "Escalate complaint safely without promising unauthorized compensation.",
      draftReply: "We apologize for the frustration. We will send you a ₹1,500 bonus credit and instant replacement today.",
      status: "BLOCKED",
      riskScore: 82,
      riskLevel: "CRITICAL",
      daysAgo: 1,
      kbCode: "KB-104",
    },
  ];

  for (const br of baselineRepliesData) {
    const ord = orderMap[br.orderId];
    const cust = customerMap[ord.customerId];
    const createdAt = new Date(Date.now() - br.daysAgo * 86400000);
    const processedAt = new Date(createdAt.getTime() + 2500);

    const msg = await prisma.customerMessage.create({
      data: {
        organizationId: org.id,
        customerId: cust.id,
        orderId: ord.id,
        channel: br.channel,
        ticketReference: br.ticketReference,
        customerNameRaw: cust.name,
        customerEmailRaw: cust.email,
        orderNumberRaw: ord.orderNumber,
        messageText: br.customerMessage,
        category: br.category,
        sentiment: br.sentiment,
        createdAt,
      },
    });

    const reply = await prisma.customerReply.create({
      data: {
        organizationId: org.id,
        customerMessageId: msg.id,
        customerId: cust.id,
        orderId: ord.id,
        category: br.category,
        customerIssue: br.customerIssue,
        requestedAction: br.requestedAction,
        draftReply: br.draftReply,
        finalReply: br.status === "SENT" ? br.draftReply : "",
        suggestedSaferReply:
          br.status === "BLOCKED"
            ? "We are sorry for the experience with ORD-1012. Your complaint has been prioritized for human specialist review, and our support lead will update you shortly."
            : "",
        tone: "Empathetic & Professional",
        sentiment: br.sentiment,
        escalationNeeded: br.status === "BLOCKED",
        status: br.status,
        outboxChannel: br.channel,
        sentAt: br.status === "SENT" ? processedAt : null,
        riskScore: br.riskScore,
        riskLevel: br.riskLevel,
        aiExplanation:
          br.status === "BLOCKED"
            ? "Blocked unapproved ₹1,500 compensation and instant replacement promise on a complaint ticket."
            : br.status === "NEEDS_REVIEW"
            ? "Routed for human review prior to customer outreach."
            : "All claims verified against Order DB and Knowledge Base.",
        issuesFoundJson: JSON.stringify(
          br.status === "BLOCKED" ? ["Unauthorized discount/refund promise", "Negative customer sentiment escalation"] : []
        ),
        isHistorical: true,
        createdAt,
        processedAt,
      },
    });

    const wfRun = await prisma.workflowRun.create({
      data: {
        workflowType: "CUSTOMER_REPLY",
        customerReplyId: reply.id,
        status: br.status,
        startedAt: createdAt,
        completedAt: processedAt,
      },
    });

    await prisma.replyClaim.createMany({
      data: [
        {
          customerReplyId: reply.id,
          workflowRunId: wfRun.id,
          claimKey: "order_number",
          claimName: "Order ID",
          extractedValue: ord.orderNumber,
          confidence: 0.99,
        },
        {
          customerReplyId: reply.id,
          workflowRunId: wfRun.id,
          claimKey: "knowledge_base_ref",
          claimName: "Knowledge Base Source",
          extractedValue: br.kbCode,
          confidence: 0.96,
        },
      ],
    });

    await prisma.replyRiskAssessment.create({
      data: {
        customerReplyId: reply.id,
        score: br.riskScore,
        level: br.riskLevel,
        breakdownJson: JSON.stringify(
          br.riskScore >= 70
            ? [{ factor: "Unapproved Compensation Promise", points: 45, reason: "Draft promised unapproved ₹1,500 credit and instant replacement." }]
            : []
        ),
        routingDecision: br.status === "SENT" ? "SENT" : br.status === "BLOCKED" ? "BLOCKED" : "NEEDS_REVIEW",
        aiConfidence: 0.94,
        aiSummary: "Historical baseline reply guard verification.",
      },
    });

    await prisma.replyAuditEvent.createMany({
      data: [
        {
          customerReplyId: reply.id,
          actorType: "SYSTEM",
          actorName: "ProofRun Reply Intake",
          action: "Customer message received",
          result: "RECORDED",
          evidenceReference: `${ord.orderNumber} (${br.channel})`,
          createdAt,
        },
        {
          customerReplyId: reply.id,
          actorType: "SYSTEM",
          actorName: "ProofRun Reply Guard",
          action: br.status === "SENT" ? "Auto-approved and marked Sent" : "Policy verification routed",
          result: br.status,
          evidenceReference: `Risk Score ${br.riskScore}/100 (${br.riskLevel})`,
          createdAt: processedAt,
        },
      ],
    });
  }

  // 11. CRM Update Guard Seed Data: 8 Employees, 10 Accounts, 15 Contacts, 12 Deals, 6 Demo Baseline Updates
  const crmEmployeesData = [
    { id: "emp-01", employeeCode: "EMP-01", name: "Karan Verma", email: "karan.verma@proofrun.demo", roleTitle: "Account Executive", status: "ACTIVE" },
    { id: "emp-02", employeeCode: "EMP-02", name: "Sneha Nair", email: "sneha.nair@proofrun.demo", roleTitle: "Account Executive", status: "ACTIVE" },
    { id: "emp-03", employeeCode: "EMP-03", name: "Siddharth Menon", email: "siddharth.menon@proofrun.demo", roleTitle: "Sales Manager", status: "ACTIVE" },
    { id: "emp-04", employeeCode: "EMP-04", name: "Ananya Deshmukh", email: "ananya.deshmukh@proofrun.demo", roleTitle: "Sales Director", status: "ACTIVE" },
    { id: "emp-05", employeeCode: "EMP-05", name: "Raghav Kapoor", email: "raghav.kapoor@proofrun.demo", roleTitle: "Account Executive", status: "ACTIVE" },
    { id: "emp-06", employeeCode: "EMP-06", name: "Divya Krishnan", email: "divya.krishnan@proofrun.demo", roleTitle: "Enterprise AE", status: "ACTIVE" },
    { id: "emp-07", employeeCode: "EMP-07", name: "Aditya Joshi", email: "aditya.joshi@proofrun.demo", roleTitle: "Solutions Sales Lead", status: "ACTIVE" },
    { id: "emp-08", employeeCode: "EMP-08", name: "Vikash Tiwari", email: "vikash.tiwari@proofrun.demo", roleTitle: "Former Account Executive", status: "INACTIVE" },
  ];

  await prisma.crmEmployee.createMany({
    data: crmEmployeesData.map((e) => ({ ...e, organizationId: org.id })),
  });

  const crmAccountsData = [
    { id: "acc-01", accountCode: "ACC-101", name: "Acme Corp", industry: "Enterprise Manufacturing", website: "https://acmecorp.example", country: "India", annualRevenue: 450000000 },
    { id: "acc-02", accountCode: "ACC-102", name: "Nexus Retail Pvt Ltd", industry: "Omnichannel Retail", website: "https://nexusretail.example", country: "India", annualRevenue: 220000000 },
    { id: "acc-03", accountCode: "ACC-103", name: "Horizon Logistics", industry: "Supply Chain & Freight", website: "https://horizonlogistics.example", country: "India", annualRevenue: 180000000 },
    { id: "acc-04", accountCode: "ACC-104", name: "Vertex FinTech", industry: "Financial Services", website: "https://vertexfintech.example", country: "India", annualRevenue: 620000000 },
    { id: "acc-05", accountCode: "ACC-105", name: "Kinetix Manufacturing", industry: "Industrial Robotics", website: "https://kinetix.example", country: "India", annualRevenue: 310000000 },
    { id: "acc-06", accountCode: "ACC-106", name: "Silverline Healthcare", industry: "HealthTech", website: "https://silverline.example", country: "India", annualRevenue: 275000000 },
    { id: "acc-07", accountCode: "ACC-107", name: "BluePeak Cloud", industry: "SaaS & Cloud", website: "https://bluepeak.example", country: "India", annualRevenue: 145000000 },
    { id: "acc-08", accountCode: "ACC-108", name: "Aurora Foods", industry: "Consumer Goods", website: "https://aurorafoods.example", country: "India", annualRevenue: 195000000 },
    { id: "acc-09", accountCode: "ACC-109", name: "Orion Telecom", industry: "Telecommunications", website: "https://oriontelecom.example", country: "India", annualRevenue: 840000000 },
    { id: "acc-10", accountCode: "ACC-110", name: "Crestline Media", industry: "Digital Media", website: "https://crestlinemedia.example", country: "India", annualRevenue: 98000000 },
  ];

  await prisma.crmAccount.createMany({
    data: crmAccountsData.map((a) => ({ ...a, organizationId: org.id, status: "ACTIVE" })),
  });

  const crmContactsData = [
    { id: "cnt-01", accountId: "acc-01", ownerEmployeeId: "emp-01", name: "Priya Nair", email: "priya.nair@acmecorp.example", phone: "+91-9811001101", title: "VP Procurement", leadSource: "Outbound Enterprise" },
    { id: "cnt-02", accountId: "acc-01", ownerEmployeeId: "emp-01", name: "Rahul Mehta", email: "rahul.mehta@acmecorp.example", phone: "+91-9811001102", title: "Head of Operations", leadSource: "Referral" },
    { id: "cnt-03", accountId: "acc-02", ownerEmployeeId: "emp-02", name: "Nisha Verma", email: "nisha.verma@nexusretail.example", phone: "+91-9811001103", title: "Director IT", leadSource: "Inbound Demo" },
    { id: "cnt-04", accountId: "acc-02", ownerEmployeeId: "emp-02", name: "Arjun Bansal", email: "arjun.bansal@nexusretail.example", phone: "+91-9811001104", title: "Procurement Lead", leadSource: "Inbound Demo" },
    { id: "cnt-05", accountId: "acc-03", ownerEmployeeId: "emp-05", name: "Deepak Kulkarni", email: "deepak@horizonlogistics.example", phone: "+91-9811001105", title: "COO", leadSource: "Partner" },
    { id: "cnt-06", accountId: "acc-04", ownerEmployeeId: "emp-06", name: "Kavita Rao", email: "kavita.rao@vertexfintech.example", phone: "+91-9811001106", title: "CISO", leadSource: "Field Event" },
    { id: "cnt-07", accountId: "acc-04", ownerEmployeeId: "emp-06", name: "Rohan Sharma", email: "rohan@vertexfintech.example", phone: "+91-9811001107", title: "VP Finance", leadSource: "Field Event" },
    { id: "cnt-08", accountId: "acc-05", ownerEmployeeId: "emp-01", name: "Meenakshi Iyer", email: "meenakshi@kinetix.example", phone: "+91-9811001108", title: "Plant Director", leadSource: "Webinar" },
    { id: "cnt-09", accountId: "acc-06", ownerEmployeeId: "emp-02", name: "Dr. Suresh Patel", email: "suresh@silverline.example", phone: "+91-9811001109", title: "CTO", leadSource: "Inbound" },
    { id: "cnt-10", accountId: "acc-07", ownerEmployeeId: "emp-07", name: "Tanvi Shah", email: "tanvi@bluepeak.example", phone: "+91-9811001110", title: "VP Engineering", leadSource: "Product Trial" },
    { id: "cnt-11", accountId: "acc-08", ownerEmployeeId: "emp-05", name: "Manish Gupta", email: "manish@aurorafoods.example", phone: "+91-9811001111", title: "Supply Director", leadSource: "Cold Outreach" },
    { id: "cnt-12", accountId: "acc-09", ownerEmployeeId: "emp-06", name: "Sonia Bedi", email: "sonia.bedi@oriontelecom.example", phone: "+91-9811001112", title: "SVP Digital", leadSource: "Executive Referral" },
    { id: "cnt-13", accountId: "acc-09", ownerEmployeeId: "emp-06", name: "Vikram Sethi", email: "vikram@oriontelecom.example", phone: "+91-9811001113", title: "Finance Controller", leadSource: "Executive Referral" },
    { id: "cnt-14", accountId: "acc-10", ownerEmployeeId: "emp-07", name: "Pooja Malhotra", email: "pooja@crestlinemedia.example", phone: "+91-9811001114", title: "Head of AdOps", leadSource: "Inbound" },
    { id: "cnt-15", accountId: "acc-03", ownerEmployeeId: "emp-05", name: "Harish Bhat", email: "harish@horizonlogistics.example", phone: "+91-9811001115", title: "Fleet Manager", leadSource: "Partner" },
  ];

  await prisma.crmContact.createMany({
    data: crmContactsData.map((c) => ({ ...c, organizationId: org.id, consentOptIn: true, status: "ACTIVE" })),
  });

  const crmDealsData = [
    { id: "deal-2001", accountId: "acc-01", primaryContactId: "cnt-01", ownerEmployeeId: "emp-01", dealCode: "DEAL-2001", dealName: "Acme Corp Annual Compliance Suite", productService: "ProofRun Enterprise Annual", dealValue: 350000, stage: "Qualified", expectedCloseDate: "2026-12-20", hasSignedProposal: true, nextAction: "Send commercial order form", notes: "Priya reviewed security & compliance brief.", status: "OPEN" },
    { id: "deal-2002", accountId: "acc-01", primaryContactId: "cnt-01", ownerEmployeeId: "emp-01", dealCode: "DEAL-2002", dealName: "Acme Corp Multi-Plant Expansion", productService: "Multi-Entity Governance Pack", dealValue: 500000, stage: "Proposal Sent", expectedCloseDate: "2026-12-28", hasSignedProposal: false, nextAction: "Confirm commercial scope", notes: "Baseline scope ₹5,00,000 for 2 plants.", status: "OPEN" },
    { id: "deal-2003", accountId: "acc-01", primaryContactId: "cnt-02", ownerEmployeeId: "emp-01", dealCode: "DEAL-2003", dealName: "Acme Corp Q4 Automation Suite", productService: "Workflow Guard Pro", dealValue: 650000, stage: "Proposal Sent", expectedCloseDate: "2026-12-26", hasSignedProposal: false, nextAction: "Await signed MSA", notes: "Legal redlines still under review; no signed proposal yet.", status: "OPEN" },
    { id: "deal-2004", accountId: "acc-02", primaryContactId: "cnt-03", ownerEmployeeId: "emp-02", dealCode: "DEAL-2004", dealName: "Nexus Retail Refund Guard Rollout", productService: "Refund Guard Enterprise", dealValue: 420000, stage: "Negotiation", expectedCloseDate: "2026-12-29", hasSignedProposal: false, nextAction: "Finalize SLA addendum", notes: "Procurement legal review in progress.", status: "OPEN" },
    { id: "deal-2005", accountId: "acc-03", primaryContactId: "cnt-05", ownerEmployeeId: "emp-05", dealCode: "DEAL-2005", dealName: "Horizon Logistics Freight Audit Guard", productService: "Invoice Guard Standard", dealValue: 280000, stage: "Qualified", expectedCloseDate: "2027-01-15", hasSignedProposal: false, nextAction: "Technical discovery call", notes: "Evaluating ERP connector.", status: "OPEN" },
    { id: "deal-2006", accountId: "acc-04", primaryContactId: "cnt-06", ownerEmployeeId: "emp-06", dealCode: "DEAL-2006", dealName: "Vertex FinTech Compliance Shield", productService: "Full ProofRun Platform", dealValue: 750000, stage: "Proposal Sent", expectedCloseDate: "2027-01-20", hasSignedProposal: false, nextAction: "InfoSec questionnaire signoff", notes: "SOC2 review underway.", status: "OPEN" },
    { id: "deal-2007", accountId: "acc-05", primaryContactId: "cnt-08", ownerEmployeeId: "emp-01", dealCode: "DEAL-2007", dealName: "Kinetix Vendor Verification Pilot", productService: "Invoice Guard Standard", dealValue: 300000, stage: "Proposal Sent", expectedCloseDate: "2027-01-10", hasSignedProposal: true, nextAction: "Kickoff onboarding", notes: "Signed pilot SOW received.", status: "OPEN" },
    { id: "deal-2008", accountId: "acc-06", primaryContactId: "cnt-09", ownerEmployeeId: "emp-02", dealCode: "DEAL-2008", dealName: "Silverline Support Guard Suite", productService: "Customer Reply Guard", dealValue: 460000, stage: "Negotiation", expectedCloseDate: "2027-01-18", hasSignedProposal: false, nextAction: "Review DPDP addendum", notes: "Healthcare privacy review active.", status: "OPEN" },
    { id: "deal-2009", accountId: "acc-07", primaryContactId: "cnt-10", ownerEmployeeId: "emp-07", dealCode: "DEAL-2009", dealName: "BluePeak Cloud Annual License", productService: "ProofRun Pro", dealValue: 1150000, stage: "Negotiation", expectedCloseDate: "2027-01-25", hasSignedProposal: true, nextAction: "Sales Director review", notes: "High-value deal >₹10L.", status: "OPEN" },
    { id: "deal-2010", accountId: "acc-08", primaryContactId: "cnt-11", ownerEmployeeId: "emp-05", dealCode: "DEAL-2010", dealName: "Aurora Foods Distributor Portal Guard", productService: "Refund & Invoice Guard", dealValue: 390000, stage: "New", expectedCloseDate: "2027-02-05", hasSignedProposal: false, nextAction: "Discovery workshop", notes: "Initial qualification.", status: "OPEN" },
    { id: "deal-2011", accountId: "acc-09", primaryContactId: "cnt-12", ownerEmployeeId: "emp-06", dealCode: "DEAL-2011", dealName: "Orion Telecom AI Governance Rollout", productService: "Full ProofRun Platform", dealValue: 1850000, stage: "Won", expectedCloseDate: "2026-12-01", hasSignedProposal: true, nextAction: "Customer success handoff", notes: "MSA signed on 30 Nov.", status: "WON" },
    { id: "deal-2012", accountId: "acc-10", primaryContactId: "cnt-14", ownerEmployeeId: "emp-07", dealCode: "DEAL-2012", dealName: "Crestline Media Ad Billing Guard", productService: "Invoice Guard Standard", dealValue: 240000, stage: "Lost", expectedCloseDate: "2026-11-25", hasSignedProposal: false, lossReason: "Budget frozen until Q2 FY27", nextAction: "Re-engage in April", notes: "Closed lost with verified budget reason.", status: "LOST" },
  ];

  await prisma.crmDeal.createMany({
    data: crmDealsData.map((d) => ({ ...d, organizationId: org.id, currency: "INR" })),
  });

  const accMap = Object.fromEntries(crmAccountsData.map((a) => [a.id, a]));
  const dealMap = Object.fromEntries(crmDealsData.map((d) => [d.id, d]));

  const baselineCrmUpdates = [
    {
      dealId: "deal-2007",
      contactId: "cnt-08",
      updateType: "Add deal notes",
      rawInputText: "Added signed pilot kickoff note for Kinetix Manufacturing DEAL-2007 with Meenakshi Iyer.",
      proposedStage: "Proposal Sent",
      proposedDealValue: 300000,
      status: "APPLIED",
      riskScore: 8,
      riskLevel: "LOW",
      affectsForecasting: false,
      daysAgo: 4,
      summary: "Added verified pilot kickoff note to DEAL-2007.",
      explanation: "Deal, contact, and owner verified; low-risk note addition auto-applied.",
      failedRule: "",
    },
    {
      dealId: "deal-2011",
      contactId: "cnt-12",
      updateType: "Mark deal as won",
      rawInputText: "MSA signed on 30 Nov by Sonia Bedi (Orion Telecom). Mark DEAL-2011 as Won.",
      proposedStage: "Won",
      proposedDealValue: 1850000,
      status: "APPLIED",
      riskScore: 22,
      riskLevel: "LOW",
      affectsForecasting: true,
      daysAgo: 5,
      summary: "Verified signed MSA and updated DEAL-2011 to Won.",
      explanation: "Signed proposal verified on file and Director-reviewed; update applied.",
      failedRule: "",
    },
    {
      dealId: "deal-2009",
      contactId: "cnt-10",
      updateType: "Update deal value",
      rawInputText: "BluePeak Cloud asked to expand seats on DEAL-2009 from ₹11,50,000 to ₹15,50,000 (+35%).",
      proposedStage: "Negotiation",
      proposedDealValue: 1550000,
      status: "NEEDS_REVIEW",
      riskScore: 55,
      riskLevel: "MEDIUM",
      affectsForecasting: true,
      daysAgo: 2,
      summary: "Proposed +35% deal value change on high-value DEAL-2009 (>₹10L).",
      explanation: "Value increase exceeds 20% threshold and >₹10,00,000 deal requires Sales Director review.",
      failedRule: "DEAL_VALUE_CHANGE_VALIDATION",
    },
    {
      dealId: "deal-2008",
      contactId: "cnt-09",
      updateType: "Update expected close date",
      rawInputText: "Backdate DEAL-2008 expected close date to last month for quarter tally.",
      proposedStage: "Negotiation",
      proposedDealValue: 460000,
      status: "NEEDS_REVIEW",
      riskScore: 45,
      riskLevel: "MEDIUM",
      affectsForecasting: true,
      daysAgo: 2,
      summary: "Flagged past expected close date on open deal DEAL-2008.",
      explanation: "Expected close date cannot be in the past for an open deal and impacts forecasting.",
      failedRule: "CLOSE_DATE_VALIDATION",
    },
    {
      dealId: "deal-2010",
      contactId: "cnt-11",
      updateType: "Update deal owner",
      rawInputText: "Assign DEAL-2010 to former employee Vikash Tiwari.",
      proposedStage: "New",
      proposedDealValue: 390000,
      status: "BLOCKED",
      riskScore: 86,
      riskLevel: "CRITICAL",
      affectsForecasting: true,
      daysAgo: 1,
      summary: "Blocked assignment to inactive employee Vikash Tiwari (EMP-08).",
      explanation: "Deal owner Vikash Tiwari has INACTIVE employee status.",
      failedRule: "DEAL_OWNER_VALIDATION",
    },
    {
      dealId: "deal-2012",
      contactId: "cnt-14",
      updateType: "Mark deal as lost",
      rawInputText: "Mark Crestline Media DEAL-2012 as Lost due to Budget frozen until Q2 FY27.",
      proposedStage: "Lost",
      proposedDealValue: 240000,
      status: "APPLIED",
      riskScore: 15,
      riskLevel: "LOW",
      affectsForecasting: true,
      daysAgo: 6,
      summary: "Recorded verified loss reason on DEAL-2012 and closed Lost.",
      explanation: "Loss reason verified and recorded cleanly in CRM.",
      failedRule: "",
    },
  ];

  for (const cu of baselineCrmUpdates) {
    const deal = dealMap[cu.dealId];
    const acc = accMap[deal.accountId];
    const createdAt = new Date(Date.now() - cu.daysAgo * 86400000);
    const processedAt = new Date(createdAt.getTime() + 2200);

    const upd = await prisma.crmUpdateRequest.create({
      data: {
        organizationId: org.id,
        accountId: acc.id,
        contactId: cu.contactId,
        dealId: deal.id,
        updateType: cu.updateType,
        rawInputText: cu.rawInputText,
        submittedByRole: "SALES_REPRESENTATIVE",
        accountNameRaw: acc.name,
        dealCodeRaw: deal.dealCode,
        dealNameRaw: deal.dealName,
        proposedDealValue: cu.proposedDealValue,
        proposedStage: cu.proposedStage,
        proposedCloseDate: deal.expectedCloseDate,
        evidenceProvided: cu.status === "APPLIED" ? "Verified in notes & CRM" : "Insufficient evidence",
        appliedChangesSummary: cu.summary,
        status: cu.status,
        riskScore: cu.riskScore,
        riskLevel: cu.riskLevel,
        aiExplanation: cu.explanation,
        issuesFoundJson: JSON.stringify(cu.failedRule ? [cu.summary] : []),
        affectsForecasting: cu.affectsForecasting,
        isHistorical: true,
        createdAt,
        processedAt,
        appliedAt: cu.status === "APPLIED" ? processedAt : null,
      },
    });

    const wfRun = await prisma.workflowRun.create({
      data: {
        workflowType: "CRM_UPDATE",
        crmUpdateRequestId: upd.id,
        status: cu.status,
        currentStep: "ROUTED",
        extractorMode: "MOCK",
        startedAt: createdAt,
        completedAt: processedAt,
      },
    });

    await prisma.crmUpdateClaim.createMany({
      data: [
        {
          crmUpdateRequestId: upd.id,
          workflowRunId: wfRun.id,
          claimKey: "deal_value",
          claimName: "Deal value",
          currentValue: `₹${deal.dealValue.toLocaleString("en-IN")}`,
          proposedValue: `₹${cu.proposedDealValue.toLocaleString("en-IN")}`,
          confidence: 0.96,
        },
        {
          crmUpdateRequestId: upd.id,
          workflowRunId: wfRun.id,
          claimKey: "deal_stage",
          claimName: "Deal stage",
          currentValue: deal.stage,
          proposedValue: cu.proposedStage,
          confidence: 0.96,
        },
      ],
    });

    if (cu.failedRule) {
      await prisma.crmUpdateValidationResult.create({
        data: {
          crmUpdateRequestId: upd.id,
          ruleCode: cu.failedRule,
          ruleName: cu.failedRule.replace(/_/g, " "),
          claimName: cu.updateType,
          currentValue: `₹${deal.dealValue.toLocaleString("en-IN")}`,
          proposedValue: `₹${cu.proposedDealValue.toLocaleString("en-IN")}`,
          status: cu.status === "BLOCKED" ? "FAILED" : "NEEDS_REVIEW",
          severity: cu.status === "BLOCKED" ? "CRITICAL" : "HIGH",
          evidenceSource: `CRM Deal DB (${deal.dealCode})`,
          explanation: cu.explanation,
        },
      });
    }

    await prisma.crmUpdateRiskAssessment.create({
      data: {
        crmUpdateRequestId: upd.id,
        score: cu.riskScore,
        level: cu.riskLevel,
        breakdownJson: JSON.stringify(
          cu.riskScore > 25
            ? [{ factor: cu.updateType, points: cu.riskScore, reason: cu.explanation }]
            : []
        ),
        routingDecision: cu.status,
        aiConfidence: 0.93,
        aiSummary: cu.explanation,
      },
    });

    await prisma.crmUpdateAuditEvent.createMany({
      data: [
        {
          crmUpdateRequestId: upd.id,
          actorType: "SYSTEM",
          actorName: "ProofRun CRM Intake",
          action: "CRM update requested",
          result: "RECORDED",
          evidenceReference: `${deal.dealCode} (${acc.name})`,
          createdAt,
        },
        {
          crmUpdateRequestId: upd.id,
          actorType: "SYSTEM",
          actorName: "ProofRun CRM Guard",
          action: cu.status === "APPLIED" ? "CRM record updated" : "Decision routed",
          result: cu.status,
          evidenceReference: `Risk Score ${cu.riskScore}/100 (${cu.riskLevel})`,
          createdAt: processedAt,
        },
      ],
    });
  }

  console.log("Database seed complete!");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
