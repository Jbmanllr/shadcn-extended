import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

import { registryAliasPlugin } from "./vite.config.ts"

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [registryAliasPlugin(), react()],
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/unit/**/*.test.{ts,tsx}"],
        },
      },
      {
        plugins: [registryAliasPlugin(), react(), tailwindcss()],
        optimizeDeps: {
          include: [
            "@base-ui/react/autocomplete",
            "@base-ui/react/button",
            "@base-ui/react/combobox",
            "@base-ui/react/context-menu",
            "@base-ui/react/dialog",
            "@base-ui/react/drawer",
            "@base-ui/react/field",
            "@base-ui/react/input",
            "@base-ui/react/menu",
            "@base-ui/react/merge-props",
            "@base-ui/react/popover",
            "@base-ui/react/select",
            "@base-ui/react/separator",
            "@base-ui/react/use-render",
            "axe-core",
            "date-fns/addDays",
            "date-fns/isSameMonth",
            "date-fns/startOfDay",
            "date-fns/startOfMonth",
            "date-fns/subDays",
            "date-fns/subMonths",
            "react-day-picker",
          ],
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
    ],
  },
})
