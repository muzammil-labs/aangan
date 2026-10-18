import { afterEach, describe, expect, it, vi } from "vitest";
import { withTimeout } from "../src/gemini";

describe("withTimeout", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves with the promise's value when it settles in time", async () => {
    await expect(withTimeout(Promise.resolve("ok"), 1000, "fast")).resolves.toBe("ok");
  });

  it("rejects with a labelled error when the promise is too slow", async () => {
    vi.useFakeTimers();
    const slow = new Promise((resolve) => setTimeout(resolve, 5000));
    const result = expect(withTimeout(slow, 100, "classify")).rejects.toThrow("classify timed out after 100ms");
    await vi.advanceTimersByTimeAsync(100);
    await result;
  });
});
