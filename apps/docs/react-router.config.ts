import type { Config } from "@react-router/dev/config"

import { CATALOG_COMPONENTS } from "./src/.generated/catalog"
import { emitSeoArtifacts } from "./src/build/emit-seo-artifacts"
import { finalizeStatic404 } from "./src/build/finalize-static-404"

const PREVIEW_ROUTES = CATALOG_COMPONENTS.map(
  (component) => `/preview/${component.demoName}`,
)

export default {
  appDirectory: "src",
  ssr: false,
  prerender: [
    "/",
    "/components",
    "/docs",
    "/api/search.json",
    "/404",
    "/preview/landing-hero",
    ...PREVIEW_ROUTES,
  ],
  async buildEnd({ reactRouterConfig }) {
    finalizeStatic404({ buildDirectory: reactRouterConfig.buildDirectory })
    await emitSeoArtifacts({ buildDirectory: reactRouterConfig.buildDirectory })
  },
} satisfies Config
