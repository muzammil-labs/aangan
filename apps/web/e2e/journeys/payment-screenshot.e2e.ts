import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

// A 1×1 PNG: the reader is replaced by a canned answer in test runs (MOCK_AI=true), so the picture's content is irrelevant.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

test("a resident can always type the payment, and with AI on can fill it from a screenshot", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "resident");

  await page.goto("/dues");
  const pay = page.locator('a[href^="/dues/pay/"]').first();
  test.skip(!(await pay.isVisible()), "The demo resident has nothing to pay right now.");
  await pay.click();

  // The typing form is there whatever AI does.
  await expect(page.getByLabel("UTR / UPI reference number")).toBeVisible();
  await expect(page.getByLabel("Amount paid (₹)")).toBeVisible();

  const button = page.getByText("Read it from my screenshot");
  if (await button.isVisible()) {
    await page.locator('input[type="file"]').setInputFiles({ name: "payment.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByText(/Filled in from your screenshot/)).toBeVisible();
    await expect(page.getByLabel("UTR / UPI reference number")).toHaveValue("432112345678");
    // Reading it never sends anything: the resident still presses the button, and the treasurer still confirms.
    await expect(page.getByText("The treasurer still checks every payment against the bank.")).toBeVisible();
    await expect(page.getByRole("button", { name: /I've paid/ })).toBeEnabled();
  }
  expect(errors).toEqual([]);
});
