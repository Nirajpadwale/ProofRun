import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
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

  test("authenticated workspace pages pass WCAG 2.1 AA with zero violations", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.fill("#login-email", tenant.email);
    await page.fill("#login-password", tenant.password);
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => url.pathname === "/");

    const routes = [
      "/",
      "/reviews",
      "/upload",
      "/refunds",
      "/refunds/reviews",
      "/refunds/new",
      "/replies",
      "/replies/reviews",
      "/replies/new",
      "/crm",
      "/crm/reviews",
      "/crm/new",
      "/portal",
      "/portal/simulator",
      "/settings",
    ];

    for (const r of routes) {
      await assertPageAccessible(page, r);
    }
  });
});
