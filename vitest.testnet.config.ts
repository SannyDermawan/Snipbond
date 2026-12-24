import { defineConfig } from "vitest/config";
/** Talks to Stellar testnet and Circle's test API. Run with `npm run test:testnet`. */
export default defineConfig({
  test: { include: ["tests/testnet/**/*.test.ts"], testTimeout: 240_000, hookTimeout: 120_000, fileParallelism: false },
});
