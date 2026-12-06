import fs from "fs";
import path from "path";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { provisionTenantStarterData } from "@/lib/services/saas-gateway";
import { WorkflowType } from "@/lib/types";

export function loadEnvIfNeeded() {
  if (process.env.DATABASE_URL) return;
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

export interface E2ETenantContext {
  organizationId: string;
  email: string;
  password: string;
}

const ALL_MODULES: WorkflowType[] = [
  "INVOICE_PAYMENT",
  "CUSTOMER_REFUND",
  "CUSTOMER_REPLY",
  "CRM_UPDATE",
];

export async function createDisposableE2ETenant(): Promise<E2ETenantContext> {
  loadEnvIfNeeded();
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const email = `e2e.admin.${stamp}@proofrun-e2e.test`;
  const password = "E2ePassword@2026!";

  const org = await prisma.organization.create({
    data: {
      name: `E2E Test Corp ${stamp}`,
      gstNumber: "27AAACE1234F1Z5",
      currency: "INR",
      industry: "Technology",
      websiteUrl: "https://e2e.proofrun.test",
      webhookUrl: "",
      webhookSecret: "e2e-whsec",
      walletBalance: 10000,
      monthlySpend: 0,
      isDemo: false,
    },
  });

  await prisma.user.create({
    data: {
      organizationId: org.id,
      name: "E2E Admin",
      email,
      passwordHash: hashPassword(password),
      role: "ADMIN",
      isDemoUser: false,
    },
  });

  await provisionTenantStarterData({
    organizationId: org.id,
    selectedModules: ALL_MODULES,
    adminName: "E2E Admin",
    adminEmail: email,
  });

  // Relax RefundPolicy blockOutsideWindow slightly or set realistic limits for the 3 refund paths
  await prisma.refundPolicy.update({
    where: { organizationId: org.id },
    data: {
      refundWindowDays: 14,
      maxAutoApproveAmount: 3000,
      maxNoManagerAmount: 5000,
      blockDuplicateRefunds: true,
      blockOutsideWindow: true,
      requireReviewMissingProof: true,
    },
  });

  // Master records isolated strictly to this disposable tenant
  const vendor = await prisma.vendor.create({
    data: {
      organizationId: org.id,
      name: "Sharma Enterprises",
      gstNumber: "27AABCS1429B1Z5",
      bankAccountNumber: "HDFC-9920184412",
      bankName: "HDFC Bank",
      ifscCode: "HDFC0000123",
      email: "billing@sharmaenterprises.in",
      status: "ACTIVE",
    },
  });

  await prisma.purchaseOrder.create({
    data: {
      organizationId: org.id,
      vendorId: vendor.id,
      poNumber: "PO-8891",
      amount: 43300,
      currency: "INR",
      description: "CNC Precision Bearings & Fasteners",
      status: "APPROVED",
    },
  });

  const cust = await prisma.customer.create({
    data: {
      organizationId: org.id,
      name: "Priya Sharma",
      email: "priya.sharma@e2e.test",
      phone: "+91-9820112201",
      previousRefundCount: 0,
    },
  });

  const daysAgo = (d: number) =>
    new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);

  await prisma.order.createMany({
    data: [
      {
        organizationId: org.id,
        customerId: cust.id,
        orderNumber: "ORD-1001",
        productName: "Wireless Earbuds",
        productCategory: "Audio Electronics",
        isDigital: false,
        isHighRiskCategory: false,
        orderAmount: 1800,
        paymentMethod: "UPI",
        purchaseDate: daysAgo(8),
        deliveryDate: daysAgo(4),
        confirmedDeliveryDate: daysAgo(4),
        status: "DELIVERED",
      },
      {
        organizationId: org.id,
        customerId: cust.id,
        orderNumber: "ORD-1002",
        productName: "Smartwatch",
        productCategory: "Wearables",
        isDigital: false,
        isHighRiskCategory: false,
        orderAmount: 12000,
        paymentMethod: "Credit Card",
        purchaseDate: daysAgo(10),
        deliveryDate: daysAgo(5),
        confirmedDeliveryDate: daysAgo(5),
        status: "DELIVERED",
      },
      {
        organizationId: org.id,
        customerId: cust.id,
        orderNumber: "ORD-2001",
        productName: "AeroPods Pro",
        productCategory: "Audio Electronics",
        isDigital: false,
        isHighRiskCategory: false,
        orderAmount: 2499,
        paymentMethod: "UPI",
        purchaseDate: daysAgo(3),
        deliveryDate: "",
        confirmedDeliveryDate: "2026-12-12",
        status: "SHIPPED",
      },
    ],
  });

  await prisma.knowledgeBaseArticle.create({
    data: {
      organizationId: org.id,
      code: "KB-101",
      title: "Shipping & Order Tracking Policy",
      category: "Order status",
      summary:
        "Confirmed delivery dates may only be shared when present on the Order DB record.",
      content: "Provide exact shipment status and confirmed ETA.",
      tags: "shipping,tracking,order",
    },
  });

  const emp = await prisma.crmEmployee.create({
    data: {
      organizationId: org.id,
      employeeCode: "EMP-02",
      name: "Karan Verma",
      email: "karan.verma@e2e.test",
      roleTitle: "Account Executive",
      status: "ACTIVE",
    },
  });

  const acc = await prisma.crmAccount.create({
    data: {
      organizationId: org.id,
      accountCode: "ACC-101",
      name: "Vanguard Corp",
      industry: "Enterprise Manufacturing",
      status: "ACTIVE",
    },
  });

  const contact = await prisma.crmContact.create({
    data: {
      organizationId: org.id,
      accountId: acc.id,
      ownerEmployeeId: emp.id,
      name: "Priya Nair",
      email: "priya.nair@vanguard.test",
      phone: "+91-9811001101",
      title: "VP Procurement",
      status: "ACTIVE",
    },
  });

  await prisma.crmDeal.createMany({
    data: [
      {
        organizationId: org.id,
        accountId: acc.id,
        primaryContactId: contact.id,
        ownerEmployeeId: emp.id,
        dealCode: "DEAL-2001",
        dealName: "Vanguard Annual Compliance Suite",
        productService: "ProofRun Enterprise Annual",
        dealValue: 350000,
        stage: "Qualified",
        expectedCloseDate: "2026-12-28",
        hasSignedProposal: true,
        status: "OPEN",
      },
      {
        organizationId: org.id,
        accountId: acc.id,
        primaryContactId: contact.id,
        ownerEmployeeId: emp.id,
        dealCode: "DEAL-2002",
        dealName: "Vanguard Multi-Plant Expansion",
        productService: "Governance Pack",
        dealValue: 500000,
        stage: "Proposal Sent",
        expectedCloseDate: "2026-12-28",
        hasSignedProposal: false,
        status: "OPEN",
      },
      {
        organizationId: org.id,
        accountId: acc.id,
        primaryContactId: contact.id,
        ownerEmployeeId: emp.id,
        dealCode: "DEAL-2003",
        dealName: "Vanguard Q4 Automation Suite",
        productService: "Workflow Guard",
        dealValue: 650000,
        stage: "Proposal Sent",
        expectedCloseDate: "2026-12-28",
        hasSignedProposal: false,
        status: "OPEN",
      },
    ],
  });

  return { organizationId: org.id, email, password };
}

