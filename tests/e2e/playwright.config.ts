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
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: `${RESULTS_DIR}/report`, open: "never" }],
    ["json", { outputFile: `${RESULTS_DIR}/results.json` }],
  ],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
