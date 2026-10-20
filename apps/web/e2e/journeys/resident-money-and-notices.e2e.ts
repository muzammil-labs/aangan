import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

// A resident checks what they owe and reads the society's notices. Asserts seeded data appears, so a broken query
// (like the empty Notices page of October 2026) fails here instead of in front of a committee.

test.beforeEach(() => needsDemoSociety());

test("resident sees their flat, what they owe and the society's notices", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "resident");

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ravi");
  await expect(page.getByRole("main").getByText(/Flat B-304/).first()).toBeVisible();

  // Home's dues card shows the same "To pay" as the statement.
  const homeAmount = (await page.getByRole("link", { name: /^Pay ₹[\d,]+/ }).first().textContent())!.match(/₹[\d,.]+/)![0];

  await page.goto("/dues");
  await expect(page.getByRole("heading", { name: "Dues & receipts" })).toBeVisible();
  const statement = page.locator("[data-statement]").first();
  await expect(statement.getByText("To pay")).toBeVisible();
  // Board review 1.1: the balance always equals the sum of the visible lines.
  const toPay = Number(await statement.getAttribute("data-to-pay"));
  const lines = await statement.locator("[data-lines] > li").evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-amount"))));
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.reduce((a, b) => a + b, 0)).toBe(toPay);
  const payAll = statement.getByRole("link", { name: /^Pay ₹/ });
  await expect(payAll).toHaveText(`Pay ${homeAmount}`);

  await payAll.click();
  await expect(page.getByRole("heading", { name: "Pay everything due" })).toBeVisible();
  await expect(page.getByLabel("Amount paid (₹)")).toHaveValue((toPay / 100).toFixed(2));

  await page.goto("/notices");
  await expect(page.getByText("Water tank cleaning on Sunday").first()).toBeVisible();

  await page.goto("/inbox");
  // The demo resident's inbox is about their own flat, not every payment in the society.
  await expect(page.getByText(/Payment received · receipt/)).toHaveCount(0);

  expect(errors).toEqual([]);
});
