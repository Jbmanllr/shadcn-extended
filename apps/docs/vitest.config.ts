import path from "node:path"
import { fileURLToPath } from "node:url"

import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

import { registryAliasPlugin } from "../../scripts/lib/vite-aliases.mjs"

const docsDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [
    registryAliasPlugin({
      prependDirectories: {
        "@/components/ui/": [path.resolve(docsDir, "src/styled-ui")],
      },
    }),
    react(),
  ],
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.{ts,tsx}"],
  },
})
