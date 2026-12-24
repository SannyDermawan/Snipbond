import { defineConfig } from "@playwright/test";

/**
 * Drives the real app against Stellar testnet and Circle's test API.
 * `npm run test:e2e` checks http://localhost:3000. Set BASE_URL to check another address.
 */
export default defineConfig({
  testDir: ".",
  outputDir: "../../out/e2e",
  timeout: 240_000,
  expect: { timeout: 45_000 },
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3000",
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    actionTimeout: 20_000,
  },
});
