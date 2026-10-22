import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

test("a resident's first screen says what needs them, then their complaints and the society's month", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "resident");

  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1, name: /^Good (morning|afternoon|evening), / })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Needs you" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your complaints" })).toBeVisible();

  // The amount on Home is the one on the Dues screen: same working, same total.
  const pay = page.getByRole("link", { name: /^Pay ₹/ }).first();
  if (await pay.isVisible()) {
    const label = (await pay.textContent())!.trim();
    await page.goto("/dues");
    await expect(page.getByRole("link", { name: label }).first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("the president sees the decision queue and this month's numbers", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "president");

  await page.goto("/committee");
  await expect(page.getByRole("heading", { name: "Committee today" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "This month" })).toBeVisible();
  await expect(page.getByText("Notice read")).toBeVisible();

  // Home links to it for committee members.
  await page.goto("/home");
  await expect(page.getByRole("link", { name: /Committee today/ })).toBeVisible();
  expect(errors).toEqual([]);
});
