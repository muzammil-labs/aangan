import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

test("a resident opens this month's report and gets the picture in English and Telugu", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "resident");

  await page.goto("/reports");
  await expect(page.getByRole("heading", { name: "Monthly reports" })).toBeVisible();
  await page.getByRole("link", { name: /so far/ }).click();

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Where the money went")).toBeVisible();
  // The report says in words whether its figures matched the ledger; either answer is shown, never neither.
  await expect(page.getByRole("status").filter({ hasText: /^(Checked|Not checked):/ })).toBeVisible();

  const month = new URL(page.url()).pathname.split("/").pop()!;
  for (const lang of ["en", "te"]) {
    const res = await page.request.get(`/reports/${month}/image?lang=${lang}`);
    expect(res.status(), lang).toBe(200);
    expect(res.headers()["content-type"], lang).toContain("image/png");
    expect((await res.body()).byteLength, lang).toBeGreaterThan(10_000);
  }
  expect(errors).toEqual([]);
});

test("a month that hasn't happened has no report", async ({ page }) => {
  await signIn(page, "resident");
  expect((await page.goto("/reports/2099-01"))?.status()).toBe(404);
  expect((await page.goto("/reports/not-a-month"))?.status()).toBe(404);
});
