import path from "node:path"

import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig, defineProject } from "vitest/config"

import { registryAliasPlugin } from "../../scripts/lib/vite-aliases.mjs"

const REPO_ROOT = path.resolve(import.meta.dirname, "../..")
const BROWSER_SETUP_FILE = path.resolve(
  import.meta.dirname,
  "../../tests/setup/browser.ts",
)

const SPIKE_BROWSER_OPTIMIZE_DEPS = [
  "cn",
  "react-dom/client",
  "react-dom/server",
  "vitest-browser-react",
]

function spikeBrowserProject(browser: "chromium" | "webkit") {
  return defineProject({
    root: REPO_ROOT,
    plugins: [registryAliasPlugin(), react(), tailwindcss()],
    optimizeDeps: { include: SPIKE_BROWSER_OPTIMIZE_DEPS },
    test: {
      name: browser === "chromium" ? "spike-chromium" : "spike-webkit",
      fileParallelism: false,
      include: [
        "research/grid-live-breakpoints-450/tests/browser/**/*.test.{ts,tsx}",
      ],
      setupFiles: [BROWSER_SETUP_FILE],
      browser: {
        enabled: true,
        headless: true,
        provider: playwright(),
        instances: [{ browser }],
      },
    },
  })
}

export default defineConfig({
  root: REPO_ROOT,
  test: {
    projects: [
      defineProject({
        root: REPO_ROOT,
        plugins: [registryAliasPlugin(), react()],
        test: {
          name: "spike-unit",
          environment: "node",
          isolate: false,
          maxWorkers: 4,
          restoreMocks: true,
          include: [
            "research/grid-live-breakpoints-450/tests/unit/**/*.test.{ts,tsx}",
          ],
        },
      }),
      spikeBrowserProject("chromium"),
      spikeBrowserProject("webkit"),
    ],
  },
})
