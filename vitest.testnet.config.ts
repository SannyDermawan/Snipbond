import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };
/** Talks to Stellar testnet and Circle's test API. Run with `npm run test:testnet`. */
export default defineConfig({
  resolve: { alias },
  test: { include: ["tests/testnet/**/*.test.ts"], testTimeout: 180_000, hookTimeout: 240_000 },
});
