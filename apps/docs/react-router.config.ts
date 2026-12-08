import type { Config } from "@react-router/dev/config"

import { finalizeStatic404 } from "./src/build/finalize-static-404"

export default {
  appDirectory: "src",
  ssr: false,
  prerender: ["/", "/docs", "/api/search.json", "/404"],
  buildEnd({ reactRouterConfig }) {
    finalizeStatic404({ buildDirectory: reactRouterConfig.buildDirectory })
  },
} satisfies Config
