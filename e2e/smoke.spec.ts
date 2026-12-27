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
});
