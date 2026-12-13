import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

import { registryAliasPlugin } from "../../scripts/lib/vite-aliases.mjs"

export default defineConfig({
  plugins: [registryAliasPlugin(), react()],
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.{ts,tsx}"],
  },
})
