import { defineConfig } from "fumadocs-mdx/config"

import { remarkExpandMdx } from "./src/build/remark-expand-mdx.ts"
import { createFilteredRemarkAutoTypeTable } from "./src/lib/filtered-type-table.ts"
import { SHARED_SHIKI_THEMES } from "./src/lib/shiki-highlight.ts"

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
