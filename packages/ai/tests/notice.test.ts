import { describe, expect, it } from "vitest";
import { noticeDraftPrompt, parseNoticeDraft } from "../src/notice";

describe("parseNoticeDraft", () => {
  it("accepts a clean draft and tidies whitespace", () => {
    const raw = JSON.stringify({ title: "  Water off on Sunday, 10 am to 2 pm ", body: "Tank cleaning on Sunday.\n\n\n\nManaging Committee" });
    expect(parseNoticeDraft(raw))
      .toEqual({ title: "Water off on Sunday, 10 am to 2 pm", body: "Tank cleaning on Sunday.\n\nManaging Committee" });
  });
  it("rejects drafts with unfilled placeholders, too-short text or no JSON", () => {
    expect(parseNoticeDraft('{"title": "AGM on [Date]", "body": "Please attend the AGM. Managing Committee"}')).toBeNull();
    expect(parseNoticeDraft('{"title": "Hi", "body": "Short"}')).toBeNull();
    expect(parseNoticeDraft("Here is your notice: Water off on Sunday")).toBeNull();
  });
});

describe("noticeDraftPrompt", () => {
  it("fences the notes, forbids invented facts and adds Telugu only when asked", () => {
    const p = noticeDraftPrompt("Lakeview Residency", "water off sunday 10-2", false);
    expect(p).toContain("<notes>water off sunday 10-2</notes>");
    expect(p).toMatch(/Never add facts/);
    expect(p).not.toMatch(/Telugu script/);
    expect(noticeDraftPrompt("Lakeview Residency", "x", true)).toMatch(/Telugu script/);
  });
});
