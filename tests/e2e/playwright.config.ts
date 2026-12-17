import { defineConfig, devices } from "@playwright/test";
import { BASE_URL, RESULTS_DIR } from "./support/env.js";

/**
 * Browser acceptance suite. Runs against the real Docker Compose stack from a
 * runner attached to the Compose network (see docs/adr/0001 and
 * `docker compose run e2e`). Nothing in the main journey is mocked.
 */
export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts$/,
  outputDir: `${RESULTS_DIR}/artifacts`,
  globalSetup: "./global-setup.ts",
  // One account journey feeds the later checks; keep it deterministic.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // slowMo in recording mode stretches each test.
  timeout: process.env.E2E_RECORD && !process.env.CI ? 180_000 : 60_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: `${RESULTS_DIR}/report`, open: "never" }],
    ["json", { outputFile: `${RESULTS_DIR}/results.json` }],
  ],
  use: {
    baseURL: BASE_URL,
    // Traces record full network traffic (bearer tokens, playback tokens,
    // presigned storage URLs). Never produce them in CI, where results are
    // uploaded as a public artifact; keep them for local debugging.
    trace: process.env.CI ? "off" : "retain-on-failure",
    screenshot: "only-on-failure",
    // E2E_RECORD=1 records each test for the portfolio walkthrough. Never set it in
    // CI: a video cannot be scanned for tokens, so it must be reviewed by a person.
    video:
      process.env.E2E_RECORD && !process.env.CI
        ? { mode: "on", size: { width: 1280, height: 720 } }
        : "off",
    launchOptions:
      process.env.E2E_RECORD && !process.env.CI ? { slowMo: 250 } : {},
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
