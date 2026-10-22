import { describe, expect, it } from "vitest";
import { cleanup } from "../../../scripts/delete-society.mjs";

// scripts/delete-society.mjs: after the database erase, stored files and orphaned logins are removed. These cover what the
// reviewers worried about: a network error or refusal must never lose the list, and a platform admin's login must stay.

const base = "https://example.supabase.co";
const headers = { apikey: "k" };
const report = {
  files: { "ticket-media": ["a/1.jpg", "a/2.jpg"], "society-documents": ["b/x.pdf"] },
  logins_to_remove: ["u1", "u2", "u3"],
};
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

describe("cleanup", () => {
  it("removes every file and login when all goes well, and reports nothing left", async () => {
    const calls = [];
    const fetchImpl = async (url, init = {}) => {
      calls.push(`${init.method ?? "GET"} ${url.replace(base, "")}`);
      return init.method === "DELETE" ? res(200) : res(200, { email: "someone@example.com" });
    };
    const { leftovers, kept } = await cleanup(report, { base, headers, fetchImpl });
    expect(leftovers).toEqual({ files: [], logins: [] });
    expect(kept).toEqual([]);
    expect(calls.filter((c) => c.startsWith("DELETE /auth")).length).toBe(3);
    expect(calls.filter((c) => c.startsWith("DELETE /storage")).length).toBe(2);
  });

  it("keeps a platform admin's login, whatever the email's case", async () => {
    const fetchImpl = async (url, init = {}) => {
      if (init.method === "DELETE") return res(200);
      return res(200, { email: url.endsWith("/u2") ? "Founder@Example.com" : "x@example.com" });
    };
    const { leftovers, kept } = await cleanup(report, { base, headers, adminEmails: ["founder@example.com"], fetchImpl });
    expect(kept).toEqual(["u2"]);
    expect(leftovers.logins).toEqual([]);
  });

  it("lists what a network error or a refusal left, instead of stopping", async () => {
    const fetchImpl = async (url, init = {}) => {
      if (url.includes("/storage/") && init.body.includes("1.jpg")) throw new Error("ECONNRESET");
      if (url.includes("/storage/")) return res(500);
      if (url.endsWith("/u1")) throw new Error("ETIMEDOUT");
      if (init.method === "DELETE" && url.endsWith("/u3")) return res(500);
      return init.method === "DELETE" ? res(200) : res(200, { email: "p@example.com" });
    };
    const { leftovers } = await cleanup(report, { base, headers, fetchImpl });
    expect(leftovers.files.sort()).toEqual(["society-documents/b/x.pdf", "ticket-media/a/1.jpg", "ticket-media/a/2.jpg"]);
    expect(leftovers.logins.sort()).toEqual(["u1", "u3"]);
  });

  it("treats a login that is already gone as done, and doesn't remove one it can't identify", async () => {
    const fetchImpl = async (url, init = {}) => {
      if (init.method === "DELETE") return res(200);
      if (url.endsWith("/u1")) return res(404);
      if (url.endsWith("/u2")) return res(500);
      return res(200, { email: "p@example.com" });
    };
    const { leftovers } = await cleanup({ files: {}, logins_to_remove: ["u1", "u2", "u3"] }, { base, headers, fetchImpl });
    expect(leftovers.logins).toEqual(["u2"]);
  });
});
