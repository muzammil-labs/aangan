import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

// Milestone 3: what reaches a resident outside the app is theirs to choose, and the inbox holds everything.
test("a resident chooses which emails they get, and finds updates in the inbox", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "resident");

  await page.goto("/account#email");
  const email = page.locator("#email");
  await expect(email.getByText("Email from Aangan")).toBeVisible();
  const notices = () => email.getByRole("checkbox", { name: "Important notices and polls" });
  const before = await notices().isChecked();
  await notices().setChecked(!before);
  await email.getByRole("button", { name: "Save", exact: true }).click();
  await expect(email.getByText("Saved.")).toBeVisible();
  await page.reload();
  await expect(notices()).toBeChecked({ checked: !before });
  // Put it back.
  await notices().setChecked(before);
  await email.getByRole("button", { name: "Save", exact: true }).click();
  await expect(email.getByText("Saved.")).toBeVisible();

  await page.goto("/inbox");
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
  // The seeded complaint was assigned and started, so the resident has updates about it.
  await expect(page.getByText(/Complaint #\d+/).first()).toBeVisible();

  expect(errors).toEqual([]);
});
