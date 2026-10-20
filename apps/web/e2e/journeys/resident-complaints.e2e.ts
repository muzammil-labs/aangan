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

  // Search, status filters and the CSV download use the same rules.
  await page.goto("/complaints");
  await page.getByRole("searchbox", { name: "Search complaints" }).fill("kitchen");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/q=kitchen/);
  await expect(page.getByRole("link", { name: /Kitchen sink pipe leaking/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Gate light/ })).toHaveCount(0);
  await page.getByRole("group", { name: "Filter by status" }).getByRole("link", { name: /^Closed/ }).click();
  await expect(page.getByText("Nothing matches.")).toBeVisible();

  const csv = await page.request.get("/complaints/export?q=kitchen");
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const body = await csv.text();
  expect(body.split("\n")[0]).toContain("Number,Problem,Where,Status");
  expect(body).toContain("Kitchen sink pipe leaking");
  expect(body).not.toContain("Gate light");

  expect(errors).toEqual([]);
});
