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

  await page.goto("/dues");
  await expect(page.getByRole("heading", { name: "Dues & receipts" })).toBeVisible();
  await expect(page.getByText(/₹[\d,]+ due/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /October 2026/ }).first()).toBeVisible();

  await page.goto("/notices");
  await expect(page.getByText("Water tank cleaning on Sunday").first()).toBeVisible();

  await page.goto("/inbox");
  // The demo resident's inbox is about their own flat, not every payment in the society.
  await expect(page.getByText(/Payment received · receipt/)).toHaveCount(0);

  expect(errors).toEqual([]);
});
