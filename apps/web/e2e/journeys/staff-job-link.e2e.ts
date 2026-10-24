import { expect, test } from "@playwright/test";
import { needsDemoSociety, signIn, trackErrors } from "./auth";

test.beforeEach(() => needsDemoSociety());

// Milestone 2: the committee sends the assigned staff member a job link; the staff member, with no login, says
// they're on the way; the resident sees it. The link is stopped at the end so other journeys see the same data.
test("committee sends Suresh a job link, Suresh says he's on the way, and the resident sees it", async ({ browser }) => {
  const committee = await browser.newPage();
  const errors = trackErrors(committee);
  await signIn(committee, "president");
  await committee.goto("/complaints");
  await committee.getByRole("link", { name: /Kitchen sink pipe leaking/ }).first().click();

  // The suggested next step is there for the committee, never for the resident.
  await expect(committee.getByText("Suggested next step")).toBeVisible();

  await committee.getByRole("button", { name: "Create a link for Suresh" }).click();
  const whatsapp = committee.getByRole("link", { name: "Send on WhatsApp" });
  await expect(whatsapp).toBeVisible();
  const href = decodeURIComponent((await whatsapp.getAttribute("href")) ?? "");
  const url = href.match(/https?:\/\/\S+?\/j\/[A-Za-z0-9_-]+/)?.[0];
  expect(url, "the WhatsApp message carries the job link").toBeTruthy();

  // Suresh opens it on his phone: no login.
  const staffContext = await browser.newContext();
  const staff = await staffContext.newPage();
  const staffErrors = trackErrors(staff);
  await staff.goto(new URL(url!).pathname);
  await expect(staff.getByRole("heading", { name: /Kitchen sink pipe leaking/ })).toBeVisible();
  await expect(staff.getByText("For Suresh")).toBeVisible();
  // "On my way: I'll be there in" is the group's heading; each time button (15 min, 30 min, 1 hour…) sends the update itself.
  await staff.getByRole("button", { name: "30 min" }).click();
  await expect(staff.getByText(/You said you'd be there by/)).toBeVisible();
  // A staff job link never shows who raised it.
  await expect(staff.getByText(/@/)).toHaveCount(0);

  // The resident's inbox says so.
  const resident = await browser.newPage();
  await signIn(resident, "resident");
  await resident.goto("/inbox");
  await expect(resident.getByText(/Suresh is on the way/).first()).toBeVisible();

  // Leave the data as it was: stop the link.
  await committee.reload();
  await committee.getByRole("button", { name: "Stop the link" }).click();
  // The stop is a server action: wait for the committee's page to drop "Stop the link" before the staff page is reloaded.
  await expect(committee.getByRole("button", { name: "Stop the link" })).toHaveCount(0);
  await staff.reload();
  // A stopped link says the job is with someone else (job_view state "moved"); "expired or isn't valid" is for unknown or timed-out links.
  await expect(staff.getByText(/now with someone else/)).toBeVisible();

  expect(errors).toEqual([]);
  expect(staffErrors).toEqual([]);
  await staffContext.close();
});