export async function cleanupDisposableE2ETenant(organizationId: string) {
  if (!organizationId) return;
  loadEnvIfNeeded();
  const invIds = (
    await prisma.invoice.findMany({ where: { organizationId }, select: { id: true } })
  ).map((x) => x.id);
  const refIds = (
    await prisma.refundRequest.findMany({ where: { organizationId }, select: { id: true } })
  ).map((x) => x.id);
  const repIds = (
    await prisma.customerReply.findMany({ where: { organizationId }, select: { id: true } })
  ).map((x) => x.id);
  const crmIds = (
    await prisma.crmUpdateRequest.findMany({ where: { organizationId }, select: { id: true } })
  ).map((x) => x.id);

  await prisma.webhookDelivery.deleteMany({ where: { organizationId } });
  await prisma.externalVerificationRequest.deleteMany({ where: { organizationId } });
  await prisma.usageChargeLog.deleteMany({ where: { organizationId } });
  await prisma.apiKey.deleteMany({ where: { organizationId } });
  await prisma.organizationModule.deleteMany({ where: { organizationId } });

  if (crmIds.length) {
    await prisma.crmUpdateAuditEvent.deleteMany({
      where: { crmUpdateRequestId: { in: crmIds } },
    });
    await prisma.crmUpdateApproval.deleteMany({
      where: { crmUpdateRequestId: { in: crmIds } },
    });
    await prisma.crmUpdateRiskAssessment.deleteMany({
      where: { crmUpdateRequestId: { in: crmIds } },
    });
    await prisma.crmUpdateValidationResult.deleteMany({
      where: { crmUpdateRequestId: { in: crmIds } },
    });
    await prisma.crmUpdateEvidence.deleteMany({
      where: { crmUpdateRequestId: { in: crmIds } },
    });
    await prisma.crmUpdateClaim.deleteMany({ where: { crmUpdateRequestId: { in: crmIds } } });
    await prisma.workflowRun.deleteMany({ where: { crmUpdateRequestId: { in: crmIds } } });
    await prisma.crmUpdateRequest.deleteMany({ where: { id: { in: crmIds } } });
  }
  await prisma.crmDeal.deleteMany({ where: { organizationId } });
  await prisma.crmContact.deleteMany({ where: { organizationId } });
  await prisma.crmEmployee.deleteMany({ where: { organizationId } });
  await prisma.crmAccount.deleteMany({ where: { organizationId } });
  await prisma.crmPolicy.deleteMany({ where: { organizationId } });

  if (repIds.length) {
    await prisma.replyAuditEvent.deleteMany({ where: { customerReplyId: { in: repIds } } });
    await prisma.replyApproval.deleteMany({ where: { customerReplyId: { in: repIds } } });
    await prisma.replyRiskAssessment.deleteMany({
      where: { customerReplyId: { in: repIds } },
    });
    await prisma.replyValidationResult.deleteMany({
      where: { customerReplyId: { in: repIds } },
    });
    await prisma.replyEvidence.deleteMany({ where: { customerReplyId: { in: repIds } } });
    await prisma.replyClaim.deleteMany({ where: { customerReplyId: { in: repIds } } });
    await prisma.workflowRun.deleteMany({ where: { customerReplyId: { in: repIds } } });
    await prisma.customerReply.deleteMany({ where: { id: { in: repIds } } });
  }
  await prisma.customerMessage.deleteMany({ where: { organizationId } });
  await prisma.productCatalogItem.deleteMany({ where: { organizationId } });
  await prisma.knowledgeBaseArticle.deleteMany({ where: { organizationId } });
  await prisma.replyPolicy.deleteMany({ where: { organizationId } });

  if (refIds.length) {
    await prisma.refundAuditEvent.deleteMany({ where: { refundRequestId: { in: refIds } } });
    await prisma.refundApproval.deleteMany({ where: { refundRequestId: { in: refIds } } });
    await prisma.refundRiskAssessment.deleteMany({
      where: { refundRequestId: { in: refIds } },
    });
    await prisma.refundValidationResult.deleteMany({
      where: { refundRequestId: { in: refIds } },
    });
    await prisma.refundEvidence.deleteMany({ where: { refundRequestId: { in: refIds } } });
    await prisma.refundClaim.deleteMany({ where: { refundRequestId: { in: refIds } } });
    await prisma.workflowRun.deleteMany({ where: { refundRequestId: { in: refIds } } });
    await prisma.refundRequest.deleteMany({ where: { id: { in: refIds } } });
  }
  await prisma.order.deleteMany({ where: { organizationId } });
  await prisma.customer.deleteMany({ where: { organizationId } });
  await prisma.refundPolicy.deleteMany({ where: { organizationId } });

  if (invIds.length) {
    await prisma.auditEvent.deleteMany({ where: { invoiceId: { in: invIds } } });
    await prisma.approval.deleteMany({ where: { invoiceId: { in: invIds } } });
    await prisma.approvalRequest.deleteMany({ where: { invoiceId: { in: invIds } } });
    await prisma.riskAssessment.deleteMany({ where: { invoiceId: { in: invIds } } });
    await prisma.validationResult.deleteMany({ where: { invoiceId: { in: invIds } } });
    await prisma.evidenceLink.deleteMany({ where: { invoiceId: { in: invIds } } });
    await prisma.extractedClaim.deleteMany({ where: { invoiceId: { in: invIds } } });
    await prisma.workflowRun.deleteMany({ where: { invoiceId: { in: invIds } } });
    await prisma.invoiceLineItem.deleteMany({ where: { invoiceId: { in: invIds } } });
    await prisma.invoice.deleteMany({ where: { id: { in: invIds } } });
  }
  await prisma.purchaseOrder.deleteMany({ where: { organizationId } });
  await prisma.vendor.deleteMany({ where: { organizationId } });
  await prisma.policy.deleteMany({ where: { organizationId } });

  await prisma.user.deleteMany({ where: { organizationId } });
  await prisma.organization.delete({ where: { id: organizationId } });
  await prisma.$disconnect();
}
