import type { Config } from "@react-router/dev/config"

import { standalonePreviews } from "./src/lib/catalog/preview-demos"
import { recipes } from "./src/lib/catalog/recipes"
import { CATALOG_COMPONENTS } from "./src/.generated/catalog"
import { getPublicPrerenderRoutes } from "./src/build/docs-routes"
import { finalizeStatic404 } from "./src/build/finalize-static-404"
import { llmsArtifacts } from "./src/build/llms-artifacts"
import { seoArtifacts } from "./src/build/seo-artifacts"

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
    ...Object.values(standalonePreviews).map((demo) => `/preview/${demo}`),
    ...recipes.map((recipe) => `/preview/${recipe.slug}`),
    ...PREVIEW_ROUTES,
  ],
  async buildEnd({ reactRouterConfig }) {
    finalizeStatic404({ buildDirectory: reactRouterConfig.buildDirectory })
    await llmsArtifacts.emitStatic({
      buildDirectory: reactRouterConfig.buildDirectory,
    })
    await seoArtifacts.emitStatic({
      buildDirectory: reactRouterConfig.buildDirectory,
    })
  },
} satisfies Config
