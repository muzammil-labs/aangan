import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

// Changes the resident's language and always puts it back, so other journeys still read English.
test("resident switches the app to Telugu and back", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "resident");
  const nav = page.getByRole("navigation").last();

  try {
    await page.getByRole("button", { name: /Account menu/ }).click();
    await page.getByRole("menuitemradio", { name: "తెలుగు" }).click();
    await expect(page.getByRole("menuitemradio", { name: "తెలుగు" })).toHaveAttribute("aria-checked", "true");
    // The open menu hides the rest of the page from assistive tech (and role queries); close it first.
    await page.keyboard.press("Escape");
    await expect(nav.getByRole("link", { name: "ఫిర్యాదులు" })).toBeVisible();
  } finally {
    await page.getByRole("button", { name: /Account menu|ఖాతా మెనూ/ }).click();
    await page.getByRole("menuitemradio", { name: "English" }).click();
    await expect(page.getByRole("menuitemradio", { name: "English" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
  }
  await expect(nav.getByRole("link", { name: "Complaints" })).toBeVisible();
  expect(errors).toEqual([]);
});
