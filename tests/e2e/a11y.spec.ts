import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { buildSimplePdfBuffer } from "@/lib/pdf-builder";
import {
  cleanupDisposableE2ETenant,
  createDisposableE2ETenant,
  type E2ETenantContext,
} from "./helpers/test-tenant";

let tenant: E2ETenantContext;

test.describe("WCAG 2.1 AA Accessibility Audit (@axe-core/playwright)", () => {
  test.beforeAll(async () => {
    tenant = await createDisposableE2ETenant();
  });

  test.afterAll(async () => {
    if (tenant?.organizationId) {
      await cleanupDisposableE2ETenant(tenant.organizationId);
    }
  });

  async function assertPageAccessible(
    page: import("@playwright/test").Page,
    routePath: string
  ) {
    await page.goto(routePath);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    expect(
      results.violations,
      `Accessibility violations on ${routePath}: ${JSON.stringify(
        results.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          nodes: v.nodes.slice(0, 3).map((n) => n.html),
        })),
        null,
        2
      )}`
    ).toEqual([]);
  }

  test("public auth pages pass WCAG 2.1 AA with zero violations", async ({ page }) => {
    await assertPageAccessible(page, "/login");
    await assertPageAccessible(page, "/register");
  });

  test("invoice & refund workspace, detail, and audit routes pass WCAG 2.1 AA with zero violations", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto("/login");
    await page.fill("#login-email", tenant.email);
    await page.fill("#login-password", tenant.password);
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => url.pathname === "/");

    const invPdf = buildSimplePdfBuffer([
      "TAX INVOICE",
      "Vendor Name: Sharma Enterprises",
      "GSTIN: 27AABCS1429B1Z5",
      "Invoice Number: INV-A11Y-1",
      "Invoice Date: 2026-12-02",
      "Due Date: 2026-12-30",
      "PO Number: PO-8891",
      "Bank Account: HDFC-9920184412",
      "Subtotal: Rs. 40,932",
      "Tax: Rs. 7,368",
      "Total: Rs. 48,300",
    ]);
    const invRes = await page.request.post("/api/invoices/upload", {
      multipart: {
        file: { name: "inv-a11y.pdf", mimeType: "application/pdf", buffer: invPdf },
      },
    });
    const invId = (await invRes.json()).invoice.id as string;

    const refRes = await page.request.post("/api/refunds", {
      data: {
        customerMessage: "My Smartwatch ORD-1002 arrived damaged. Please refund ₹12,000.",
        customerNameOverride: "Priya Sharma",
        customerEmailOverride: "priya.sharma@e2e.test",
        orderIdOverride: "ORD-1002",
        requestedAmountOverride: 12000,
      },
    });
    const refId = (await refRes.json()).refundRequest.id as string;

    for (const r of [
      "/",
      "/reviews",
      "/upload",
      `/invoices/${invId}`,
      `/invoices/${invId}/audit`,
      "/refunds",
      "/refunds/reviews",
      "/refunds/new",
      `/refunds/${refId}`,
      `/refunds/${refId}/audit`,
    ]) {
      await assertPageAccessible(page, r);
    }
  });

  test("reply, CRM, platform routes & keyboard navigation pass WCAG 2.1 AA with zero violations", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto("/login");
    await page.fill("#login-email", tenant.email);
    await page.fill("#login-password", tenant.password);
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => url.pathname === "/");

    const repRes = await page.request.post("/api/replies", {
      data: {
        channel: "EMAIL",
        ticketReference: "TKT-A11Y-1",
        customerName: "Priya Sharma",
        customerEmail: "priya.sharma@e2e.test",
        orderNumber: "ORD-2001",
        messageText: "I am very disappointed with the delay on ORD-2001!",
      },
    });
    const repId = (await repRes.json()).reply.id as string;

    const crmRes = await page.request.post("/api/crm/updates", {
      data: {
        rawInputText:
          "Vanguard Corp wants to increase DEAL-2002 deal value from ₹5,00,000 to ₹8,00,000.",
        updateType: "Update deal value",
        accountHint: "Vanguard Corp",
        dealIdHint: "DEAL-2002",
      },
    });
    const crmId = (await crmRes.json()).crmUpdate.id as string;

    for (const r of [
      "/replies",
      "/replies/reviews",
      "/replies/new",
      `/replies/${repId}`,
      `/replies/${repId}/audit`,
      "/crm",
      "/crm/reviews",
      "/crm/new",
      `/crm/${crmId}`,
      `/crm/${crmId}/audit`,
      "/portal",
      "/portal/simulator",
      "/settings",
    ]) {
      await assertPageAccessible(page, r);
    }

    // Keyboard navigation verification: skip link to #main-content
    await page.goto("/reviews");
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Skip to main content" });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();

    // Mobile drawer focus management & Escape closing
    await page.setViewportSize({ width: 390, height: 844 });
    const menuBtn = page.getByRole("button", { name: "Open navigation menu" });
    await menuBtn.click();
    const drawer = page.getByRole("dialog", { name: "Mobile navigation menu" });
    await expect(drawer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(menuBtn).toBeFocused();
  });
});
