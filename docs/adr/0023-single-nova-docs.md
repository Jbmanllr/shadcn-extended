# ADR-0023: Use the same Nova primitives in the docs and tests

**Accepted on 2026-12-13.** Supersedes the live style previews, mirrored components and style synchronization in [ADR-0016](0016-static-docs-site-and-multi-style-preview.md). The static site, MDX pipeline and registry hosting decisions still apply.

## One set of stock primitives

The docs site uses the `base-nova` style selected in the root `components.json`. Its previous style selector required a second copy of every stock component, generated stylesheets and a separate loading path for previews. That made it possible for the showcase and the tested components to diverge.

Resolve `@/components/ui/*` directly to the CLI output in `src/components/ui/` for the docs, catalog, playgrounds, preview frames and tests. Update the stock files with the pinned shadcn CLI. The catalog thumbnails stay inert and use static Tailwind utilities with semantic colors.

The site has no runtime style selection. Keep the light, dark and system theme choices, text direction, package manager preference, bookmarks and simulated input. Changing the theme preserves an open overlay and its **Staged Draft**.

## Site navigation amendment

The site uses one Fumadocs sidebar layout and shares its header and theme with the other public pages. Folders start collapsed unless they contain the current page. Adaptive opens the playground, Recipes lists runnable examples and Components lists the custom component references.

This replaces the family routes in [ADR-0016](0016-static-docs-site-and-multi-style-preview.md). The catalog and component search list only public registry components. Install stock primitives only as dependencies of the site, examples, tests or registry items. Recipes link directly to the official shadcn/ui reference for each stock dependency.

## Consumer projects

The [Style Target](0017-systheme-modular-architecture-and-rebrand.md) remains `shadcn-systheme`. Installed components use the consumer's Base UI primitives and theme tokens. Keep the separate CLI installation checks across consumer styles and the optional [functional overlay CSS](0019-composable-adaptive-unification-and-wrapper-retirement.md).
