import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };
export default defineConfig({ resolve: { alias }, test: { include: ["tests/unit/**/*.test.ts"] } });
