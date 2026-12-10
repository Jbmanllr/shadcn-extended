import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

import { registryAliasPlugin } from "./scripts/lib/vite-aliases.mjs"

const BROWSER_OPTIMIZE_DEPS = [
  "@base-ui/react/accordion",
  "@base-ui/react/alert-dialog",
  "@base-ui/react/autocomplete",
  "@base-ui/react/button",
  "@base-ui/react/checkbox",
  "@base-ui/react/combobox",
  "@base-ui/react/context-menu",
  "@base-ui/react/dialog",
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
  "date-fns/addDays",
  "date-fns/addMonths",
  "date-fns/format",
  "date-fns/isSameMonth",
  "date-fns/startOfDay",
  "date-fns/startOfMonth",
  "date-fns/subDays",
  "date-fns/subMonths",
  "lucide-react",
  "react-day-picker",
  "react-day-picker/locale",
]

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [registryAliasPlugin(), react()],
        test: {
          name: "unit",
          environment: "node",
          isolate: false,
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
            "tests/components/overlays/**/*-webkit.test.{ts,tsx}",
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
