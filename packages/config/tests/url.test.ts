import { describe, expect, it } from "vitest";
import { absoluteUrl, appHost, appUrl, emailFrom, salesContact, siteOrigin } from "../src/url";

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

describe("appUrl on Netlify", () => {
  it("uses Netlify's site URL, then the deploy URL, but APP_URL wins", () => {
    expect(appUrl({ URL: "https://aangan.netlify.app", DEPLOY_PRIME_URL: "https://deploy-preview-3--aangan.netlify.app" })).toBe("https://aangan.netlify.app");
    expect(appUrl({ DEPLOY_PRIME_URL: "https://deploy-preview-3--aangan.netlify.app" })).toBe("https://deploy-preview-3--aangan.netlify.app");
    expect(appUrl({ APP_URL: "https://aangan.in", URL: "https://aangan.netlify.app" })).toBe("https://aangan.in");
  });
});

describe("salesContact", () => {
  it("prefers WhatsApp, then email, else nothing", () => {
    expect(salesContact({ SALES_WHATSAPP: "+91 98765 43210", SALES_EMAIL: "a@b.in" })!.href).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);
    expect(salesContact({ SALES_EMAIL: "hello@aangan.in" })!.href).toMatch(/^mailto:hello@aangan\.in\?subject=/);
    expect(salesContact({ SALES_EMAIL: "not-an-email", SALES_WHATSAPP: "123" })).toBeNull();
    expect(salesContact({})).toBeNull();
  });
});

describe("siteOrigin", () => {
  it("uses APP_URL's origin even when the request arrives on an internal host", () => {
    expect(siteOrigin("https://main--aangan-society.netlify.app", { APP_URL: "https://aangan-society.netlify.app/" })).toBe("https://aangan-society.netlify.app");
    expect(siteOrigin("http://localhost:3000", { APP_URL: "aangan.in" })).toBe("https://aangan.in");
  });
  it("falls back to the request's own origin when APP_URL isn't set (local development)", () => {
    expect(siteOrigin("http://localhost:3000", {})).toBe("http://localhost:3000");
  });
});
