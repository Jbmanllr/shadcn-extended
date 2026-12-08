import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/browser/**/*.spec.ts"],
    fileParallelism: false,
    testTimeout: 45_000,
    hookTimeout: 45_000,
  },
})
