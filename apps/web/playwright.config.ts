import { defineConfig, devices } from "@playwright/test";

// End-to-end tests against the production build (`npm run build` first): `npm run e2e -w @aangan/web`.
// Files end in .e2e.ts so vitest doesn't pick them up.
const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  // Signed-in journeys need the demo society; they have their own config (playwright.journeys.config.ts).
  testIgnore: "**/journeys/**",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  // Phones are the main device; desktop keeps the committee side covered.
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { MOCK_AI: "true" },
  },
});
