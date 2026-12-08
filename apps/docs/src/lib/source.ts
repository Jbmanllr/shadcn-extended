import { loader } from "fumadocs-core/source"
import { defineDocs } from "fumadocs-mdx/macro"

// Filter strictly to `.mdx` during Phase 1 so unmigrated `docs/components/*.md`
// files lacking YAML frontmatter do not break fumadocs-mdx compilation.
export const components = defineDocs({
  dir: "../../docs/components",
  docs: {
    files: ["**/*.mdx"],
  },
})

export const source = loader({
  baseUrl: "/docs",
  source: components.toFumadocsSource(),
})
