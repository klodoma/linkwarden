import { defineConfig, devices } from "@playwright/test";

// Needs a prototype running at PROTO_URL (see README.md), and no database
export default defineConfig({
  testDir: "./e2e",
  outputDir: "../test-results/proto",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  // The app is large, and CI and shared hosts are slow
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 900 },
    baseURL: process.env.PROTO_URL || "http://127.0.0.1:3000",
    launchOptions: {
      executablePath: process.env.PROTO_BROWSER || undefined,
    },
  },
});
