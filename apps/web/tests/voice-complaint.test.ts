import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// classifyVoice (app/(app)/complaints/new/actions.ts): listens to a voice-note complaint. The model, quota and the
// rest of the app are replaced, so these prove the rules around the model: when it is called and how failures read.

const readVoiceComplaint = vi.fn();
const takeAiQuota = vi.fn();
const aiPhotoEnabled = vi.fn();
const requireSociety = vi.fn();

vi.mock("@aangan/ai", () => ({
  classifyComplaintPhoto: vi.fn(),
  readVoiceComplaint: (...a: unknown[]) => readVoiceComplaint(...a),
  VOICE_MIME_TYPES: ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-m4a", "audio/aac"],
}));
vi.mock("@/lib/complaints", () => ({
  CATEGORY_KEYS: ["lift"],
  COMPLAINT_CATEGORIES: [{ key: "lift", label: "Lift" }],
  aiPhotoEnabled: () => aiPhotoEnabled(),
  takeAiQuota: (...a: unknown[]) => takeAiQuota(...a),
}));
vi.mock("@/lib/society", () => ({ requireSociety: () => requireSociety() }));
vi.mock("@/lib/i18n-server", () => ({ getT: async () => (k: string) => k }));
vi.mock("@/lib/outbox", () => ({ deliverNotifications: vi.fn() }));
vi.mock("@/lib/photos", () => ({ PhotoError: class extends Error {}, storeTicketPhoto: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("sharp", () => ({ default: vi.fn() }));

const note = (type = "audio/webm;codecs=opus", bytes = 100) => new File([new Uint8Array(bytes)], "note", { type });
async function run(file?: File) {
  const { classifyVoice } = await import("../app/(app)/complaints/new/actions");
  const f = new FormData();
  if (file) f.set("audio", file);
  return classifyVoice(f);
}
const heard = (over: Record<string, unknown> = {}) => ({
  isComplaint: true, transcript: "లిఫ్ట్ పని చేయడం లేదు", language: "te", category: "lift", title: "Lift not working", description: "The lift is not working.", confidence: 0.9, ...over,
});

const env = { ...process.env };
beforeEach(() => {
  vi.resetAllMocks();
  delete process.env.MOCK_AI;
  aiPhotoEnabled.mockReturnValue(true);
  takeAiQuota.mockResolvedValue(true);
  requireSociety.mockResolvedValue({ supabase: {}, society: { id: "soc-1" } });
});
afterEach(() => {
  process.env = { ...env };
});

describe("classifyVoice", () => {
  it("does nothing when AI is off or the person has no society", async () => {
    aiPhotoEnabled.mockReturnValue(false);
    expect(await run(note())).toEqual({ ok: false, reason: "unavailable" });
    aiPhotoEnabled.mockReturnValue(true);
    requireSociety.mockResolvedValue({ supabase: {}, society: null });
    expect(await run(note())).toEqual({ ok: false, reason: "unavailable" });
    expect(readVoiceComplaint).not.toHaveBeenCalled();
  });

  it("refuses a missing file, a non-audio file, and a note that is too long, without using the allowance", async () => {
    expect(await run()).toEqual({ ok: false, reason: "failed" });
    expect(await run(note("image/png"))).toEqual({ ok: false, reason: "failed" });
    expect(await run(note("audio/webm", 2_000_000))).toEqual({ ok: false, reason: "too_long" });
    expect(takeAiQuota).not.toHaveBeenCalled();
  });

  it("returns the canned note under MOCK_AI, with no model call and no allowance used", async () => {
    process.env.MOCK_AI = "true";
    const r = await run(note());
    expect(r).toMatchObject({ ok: true, language: "te", category: "lift" });
    expect(readVoiceComplaint).not.toHaveBeenCalled();
    expect(takeAiQuota).not.toHaveBeenCalled();
  });

  it("stops when today's allowance is used up", async () => {
    takeAiQuota.mockResolvedValue(false);
    expect(await run(note())).toEqual({ ok: false, reason: "unavailable" });
    expect(takeAiQuota).toHaveBeenCalledWith(expect.anything(), "soc-1", "complaint_voice");
    expect(readVoiceComplaint).not.toHaveBeenCalled();
  });

  it("sends the recording with its type minus codec parameters, and returns the suggestion", async () => {
    readVoiceComplaint.mockResolvedValue(heard());
    const r = await run(note("audio/webm;codecs=opus"));
    expect(readVoiceComplaint).toHaveBeenCalledWith(expect.objectContaining({ mimeType: "audio/webm" }));
    expect(r).toMatchObject({ ok: true, transcript: "లిఫ్ట్ పని చేయడం లేదు", title: "Lift not working" });
    expect(r).not.toHaveProperty("isComplaint");
  });

  it("says so when the model fails, hears no problem, or isn't sure", async () => {
    readVoiceComplaint.mockResolvedValue(null);
    expect(await run(note())).toEqual({ ok: false, reason: "failed" });
    readVoiceComplaint.mockResolvedValue(heard({ isComplaint: false }));
    expect(await run(note())).toEqual({ ok: false, reason: "no_complaint" });
    readVoiceComplaint.mockResolvedValue(heard({ confidence: 0.2 }));
    expect(await run(note())).toEqual({ ok: false, reason: "no_complaint" });
  });
});
