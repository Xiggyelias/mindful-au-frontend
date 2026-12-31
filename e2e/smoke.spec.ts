import { test, expect } from "@playwright/test";

/**
 * Smoke tests for production preview — no API, no auth.
 * Run: npm run test:e2e
 */
test.describe("landing", () => {
  test("shows counseling hero and crisis helpline", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { name: /Counseling/i })).toBeVisible();

    await expect(page.getByText(/Youth Advocates Helpline/i)).toBeVisible();

    // The helpline is offered in the header and again in the page body.
    const call = page.getByRole("link", { name: /Call 393/i }).first();
    await expect(call).toBeVisible();
    await expect(call).toHaveAttribute("href", "tel:393");
  });

  test("tells a student how to get help and where every menu link goes", async ({ page }) => {
    await page.goto("/");

    const links = page.getByRole("navigation", { name: "Primary" }).locator('a[href^="#"]');
    await expect(links).toHaveCount(4);
    for (const href of await links.evaluateAll((all) => all.map((a) => a.getAttribute("href")))) {
      await expect(page.locator(`section${href}`), `${href} has a section`).toBeVisible();
    }

    await page.getByRole("link", { name: "Talk to someone" }).first().click();
    await expect(page).toHaveURL(/\/student\/login/);
  });
});
