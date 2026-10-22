import path from "node:path";
import { describe, expect, it } from "vitest";
import { scanFile, scanSource, walk } from "./helpers/scan-strings";

// Milestone 7: no sentence a resident reads is written straight into the code. Every one lives in the message
// catalogs (messages/en.ts, with a Telugu copy in te.ts). This test finds the ones that don't.
//
// PENDING lists the resident files not yet converted. It only shrinks: a file that is clean must be taken off it
// (the test says so), and a file that is not on it must be clean. When PENDING is empty, milestone 7's rule holds.

const ROOT = path.resolve(__dirname, "..");

/** Not resident screens: the committee and platform admin (English), the landing page and legal pages (written or reviewed separately), and committee-only parts. */
const NOT_RESIDENT = [
  /^app[\\/]\(app\)[\\/]committee[\\/]/,
  /^app[\\/]\(app\)[\\/]admin[\\/]/,
  /^app[\\/]\(legal\)[\\/]/,
  /^app[\\/]page\.tsx$/,
  /^app[\\/]api[\\/]/,
  /^app[\\/]layout\.tsx$/,
  /^app[\\/]manifest\.ts$/,
  /^app[\\/]auth[\\/]/, // sign-in callbacks: redirects only, no screen
  /^components[\\/]app[\\/](committee-tabs|setup-checklist|setup-needed|logo|strip-auth-params|i18n-provider)\.tsx$/,
];

const resident = [...walk(ROOT, "app", () => false), ...walk(ROOT, "components/app", () => false)]
  .filter((rel) => !NOT_RESIDENT.some((re) => re.test(rel)))
  .sort();

/** Resident files that still hold hard-coded sentences. Delete a line as soon as its file is converted. */
const PENDING: string[] = [];

describe("the scanner", () => {
  const scan = (src: string, file = "x.tsx") => scanSource(file, src).map((f) => f.text);

  it("finds sentences in JSX text, in readable attributes, in text properties and in template strings", () => {
    expect(scan(`export const A = () => <p>Your payment is waiting.</p>;`)).toEqual(["Your payment is waiting."]);
    expect(scan(`export const A = () => <input placeholder="Type your name" />;`)).toEqual(["Type your name"]);
    expect(scan(`export const A = () => <button aria-label="Close this window">x</button>;`)).toEqual(["Close this window"]);
    expect(scan(`export const a = () => ({ message: "Couldn't save that. Try again." });`, "x.ts")).toEqual(["Couldn't save that. Try again."]);
    expect(scan("export const A = ({n}: {n: number}) => <p>{`You have ${n} new messages`}</p>;")).toEqual(["You have new messages"]);
  });

  it("finds a single readable word as well, such as a button label", () => {
    expect(scan(`export const A = () => <button>Approve</button>;`)).toEqual(["Approve"]);
  });

  it("leaves code, links, class names, names and symbols alone", () => {
    expect(
      scan(`export const A = () => (
        <a href="/dues/pay" className="inline-flex gap-2" data-x="some thing" id="main-nav">
          <span aria-hidden="true">·</span> UPI <b>Aangan</b> {count} 12
        </a>
      );`),
    ).toEqual([]);
    expect(scan(`export const a = () => ({ error: "duplicate_utr", message: "ok", title: "Welcome", kind: "Pay now please" });`, "x.ts")).toEqual([]);
  });

  it("honours an i18n-ok comment on the line or the one before", () => {
    expect(scan(`export const A = () => <p>Fixed by the brand team.</p>; // i18n-ok`)).toEqual([]);
    expect(scan(`// i18n-ok\nexport const A = () => <p>Fixed by the brand team.</p>;`)).toEqual([]);
  });

  it("reports the line number", () => {
    expect(scanSource("x.tsx", `export const A = () => (\n  <div>\n    <p>Hello there friend</p>\n  </div>\n);`)[0]?.line).toBe(3);
  });
});

describe("resident screens", () => {
  it("covers the screens people use and none of the committee's", () => {
    const files = resident.map((r) => r.replace(/\\/g, "/"));
    for (const f of ["app/(app)/home/page.tsx", "app/(app)/complaints/page.tsx", "app/(app)/dues/page.tsx", "app/(app)/notices/page.tsx", "app/(auth)/login/page.tsx", "components/app/app-sidebar.tsx"]) {
      expect(files, f).toContain(f);
    }
    expect(files.some((r) => r.includes("/committee/"))).toBe(false);
  });

  for (const rel of resident) {
    const key = rel.replace(/\\/g, "/");
    it(key, () => {
      const found = scanFile(path.join(ROOT, rel));
      if (PENDING.includes(key)) {
        expect(found.length, `${key} is clean now: remove it from PENDING`).toBeGreaterThan(0);
      } else {
        expect(found.map((f) => `${key}:${f.line}  ${f.text}`), "move these into messages/en.ts and te.ts").toEqual([]);
      }
    });
  }
});
