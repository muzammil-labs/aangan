import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

test("treasurer checks opening balances flat by flat and records where the society started from", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "treasurer");

  await page.goto("/committee/flats#balances");
  await expect(page.getByRole("heading", { name: "Opening balances" })).toBeVisible();
  await expect(page.getByText(/^₹[\d,]+ due$/).first()).toBeVisible();
  await expect(page.getByText(/^Net ₹[\d,]+ (due|in advance)$/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Download for checking (CSV)" })).toHaveAttribute("href", "/committee/flats/balances");

  await page.goto("/committee/baseline");
  await page.getByLabel("Maintenance bills raised").fill("360");
  await page.getByLabel("Of those, paid by the due date").fill("223");
  await page.getByLabel("Where these numbers came from").fill("Demo: treasurer's register");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. Your starting point is recorded.")).toBeVisible();

  await page.getByLabel("Of those, paid by the due date").fill("400");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Bills paid by the due date can't be more than bills raised.")).toBeVisible();

  expect(errors).toEqual([]);
});
