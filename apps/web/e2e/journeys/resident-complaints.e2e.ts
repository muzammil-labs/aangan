import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

test("resident follows their complaint from the list to its timeline", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "resident");

  await page.goto("/complaints");
  const complaint = page.getByRole("link", { name: /Kitchen sink pipe leaking/ });
  await expect(complaint).toBeVisible();
  await complaint.click();

  await expect(page.getByRole("heading", { name: /Kitchen sink pipe leaking/ })).toBeVisible();
  await expect(page.getByText("Timeline")).toBeVisible();
  await expect(page.getByText("Complaint raised")).toBeVisible();

  await page.goto("/complaints/new");
  await expect(page.getByText("Take or choose a photo")).toBeVisible();

  expect(errors).toEqual([]);
});
