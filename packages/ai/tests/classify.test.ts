import { beforeEach, describe, expect, it, vi } from "vitest";

const generateContent = vi.fn();
vi.mock("../src/gemini", async (orig) => ({
  ...(await orig<typeof import("../src/gemini")>()),
  getGemini: () => ({ models: { generateContent } }),
}));

import { classifyComplaintPhoto } from "../src/complaint";
import { PHOTO_MODELS } from "../src/gemini";

const [DEFAULT_MODEL, SECOND_MODEL] = PHOTO_MODELS;

const categories = [
  { key: "plumbing", label: "Plumbing / leak" },
  { key: "other", label: "Something else" },
];
const reply = (category: string) => ({
  text: JSON.stringify({ isIssue: true, category, title: "Leaking pipe", description: "Water drips from a pipe.", confidence: 0.9 }),
});

beforeEach(() => {
  generateContent.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("classifyComplaintPhoto", () => {
  it("uses the default model's answer", async () => {
    generateContent.mockResolvedValue(reply("plumbing"));
    const r = await classifyComplaintPhoto({ jpegBase64: "x", categories });
    expect(r?.category).toBe("plumbing");
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(generateContent.mock.calls[0]![0].model).toBe(DEFAULT_MODEL);
  });

  it("switches to the second model at once when the first is out of quota", async () => {
    generateContent.mockImplementation(async ({ model }: { model: string }) => {
      if (model === DEFAULT_MODEL) throw new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}');
      return reply("plumbing");
    });
    const started = Date.now();
    const r = await classifyComplaintPhoto({ jpegBase64: "x", categories, hedgeMs: 60_000 });
    expect(r?.category).toBe("plumbing");
    expect(Date.now() - started).toBeLessThan(1000);
    expect(generateContent.mock.calls.map((c) => c[0].model)).toEqual([DEFAULT_MODEL, SECOND_MODEL]);
  });

  it("starts the second model when the first is slow, and takes whichever answers", async () => {
    generateContent.mockImplementation(({ model }: { model: string }) =>
      model === DEFAULT_MODEL ? new Promise(() => {}) : Promise.resolve(reply("other")),
    );
    const r = await classifyComplaintPhoto({ jpegBase64: "x", categories, hedgeMs: 50, budgetMs: 5000 });
    expect(r?.category).toBe("other");
  });

  it("returns null when every model fails or answers with an unknown category", async () => {
    generateContent.mockResolvedValue(reply("not-a-category"));
    expect(await classifyComplaintPhoto({ jpegBase64: "x", categories })).toBeNull();
  });
});
