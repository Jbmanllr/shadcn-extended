import type { Config } from "@react-router/dev/config"

import { CATALOG_COMPONENTS } from "./src/.generated/catalog"
import { getDocsPrerenderPaths } from "./src/build/docs-routes"
import { emitLlmsArtifacts } from "./src/build/emit-llms"
import { emitSeoArtifacts } from "./src/build/emit-seo-artifacts"
import { finalizeStatic404 } from "./src/build/finalize-static-404"
import { FAMILY_ORDER } from "./src/families/taxonomy"

const FAMILY_ROUTES = FAMILY_ORDER.map((family) => `/families/${family}`)

const PREVIEW_ROUTES = CATALOG_COMPONENTS.map(
  (component) => `/preview/${component.demoName}`,
)

export default {
  appDirectory: "src",
  ssr: false,
  prerender: [
    "/",
    "/components",
    "/families",
    ...FAMILY_ROUTES,
    "/playgrounds",
    "/playgrounds/navbar",
    "/playgrounds/time-pickers",
    "/playgrounds/faceted-filter",
    "/playgrounds/resolution-cascade",
    ...getDocsPrerenderPaths(),
    "/api/search.json",
    "/404",
    "/preview/landing-hero",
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
