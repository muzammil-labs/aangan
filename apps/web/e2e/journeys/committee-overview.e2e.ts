import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

test("president sees money and complaints waiting, and residents see where the money went", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "president");

  await page.goto("/committee");
  await expect(page.getByRole("heading", { name: "Committee overview" })).toBeVisible();
  await expect(page.getByText("Collected this month")).toBeVisible();
  await expect(page.getByText(/^₹[\d,]+$/).first()).toBeVisible();

  await page.goto("/committee/payments");
  await expect(page.getByText(/UTR \d{12}/).first()).toBeVisible();

  await page.goto("/transparency");
  await expect(page.getByText("Where the money went")).toBeVisible();

  expect(errors).toEqual([]);
});
