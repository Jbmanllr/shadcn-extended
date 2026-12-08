import { defineConfig } from "fumadocs-mdx/config"

import { remarkExpandMdx } from "./src/build/remark-expand-mdx.ts"
import {
  createFilteredRemarkAutoTypeTable,
  SHARED_SHIKI_THEMES,
} from "./src/lib/filtered-type-table.ts"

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
