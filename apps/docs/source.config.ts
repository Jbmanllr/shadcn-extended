import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins/rehype-code"
import { defineConfig } from "fumadocs-mdx/config"

import { rehypeHeadingAliases } from "./src/build/rehype-heading-aliases.ts"
import { remarkExpandMdx } from "./src/build/remark-expand-mdx.ts"
import { transformerCodeFolds } from "./src/build/shiki-fold-transformer.ts"
import { createFilteredRemarkAutoTypeTable } from "./src/lib/filtered-type-table.ts"
import { SHARED_SHIKI_THEMES } from "./src/lib/shiki-highlight.ts"

export default defineConfig({
  mdxOptions: {
    remarkCodeTabOptions: {
      parseMdx: true,
    },
    rehypeCodeOptions: {
      themes: SHARED_SHIKI_THEMES,
      transformers: [
        ...(rehypeCodeDefaultOptions.transformers ?? []),
        transformerCodeFolds(),
      ],
    },
    remarkPlugins: [
      () => createFilteredRemarkAutoTypeTable(),
      () => remarkExpandMdx(),
    ],
    rehypePlugins: (defaultPlugins) => [
      ...defaultPlugins,
      () => rehypeHeadingAliases(),
    ],
  },
})
