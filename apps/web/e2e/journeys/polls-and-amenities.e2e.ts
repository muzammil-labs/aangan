import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

// Read-only: the seeded open poll and clubhouse (packages/db/seed/demo-society.sql) reach a resident. Societies seeded
// before the poll and clubhouse were added skip with a note; re-seed staging to include them.
test("a resident sees the society's open poll and can open the clubhouse to book", async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, "resident");

  await page.goto("/polls");
  const poll = page.getByText("Repaint the Block B corridors this year?");
  test.skip((await poll.count()) === 0, "This demo society was seeded before the poll was added.");
  await expect(poll).toBeVisible();
  await expect(page.getByText("Yes, this year").first()).toBeVisible();
  await expect(page.getByText(/flats voted|Your flat has voted/).first()).toBeVisible();

  await page.goto("/amenities");
  // The card is a heading with a "See availability" link (the link's own name doesn't carry the amenity's name).
  await expect(page.getByRole("heading", { name: /Clubhouse/ })).toBeVisible();
  const clubhouse = page.getByRole("link", { name: /See availability/ }).first();
  await expect(clubhouse).toBeVisible();
  await clubhouse.click();
  await expect(page.getByRole("heading", { name: /Clubhouse/ })).toBeVisible();
  await expect(page.getByText(/2 hours/).first()).toBeVisible();

  expect(errors).toEqual([]);
});
