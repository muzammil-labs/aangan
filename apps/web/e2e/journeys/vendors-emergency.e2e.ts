import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

test("the treasurer records a contract that residents then see on the transparency page", async ({ browser }) => {
  const name = `Journey Lifts ${Date.now()}`;
  const end = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);

  const treasurer = await browser.newPage();
  const errors = trackErrors(treasurer);
  await signIn(treasurer, "treasurer");
  await treasurer.goto("/committee/vendors");
  await expect(treasurer.getByRole("heading", { name: "Vendors & contracts" })).toBeVisible();
  const form = treasurer.locator("section", { has: treasurer.getByRole("heading", { name: "Add a vendor" }) });
  await form.getByLabel("Name").fill(name);
  await form.getByLabel("Contract ends").fill(end);
  await form.getByLabel("Contract value (₹)").fill("48000");
  await form.getByRole("button", { name: "Add vendor" }).click();
  const row = treasurer.getByRole("listitem").filter({ hasText: name });
  await expect(row.getByText(/Ends in (19|20) days/)).toBeVisible();

  const resident = await browser.newPage();
  await signIn(resident, "resident");
  await resident.goto("/transparency");
  await expect(resident.getByText(name, { exact: true })).toBeVisible();

  // Leave the demo society as it was: inactive vendors don't show on the transparency page.
  await row.getByRole("button", { name: "Mark inactive" }).click();
  await expect(row.getByText("Inactive", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a resident can call 112 from the emergency page", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "resident");
  await page.getByRole("link", { name: "Emergency contacts", exact: true }).click();
  await expect(page.getByRole("heading", { name: "In an emergency, call 112" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Call Police, fire, ambulance, 112", exact: true })).toHaveAttribute("href", "tel:112");
  expect(errors).toEqual([]);
});
