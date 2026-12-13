import { reactRouter } from "@react-router/dev/vite"
import tailwindcss from "@tailwindcss/vite"
import mdx from "fumadocs-mdx/vite"
import { defineConfig } from "vite"

import {
  registryAliasPlugin,
  ROLLDOWN_CODE_SPLITTING_GROUPS,
} from "../../scripts/lib/vite-aliases.mjs"
import * as sourceConfig from "./source.config.ts"
import { devLlmsMiddleware } from "./src/build/dev-llms-middleware.ts"
import { devSeoMiddleware } from "./src/build/dev-seo-middleware.ts"
import { resolveSiteConfig } from "./src/lib/site-config.ts"

const siteConfig = resolveSiteConfig()

export default defineConfig({
  plugins: [
    registryAliasPlugin(),
    mdx(sourceConfig),
    tailwindcss(),
    devLlmsMiddleware(),
    devSeoMiddleware(),
    reactRouter(),
  ],
  define: {
    "import.meta.env.SITE_ENV": JSON.stringify(siteConfig.siteEnv),
    "import.meta.env.SITE_URL": JSON.stringify(siteConfig.siteUrl),
    "import.meta.env.REGISTRY_ORIGIN": JSON.stringify(
      siteConfig.registryOrigin,
    ),
    "import.meta.env.REGISTRY_CLI_ADDRESSING": JSON.stringify(
      siteConfig.registryCliAddressing,
    ),
    "import.meta.env.REGISTRY_DEP_PREFIX": JSON.stringify(
      siteConfig.registryDepPrefix,
    ),
  },
  resolve: {
    dedupe: ["react", "fumadocs-core"],
    tsconfigPaths: true,
    external: ["typescript"],
  },
  environments: {
    client: {
      // Scan lazy route and preview imports before the first navigation.
      optimizeDeps: {
        entries: ["src/root.tsx", "src/routes/*.tsx"],
        // Vite omits entries from its cache key. Include the sidebar and MDX
        // imports explicitly so a restart replaces partial dependency caches.
        include: ["@base-ui/react/select", "@base-ui/react/tabs"],
      },
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: [...ROLLDOWN_CODE_SPLITTING_GROUPS],
            },
          },
        },
      },
    },
  },
})
