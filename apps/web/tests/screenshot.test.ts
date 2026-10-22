import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// readScreenshot (app/(app)/dues/actions.ts): reads a UPI payment screenshot for the payment form. The model, the
// quota, the image library and the database are replaced, so these prove the rules around the model: when it is
// called, what happens when it fails, and that the payee check is decided in code from the society's saved UPI ID.

const readPaymentScreenshot = vi.fn();
const takeAiQuota = vi.fn();
const aiPhotoEnabled = vi.fn();
const societyRow = { name: "Lakeview Residency", upi_id: "lakeview@okaxis", upi_payee_name: "Lakeview Residency Welfare Association" };
const requireSociety = vi.fn();

vi.mock("@aangan/ai", () => ({ readPaymentScreenshot: (...a: unknown[]) => readPaymentScreenshot(...a) }));
vi.mock("@/lib/complaints", () => ({ aiBudgetMs: () => undefined, aiPhotoEnabled: () => aiPhotoEnabled(), takeAiQuota: (...a: unknown[]) => takeAiQuota(...a) }));
vi.mock("@/lib/society", () => ({ requireSociety: () => requireSociety() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("sharp", () => ({
  default: () => {
    const chain = { rotate: () => chain, resize: () => chain, jpeg: () => chain, toBuffer: async () => Buffer.from("jpeg-bytes") };
    return chain;
  },
}));

const image = (type = "image/png", bytes = 100) => new File([new Uint8Array(bytes)], "shot.png", { type });
const form = (file?: File) => {
  const f = new FormData();
  if (file) f.set("photo", file);
  return f;
};
const reading = (over: Record<string, unknown> = {}) => ({
  isPayment: true, utr: "432112345678", amountPaise: 275000, date: "2026-10-19",
  payeeVpa: "lakeview@okaxis", payeeName: "LAKEVIEW RESIDENCY WELFARE ASSOCIATION", status: "success", confidence: 0.9, ...over,
});

const env = { ...process.env };
beforeEach(() => {
  vi.resetAllMocks();
  delete process.env.MOCK_AI;
  aiPhotoEnabled.mockReturnValue(true);
  takeAiQuota.mockResolvedValue(true);
  requireSociety.mockResolvedValue({
    supabase: { from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: societyRow }) }) }) }) },
    society: { id: "soc-1", name: "Lakeview Residency" },
  });
});
afterEach(() => {
  process.env = { ...env };
});

async function run(file?: File) {
  const { readScreenshot } = await import("../app/(app)/dues/actions");
  return readScreenshot(form(file));
}

describe("readScreenshot", () => {
  it("does nothing when AI is off, so the form stays the plain typing form", async () => {
    aiPhotoEnabled.mockReturnValue(false);
    expect(await run(image())).toEqual({ ok: false, reason: "off" });
    expect(takeAiQuota).not.toHaveBeenCalled();
    expect(readPaymentScreenshot).not.toHaveBeenCalled();
  });

  it("does nothing for someone who isn't in a society", async () => {
    requireSociety.mockResolvedValue({ supabase: {}, society: null });
    expect(await run(image())).toEqual({ ok: false, reason: "off" });
  });

  it("refuses files that aren't pictures, empty files and huge ones before spending any allowance", async () => {
    expect(await run()).toEqual({ ok: false, reason: "unreadable" });
    expect(await run(image("application/pdf"))).toEqual({ ok: false, reason: "unreadable" });
    expect(await run(image("image/png", 0))).toEqual({ ok: false, reason: "unreadable" });
    expect(await run(image("image/png", 9 * 1024 * 1024))).toEqual({ ok: false, reason: "unreadable" });
    expect(takeAiQuota).not.toHaveBeenCalled();
  });

  it("stops at the daily allowance without calling the model", async () => {
    takeAiQuota.mockResolvedValue(false);
    expect(await run(image())).toEqual({ ok: false, reason: "limit" });
    expect(takeAiQuota).toHaveBeenCalledWith(expect.anything(), "soc-1", "payment_screenshot");
    expect(readPaymentScreenshot).not.toHaveBeenCalled();
  });

  it("sends the model only the re-encoded picture and today's date", async () => {
    readPaymentScreenshot.mockResolvedValue(reading());
    await run(image());
    const arg = readPaymentScreenshot.mock.calls[0]![0] as { jpegBase64: string; today: string };
    expect(arg.jpegBase64).toBe(Buffer.from("jpeg-bytes").toString("base64"));
    expect(arg.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("fills the details and confirms the payee when the UPI ID is the society's", async () => {
    readPaymentScreenshot.mockResolvedValue(reading());
    expect(await run(image())).toEqual({
      ok: true, utr: "432112345678", amount: "2750.00", date: "2026-10-19", status: "success",
      payee: { vpa: "lakeview@okaxis", name: "LAKEVIEW RESIDENCY WELFARE ASSOCIATION" }, check: "match", society: "Lakeview Residency",
    });
  });

  it("warns when the UPI ID is someone else's, whatever name the screenshot shows", async () => {
    readPaymentScreenshot.mockResolvedValue(reading({ payeeVpa: "ravi.k@ybl", payeeName: "LAKEVIEW RESIDENCY" }));
    const r = await run(image());
    expect(r).toMatchObject({ ok: true, check: "mismatch", payee: { vpa: "ravi.k@ybl" } });
  });

  it("says it couldn't confirm when no UPI ID is shown and the name doesn't match", async () => {
    readPaymentScreenshot.mockResolvedValue(reading({ payeeVpa: null, payeeName: "SREE HARI ENTERPRISES" }));
    expect(await run(image())).toMatchObject({ ok: true, check: "unclear" });
  });

  it("passes on what couldn't be read as empty fields, never a guess", async () => {
    readPaymentScreenshot.mockResolvedValue(reading({ utr: null, amountPaise: null, date: null, status: null }));
    expect(await run(image())).toMatchObject({ ok: true, utr: "", amount: "", date: "", status: null });
  });

  it("passes on a failed or pending status so the form can warn", async () => {
    readPaymentScreenshot.mockResolvedValue(reading({ status: "failed" }));
    expect(await run(image())).toMatchObject({ ok: true, status: "failed" });
  });

  it("says so when the picture isn't a payment, and when the model gives no answer", async () => {
    readPaymentScreenshot.mockResolvedValue(reading({ isPayment: false }));
    expect(await run(image())).toEqual({ ok: false, reason: "not_payment" });
    readPaymentScreenshot.mockResolvedValue(null);
    expect(await run(image())).toEqual({ ok: false, reason: "unreadable" });
  });

  it("in test mode answers with a canned reading and neither spends allowance nor calls the model", async () => {
    process.env.MOCK_AI = "true";
    const r = await run(image());
    expect(r).toMatchObject({ ok: true, utr: "432112345678", check: "match" });
    expect(takeAiQuota).not.toHaveBeenCalled();
    expect(readPaymentScreenshot).not.toHaveBeenCalled();
  });
});
