import { expect, test, type Page } from "@playwright/test";

// Smoke tests that need no Supabase keys: public pages, sign-in gating, headers, install.
// Signed-in flows (join, complaint, pay + confirm) need a Supabase project and are added with it.

/** Collects console errors, which include every Content-Security-Policy violation. */
function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

test("landing page loads with no errors or CSP violations, and leads to log in", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
  await page.getByRole("link", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Log in to your society" })).toBeVisible();
});

test("Civic Mode still loads under the CSP", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/civic");
  await page.waitForLoadState("networkidle");
  expect(errors.filter((e) => /Content Security Policy|Refused to/i.test(e))).toEqual([]);
});

for (const path of ["/home", "/complaints", "/dues", "/notices", "/inbox", "/committee", "/admin"]) {
  test(`${path} sends signed-out visitors to log in`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Log in to your society" })).toBeVisible();
  });
}

test("legal pages are public and linked from the landing page", async ({ page }) => {
  for (const [link, name] of [["Privacy", /privacy notice/i], ["Terms", /terms/i]] as const) {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Legal" }).getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  }
});

test("every response carries the security headers", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["strict-transport-security"]).toContain("max-age=");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("the app is installable: manifest and icons are served", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBeTruthy();
  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({ short_name: "Aangan", display: "standalone", start_url: "/home" });
  expect(manifest.icons.map((i: { purpose: string }) => i.purpose)).toContain("maskable");
  for (const icon of manifest.icons) {
    const res = await request.get(icon.src);
    expect(res.status(), icon.src).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  }
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
});
