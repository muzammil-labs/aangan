import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders, supabaseOrigin } from "../lib/security-headers";

const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

describe("supabaseOrigin", () => {
  it("uses the project origin and falls back to the wildcard", () => {
    expect(supabaseOrigin("https://abc.supabase.co/")).toBe("https://abc.supabase.co");
    expect(supabaseOrigin(undefined)).toBe("https://*.supabase.co");
    expect(supabaseOrigin("not a url")).toBe("https://*.supabase.co");
  });
});

describe("contentSecurityPolicy", () => {
  const prod = contentSecurityPolicy({ supabaseUrl: "https://abc.supabase.co", dev: false });

  it("blocks framing, plugins and foreign base URLs", () => {
    expect(directive(prod, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(prod, "object-src")).toBe("object-src 'none'");
    expect(directive(prod, "base-uri")).toBe("base-uri 'self'");
  });

  it("allows only our own scripts, with eval only in development", () => {
    expect(directive(prod, "script-src")).toBe("script-src 'self' 'unsafe-inline'");
    expect(directive(contentSecurityPolicy({ dev: true }), "script-src")).toContain("'unsafe-eval'");
  });

  it("lets the browser reach Supabase and post the Google sign-in form", () => {
    expect(directive(prod, "connect-src")).toContain("https://abc.supabase.co");
    expect(directive(prod, "connect-src")).toContain("wss://abc.supabase.co");
    expect(directive(prod, "img-src")).toContain("https://abc.supabase.co");
    expect(directive(prod, "form-action")).toContain("https://accounts.google.com");
  });

  it("loads nothing from third-party hosts besides Supabase and Google sign-in", () => {
    const hosts = prod.match(/https:\/\/[^\s;]+/g) ?? [];
    expect([...new Set(hosts)].sort()).toEqual(["https://abc.supabase.co", "https://accounts.google.com"]);
  });

  it("upgrades insecure requests in production only", () => {
    expect(prod).toContain("upgrade-insecure-requests");
    expect(contentSecurityPolicy({ dev: true })).not.toContain("upgrade-insecure-requests");
  });
});

describe("securityHeaders", () => {
  it("sends HSTS only in production", () => {
    const keys = (dev: boolean) => securityHeaders({ dev }).map((h) => h.key);
    expect(keys(false)).toContain("Strict-Transport-Security");
    expect(keys(true)).not.toContain("Strict-Transport-Security");
    expect(keys(false)).toEqual(expect.arrayContaining(["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]));
  });

  it("lets our own pages use the camera and microphone (photo and voice complaints), never location", () => {
    const policy = securityHeaders({ dev: false }).find((h) => h.key === "Permissions-Policy")!.value;
    expect(policy).toContain("camera=(self)");
    expect(policy).toContain("microphone=(self)");
    expect(policy).toContain("geolocation=()");
  });
});
