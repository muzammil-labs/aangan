import { describe, expect, it } from "vitest";
import { absoluteUrl, appHost, appUrl, emailFrom } from "../src/url";

describe("appUrl", () => {
  it("prefers APP_URL over everything else", () => {
    expect(appUrl({ APP_URL: "https://aangan.in", VERCEL_URL: "aangan-git-x.vercel.app" })).toBe("https://aangan.in");
  });

  it("uses the host's production URL when no domain is set", () => {
    expect(appUrl({ VERCEL_PROJECT_PRODUCTION_URL: "aangan.vercel.app" })).toBe("https://aangan.vercel.app");
  });

  it("falls back to the deployment URL, then localhost", () => {
    expect(appUrl({ VERCEL_URL: "aangan-abc123.vercel.app" })).toBe("https://aangan-abc123.vercel.app");
    expect(appUrl({})).toBe("http://localhost:3000");
  });

  it("adds https and strips trailing slashes", () => {
    expect(appUrl({ APP_URL: "aangan.in/" })).toBe("https://aangan.in");
    expect(appUrl({ APP_URL: "http://localhost:4000//" })).toBe("http://localhost:4000");
  });
});

describe("absoluteUrl / appHost / emailFrom", () => {
  const env = { APP_URL: "https://aangan.in" };

  it("joins paths with exactly one slash", () => {
    expect(absoluteUrl("/join/abc", env)).toBe("https://aangan.in/join/abc");
    expect(absoluteUrl("join/abc", env)).toBe("https://aangan.in/join/abc");
  });

  it("returns the host", () => {
    expect(appHost(env)).toBe("aangan.in");
  });

  it("uses EMAIL_FROM when set, else Resend's test sender", () => {
    expect(emailFrom({ EMAIL_FROM: "Aangan <hello@aangan.in>" })).toBe("Aangan <hello@aangan.in>");
    expect(emailFrom({})).toBe("Aangan <onboarding@resend.dev>");
  });
});
