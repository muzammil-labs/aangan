import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

// Anything that moves money needs a second person (enforced in the database). This proves the screens say so:
// the treasurer can't approve their own expense or their own cash entry; the president can decide both.
// The cash entry is ₹1 and is rejected at the end, so no money moves and the demo society stays as it was.
test("a second committee member decides expenses and cash payments, never the person who recorded them", async ({ browser }) => {
  const treasurer = await browser.newPage();
  const errors = trackErrors(treasurer);
  await signIn(treasurer, "treasurer");

  // The seeded Diwali expense was recorded by the treasurer and is still pending.
  await treasurer.goto("/committee/expenses");
  const diwali = treasurer.getByRole("listitem").filter({ hasText: "Diwali get-together decorations" });
  await expect(diwali.getByText("Needs another approver")).toBeVisible();
  await expect(diwali.getByRole("button", { name: "Approve" })).toHaveCount(0);

  // Record ₹1 cash with a note only this run uses.
  const note = `Journey check ${Date.now()}`;
  await treasurer.goto("/committee/payments");
  await treasurer.locator("#op-unit").selectOption({ index: 1 });
  await treasurer.getByLabel("Amount (₹)").fill("1");
  await treasurer.getByLabel("Note (optional)").fill(note);
  await treasurer.getByRole("button", { name: "Record payment" }).click();
  await expect(treasurer.getByText("Recorded. Another committee member must confirm it before it counts.")).toBeVisible();
  await treasurer.reload();
  const mine = treasurer.getByRole("listitem").filter({ hasText: note });
  await expect(mine.getByText("Needs another committee member")).toBeVisible();

  // The president sees both decisions and rejects the ₹1 entry.
  const president = await browser.newPage();
  const presidentErrors = trackErrors(president);
  await signIn(president, "president");
  await president.goto("/committee/expenses");
  await expect(president.getByRole("listitem").filter({ hasText: "Diwali get-together decorations" }).getByRole("button", { name: "Approve" })).toBeVisible();
  await president.goto("/committee/payments");
  const entry = president.getByRole("listitem").filter({ hasText: note });
  await expect(entry.getByRole("button", { name: "Confirm received" })).toBeVisible();
  await entry.getByRole("button", { name: "Reject" }).click();
  await expect(president.getByRole("listitem").filter({ hasText: note })).toHaveCount(0);

  expect(errors).toEqual([]);
  expect(presidentErrors).toEqual([]);
});
