import type { Config } from "@react-router/dev/config"

import { emitSeoArtifacts } from "./src/build/emit-seo-artifacts"
import { finalizeStatic404 } from "./src/build/finalize-static-404"

export default {
  appDirectory: "src",
  ssr: false,
  prerender: ["/", "/docs", "/api/search.json", "/404"],
  async buildEnd({ reactRouterConfig }) {
    finalizeStatic404({ buildDirectory: reactRouterConfig.buildDirectory })
    await emitSeoArtifacts({ buildDirectory: reactRouterConfig.buildDirectory })
  },
} satisfies Config
