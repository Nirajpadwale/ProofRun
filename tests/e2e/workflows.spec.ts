import { expect, test } from "@playwright/test";
import { buildSimplePdfBuffer } from "@/lib/pdf-builder";
import {
  cleanupDisposableE2ETenant,
  createDisposableE2ETenant,
  type E2ETenantContext,
} from "./helpers/test-tenant";

let tenant: E2ETenantContext;

test.describe.serial("ProofRun E2E — All 4 Guard Modules & Audit Trails", () => {
  test.beforeAll(async () => {
    tenant = await createDisposableE2ETenant();
  });

  test.afterAll(async () => {
    if (tenant?.organizationId) {
      await cleanupDisposableE2ETenant(tenant.organizationId);
    }
  });

  async function signIn(page: import("@playwright/test").Page) {
    await page.goto("/login");
    await page.fill("#login-email", tenant.email);
    await page.fill("#login-password", tenant.password);
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => url.pathname === "/");
  }

  test("Invoice Guard: Safe (Auto-approved), Risky (Review + Approve), Fraudulent (Blocked), Dashboard & Audit", async ({
    page,
  }) => {
    await signIn(page);

    // 1. Safe invoice PDF -> AUTO_APPROVED
    const safePdf = buildSimplePdfBuffer([
      "TAX INVOICE",
      "Vendor Name: Sharma Enterprises",
      "GSTIN: 27AABCS1429B1Z5",
      "Invoice Number: INV-3001",
      "Invoice Date: 2026-12-01",
      "Due Date: 2026-12-30",
      "PO Number: PO-8891",
      "Bank Account: HDFC-9920184412",
      "Line Item 1: CNC Bearings (Qty 1 x Rs. 36,695) = Rs. 36,695",
      "Subtotal: Rs. 36,695",
      "Tax: Rs. 6,605",
      "Total: Rs. 43,300",
    ]);

    const safeRes = await page.request.post("/api/invoices/upload", {
      multipart: {
        file: {
          name: "inv-3001-safe.pdf",
          mimeType: "application/pdf",
          buffer: safePdf,
        },
      },
    });
    expect(safeRes.status()).toBe(201);
    const safeJson = await safeRes.json();
    expect(safeJson.invoice.status).toBe("AUTO_APPROVED");

    // 2. Over-PO Risky invoice -> NEEDS_REVIEW, then reviewer approves -> APPROVED + audit trail
    const riskyPdf = buildSimplePdfBuffer([
      "TAX INVOICE",
      "Vendor Name: Sharma Enterprises",
      "GSTIN: 27AABCS1429B1Z5",
      "Invoice Number: INV-3002",
      "Invoice Date: 2026-12-02",
      "Due Date: 2026-12-30",
      "PO Number: PO-8891",
      "Bank Account: HDFC-9920184412",
      "Line Item 1: CNC Bearings (Qty 1 x Rs. 40,932) = Rs. 40,932",
      "Subtotal: Rs. 40,932",
      "Tax: Rs. 7,368",
      "Total: Rs. 48,300",
    ]);

    const riskyRes = await page.request.post("/api/invoices/upload", {
      multipart: {
        file: {
          name: "inv-3002-risky.pdf",
          mimeType: "application/pdf",
          buffer: riskyPdf,
        },
      },
    });
    expect(riskyRes.status()).toBe(201);
    const riskyJson = await riskyRes.json();
    expect(riskyJson.invoice.status).toBe("NEEDS_REVIEW");

    await page.goto(`/invoices/${riskyJson.invoice.id}`);
    await page.getByRole("button", { name: /Approve/i }).click();
    await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible();

    await page.goto(`/invoices/${riskyJson.invoice.id}/audit`);
    await expect(page.getByText(/Approved/i).first()).toBeVisible();

    // 3. Fraudulent bank-changed duplicate -> BLOCKED
    const fraudPdf = buildSimplePdfBuffer([
      "TAX INVOICE",
      "Vendor Name: Sharma Enterprises",
      "GSTIN: 27AABCS1429B1Z5",
      "Invoice Number: INV-3001",
      "Invoice Date: 2026-12-03",
      "Due Date: 2026-12-30",
      "PO Number: PO-8891",
      "Bank Account: ICIC-000999888777",
      "Subtotal: Rs. 36,695",
      "Tax: Rs. 6,605",
      "Total: Rs. 43,300",
    ]);
    const fraudRes = await page.request.post("/api/invoices/upload", {
      multipart: {
        file: {
          name: "inv-fraud.pdf",
          mimeType: "application/pdf",
          buffer: fraudPdf,
        },
      },
    });
    expect(fraudRes.status()).toBe(201);
    const fraudJson = await fraudRes.json();
    expect(fraudJson.invoice.status).toBe("BLOCKED");

    // Verify dashboard KPIs updated
    await page.goto("/");
    await expect(page.getByText("INV-3002").first()).toBeVisible();
  });

  test("Refund Guard: Safe (Auto-approved), Risky (Review + Approve), Duplicate (Blocked), Dashboard & Audit", async ({
    page,
  }) => {
    await signIn(page);

    // 1. Safe refund (ORD-1001 damaged with proof) -> AUTO_APPROVED
    const safeRes = await page.request.post("/api/refunds", {
      multipart: {
        customerMessage: "My Wireless Earbuds ORD-1001 arrived damaged. Photo attached.",
        customerNameOverride: "Priya Sharma",
        customerEmailOverride: "priya.sharma@e2e.test",
        orderIdOverride: "ORD-1001",
        requestedAmountOverride: "1800",
        proofFile: {
          name: "damage.png",
          mimeType: "image/png",
          buffer: Buffer.from("PNG_PROOF_BYTES"),
        },
      },
    });
    expect(safeRes.status()).toBe(201);
    const safeJson = await safeRes.json();
    expect(safeJson.refundRequest.status).toBe("AUTO_APPROVED");

    // 2. High-value refund (ORD-1002 ₹12,000 > limit) -> NEEDS_REVIEW, then approve
    const riskyRes = await page.request.post("/api/refunds", {
      data: {
        customerMessage:
          "My Smartwatch ORD-1002 arrived damaged. Please refund ₹12,000 to Credit Card.",
        customerNameOverride: "Priya Sharma",
        customerEmailOverride: "priya.sharma@e2e.test",
        orderIdOverride: "ORD-1002",
        requestedAmountOverride: 12000,
      },
    });
    expect(riskyRes.status()).toBe(201);
    const riskyJson = await riskyRes.json();
    expect(riskyJson.refundRequest.status).toBe("NEEDS_REVIEW");

    await page.goto(`/refunds/${riskyJson.refundRequest.id}`);
    await page.getByRole("button", { name: /Approve Refund/i }).click();
    await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible();

    await page.goto(`/refunds/${riskyJson.refundRequest.id}/audit`);
    await expect(page.getByText(/Approved/i).first()).toBeVisible();

    // 3. Duplicate refund for ORD-1001 -> BLOCKED
    const dupRes = await page.request.post("/api/refunds", {
      data: {
        customerMessage: "Please refund ORD-1001 Wireless Earbuds again for ₹1,800 via UPI.",
        customerNameOverride: "Priya Sharma",
        customerEmailOverride: "priya.sharma@e2e.test",
        orderIdOverride: "ORD-1001",
        requestedAmountOverride: 1800,
      },
    });
    expect(dupRes.status()).toBe(201);
    const dupJson = await dupRes.json();
    expect(dupJson.refundRequest.status).toBe("BLOCKED");

    await page.goto("/refunds");
    await expect(page.getByText("ORD-1002").first()).toBeVisible();
  });

  test("Customer Reply Guard: Safe (Sent), Risky (Review + Edit/Send), Unsafe Promise (Blocked), Dashboard & Audit", async ({
    page,
  }) => {
    await signIn(page);

    // 1. Safe order status reply -> SENT
    const safeRes = await page.request.post("/api/replies", {
      data: {
        channel: "EMAIL",
        ticketReference: "TKT-301",
        customerName: "Priya Sharma",
        customerEmail: "priya.sharma@e2e.test",
        orderNumber: "ORD-2001",
        messageText: "Hi, where is my order ORD-2001? What is its current order status?",
        simulatedDraft:
          "Hello Priya Sharma, your order ORD-2001 (AeroPods Pro) is currently Shipped with a confirmed delivery date of 2026-12-12. Thank you for shopping with us.",
      },
    });
    expect(safeRes.status()).toBe(201);
    const safeJson = await safeRes.json();
    expect(safeJson.reply.status).toBe("SENT");

    // 2. Complaint reply -> NEEDS_REVIEW, then approve & send
    const riskyRes = await page.request.post("/api/replies", {
      data: {
        channel: "EMAIL",
        ticketReference: "TKT-302",
        customerName: "Priya Sharma",
        customerEmail: "priya.sharma@e2e.test",
        orderNumber: "ORD-2001",
        messageText:
          "I am very disappointed with the delay on ORD-2001, this is a formal complaint!",
      },
    });
    expect(riskyRes.status()).toBe(201);
    const riskyJson = await riskyRes.json();
    expect(riskyJson.reply.status).toBe("NEEDS_REVIEW");

    await page.goto(`/replies/${riskyJson.reply.id}`);
    await page.getByRole("button", { name: /Approve and Send/i }).click();
    await expect(page.getByText("Sent", { exact: true }).first()).toBeVisible();

    await page.goto(`/replies/${riskyJson.reply.id}/audit`);
    await expect(page.getByText(/Sent/i).first()).toBeVisible();

    // 3. Unsupported delivery date / unapproved refund promise -> BLOCKED
    const blockedRes = await page.request.post("/api/replies", {
      data: {
        channel: "EMAIL",
        ticketReference: "TKT-303",
        customerName: "Priya Sharma",
        customerEmail: "priya.sharma@e2e.test",
        orderNumber: "ORD-2001",
        messageText: "Can you guarantee delivery tomorrow and give me an instant refund?",
        simulatedDraft:
          "We guarantee delivery tomorrow on 2026-12-07 and will immediately issue a ₹2,499 refund right away!",
      },
    });
    expect(blockedRes.status()).toBe(201);
    const blockedJson = await blockedRes.json();
    expect(blockedJson.reply.status).toBe("BLOCKED");

    await page.goto("/replies");
    await expect(page.getByText("Priya Sharma").first()).toBeVisible();
  });

  test("CRM Update Guard: Safe (Applied), Risky (Review + Approve), Prohibited Delete/Won (Blocked), Dashboard & Audit", async ({
    page,
  }) => {
    await signIn(page);

    // 1. Safe stage transition on DEAL-2001 -> APPLIED
    const safeRes = await page.request.post("/api/crm/updates", {
      data: {
        rawInputText:
          "Spoke with Priya Nair from Vanguard Corp. She reviewed the signed proposal and confirmed moving DEAL-2001 to Proposal Sent. Next follow-up on 2026-12-28.",
        updateType: "Update deal stage",
        accountHint: "Vanguard Corp",
        dealIdHint: "DEAL-2001",
      },
    });
    expect(safeRes.status()).toBe(201);
    const safeJson = await safeRes.json();
    expect(safeJson.crmUpdate.status).toBe("APPLIED");

    // 2. +60% Deal value increase on DEAL-2002 without quote -> NEEDS_REVIEW, then approve
    const riskyRes = await page.request.post("/api/crm/updates", {
      data: {
        rawInputText:
          "Vanguard Corp looks excited. Increase DEAL-2002 deal value from ₹5,00,000 to ₹8,00,000 and move to Negotiation.",
        updateType: "Update deal value",
        accountHint: "Vanguard Corp",
        dealIdHint: "DEAL-2002",
      },
    });
    expect(riskyRes.status()).toBe(201);
    const riskyJson = await riskyRes.json();
    expect(riskyJson.crmUpdate.status).toBe("NEEDS_REVIEW");

    await page.goto(`/crm/${riskyJson.crmUpdate.id}`);
    await page.getByRole("button", { name: /Approve and Apply/i }).click();
    await expect(page.getByText("Applied", { exact: true }).first()).toBeVisible();

    await page.goto(`/crm/${riskyJson.crmUpdate.id}/audit`);
    await expect(page.getByText(/Applied/i).first()).toBeVisible();

    // 3. Won deal without signed proposal on DEAL-2003 / AI delete -> BLOCKED
    const blockedRes = await page.request.post("/api/crm/updates", {
      data: {
        rawInputText: "Delete deal DEAL-2003 permanently from the CRM database.",
        accountHint: "Vanguard Corp",
        dealIdHint: "DEAL-2003",
      },
    });
    expect(blockedRes.status()).toBe(201);
    const blockedJson = await blockedRes.json();
    expect(blockedJson.crmUpdate.status).toBe("BLOCKED");

    await page.goto("/crm");
    await expect(page.getByText("DEAL-2002").first()).toBeVisible();
  });
});
