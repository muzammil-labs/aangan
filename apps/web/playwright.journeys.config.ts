import { defineConfig, devices } from "@playwright/test";

// Signed-in journeys against the demo society (docs/board-review.md §12.3; skill: aangan-journey-test).
// `npm run test:journeys -w @aangan/web` starts (or reuses) the dev server on :3000 with MOCK_AI on.
// Needs apps/web/.env.local pointing at a database seeded with scripts/seed-demo.mjs; skips cleanly without one.
export default defineConfig({
  testDir: "./e2e/journeys",
  testMatch: "**/*.e2e.ts",
  // Journeys share one demo society; one at a time keeps them from stepping on each other.
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "npx next dev -p 3000",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 180_000,
    env: { MOCK_AI: "true" },
  },
});
