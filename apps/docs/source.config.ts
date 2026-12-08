import { defineConfig } from "fumadocs-mdx/config"

// Phase 1 MDX global config; collection macros in `src/lib/source.ts` filter
// `../../docs/components` strictly to `files: ["**/*.mdx"]` so unmigrated
// `docs/components/*.md` files without YAML frontmatter are skipped cleanly.
export const PHASE_1_MDX_FILES_FILTER = ["**/*.mdx"] as const

export default defineConfig()
