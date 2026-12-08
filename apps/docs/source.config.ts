import { defineConfig } from "fumadocs-mdx/config"

import { remarkExpandMdx } from "./src/build/remark-expand-mdx.ts"
import {
  createFilteredRemarkAutoTypeTable,
  SHARED_SHIKI_THEMES,
} from "./src/lib/filtered-type-table.ts"

// Phase 1 MDX global config; collection macros in `src/lib/source.ts` filter
// `../../docs/{components,guides,packages}` strictly to `files: ["**/*.mdx"]`
// so unmigrated `docs/components/*.md` files without YAML frontmatter are skipped cleanly.
export const PHASE_1_MDX_FILES_FILTER = ["**/*.mdx"] as const

export default defineConfig({
  mdxOptions: {
    remarkCodeTabOptions: {
      parseMdx: true,
    },
    rehypeCodeOptions: {
      themes: SHARED_SHIKI_THEMES,
    },
    remarkPlugins: [
      () => createFilteredRemarkAutoTypeTable(),
      () => remarkExpandMdx(),
    ],
  },
})
