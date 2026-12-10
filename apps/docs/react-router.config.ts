import type { Config } from "@react-router/dev/config"

import { CATALOG_COMPONENTS } from "./src/.generated/catalog"
import { getPublicPrerenderRoutes } from "./src/build/docs-routes"
import { emitLlmsArtifacts } from "./src/build/emit-llms"
import { emitSeoArtifacts } from "./src/build/emit-seo-artifacts"
import { finalizeStatic404 } from "./src/build/finalize-static-404"

const PREVIEW_ROUTES = CATALOG_COMPONENTS.map(
  (component) => `/preview/${component.demoName}`,
)

export default {
  appDirectory: "src",
  ssr: false,
  prerender: [
    ...getPublicPrerenderRoutes(),
    "/api/search.json",
    "/404",
    "/preview/landing-hero",
    "/preview/adaptive-builder",
    ...PREVIEW_ROUTES,
  ],
  async buildEnd({ reactRouterConfig }) {
    finalizeStatic404({ buildDirectory: reactRouterConfig.buildDirectory })
    await emitLlmsArtifacts({
      buildDirectory: reactRouterConfig.buildDirectory,
    })
    await emitSeoArtifacts({ buildDirectory: reactRouterConfig.buildDirectory })
  },
} satisfies Config
