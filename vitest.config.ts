import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

import { registryAliasPlugin } from "./scripts/lib/vite-aliases.mjs"

import { overflowReporter } from "./tests/setup/overflow-reporter.ts"

const BROWSER_OPTIMIZE_DEPS = [
  "@base-ui/react",
  "@base-ui/react/accordion",
  "@base-ui/react/alert-dialog",
  "@base-ui/react/autocomplete",
  "@base-ui/react/button",
  "@base-ui/react/checkbox",
  "@base-ui/react/combobox",
  "@base-ui/react/context-menu",
  "@base-ui/react/dialog",
  "@base-ui/react/direction-provider",
  "@base-ui/react/drawer",
  "@base-ui/react/field",
  "@base-ui/react/input",
  "@base-ui/react/menu",
  "@base-ui/react/menubar",
  "@base-ui/react/merge-props",
  "@base-ui/react/navigation-menu",
  "@base-ui/react/popover",
  "@base-ui/react/preview-card",
  "@base-ui/react/select",
  "@base-ui/react/separator",
  "@base-ui/react/slider",
  "@base-ui/react/switch",
  "@base-ui/react/tabs",
  "@base-ui/react/toggle",
  "@base-ui/react/toggle-group",
  "@base-ui/react/toolbar",
  "@base-ui/react/tooltip",
  "@base-ui/react/use-render",
  "axe-core",
  "class-variance-authority",
  "cn",
  "lucide-react",
  "@internationalized/date",
  "vitest-browser-react",
  "@tanstack/react-virtual",
  "react-aria-components/Calendar",
  "react-aria-components/RangeCalendar",
  "react-aria-components/DateField",
  "react-aria-components/TimeField",
  "react-aria-components/I18nProvider",
  "react-aria-components/ListBox",
  "react-day-picker",
  "react-day-picker/locale",
  "react-router",
]

export default defineConfig({
  test: {
    reporters: ["default", overflowReporter()],
    projects: [
      {
        plugins: [registryAliasPlugin(), react()],
        test: {
          name: "unit",
          environment: "node",
          isolate: false,
          maxWorkers: 4,
          restoreMocks: true,
          include: ["tests/unit/**/*.test.{ts,tsx}"],
        },
      },
      {
        plugins: [registryAliasPlugin(), react(), tailwindcss()],
        optimizeDeps: {
          include: BROWSER_OPTIMIZE_DEPS,
        },
        test: {
          name: "browser",
          fileParallelism: false,
          include: ["tests/components/**/*.test.{ts,tsx}"],
          setupFiles: ["./tests/setup/browser.ts"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }],
          },
        },
      },
      {
        plugins: [registryAliasPlugin(), react(), tailwindcss()],
        optimizeDeps: {
          include: BROWSER_OPTIMIZE_DEPS,
        },
        test: {
          name: "browser-webkit",
          fileParallelism: false,
          include: [
            "tests/components/foundation/**/*-webkit.test.{ts,tsx}",
            "tests/components/layout/**/*.test.{ts,tsx}",
            "tests/components/overlays/**/*-webkit.test.{ts,tsx}",
            "tests/components/navigation/**/*overflow-measurement*.test.{ts,tsx}",
            "tests/components/navigation/navbar/navbar-*.test.{ts,tsx}",
            "tests/components/pickers/**/*-webkit.test.{ts,tsx}",
          ],
          setupFiles: ["./tests/setup/browser.ts"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "webkit" }],
          },
        },
      },
    ],
  },
})
