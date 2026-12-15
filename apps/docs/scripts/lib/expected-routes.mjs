import fs from "node:fs"
import path from "node:path"

import { mdxRelativePaths } from "../../src/build/mdx-files.ts"
import { PLAYGROUND_SLUGS } from "../../src/lib/catalog/playgrounds.ts"
import { standalonePreviews } from "../../src/lib/catalog/preview-demos.ts"
import { recipeHref, recipes } from "../../src/lib/catalog/recipes.ts"

export const RECIPE_DETAIL_ROUTES = Object.freeze(recipes.map(recipeHref))

export const CORE_PUBLIC_ROUTES = Object.freeze([
  "/",
  "/components",
  "/docs",
  "/playgrounds",
])

function mdxRelPathToDocRoute(relPosix) {
  const withoutExt = relPosix.slice(0, -".mdx".length)
  if (withoutExt === "index") {
    return "/docs"
  }
  if (withoutExt.endsWith("/index")) {
    return `/docs/${withoutExt.slice(0, -"/index".length)}`
  }
  return `/docs/${withoutExt}`
}

export function deriveDefaultExpectedInventory(rootDir) {
  const expectedRoutes = new Set([
    ...CORE_PUBLIC_ROUTES,
    ...PLAYGROUND_SLUGS.map((slug) => `/playgrounds/${slug}`),
    "/recipes",
    ...RECIPE_DETAIL_ROUTES,
  ])

  const docsContentDir = path.join(rootDir, "docs")
  for (const section of ["guides", "components"]) {
    const sectionDir = path.join(docsContentDir, section)
    for (const relPath of mdxRelativePaths(sectionDir)) {
      expectedRoutes.add(mdxRelPathToDocRoute(`${section}/${relPath}`))
    }
  }

  const expectedPreviewRoutes = new Set([
    ...Object.values(standalonePreviews).map((name) => `/preview/${name}`),
    ...recipes.map(({ slug }) => `/preview/${slug}`),
  ])
  const expectedRegistryItems = []

  const rootRegistryPath = path.join(rootDir, "registry.json")
  if (fs.existsSync(rootRegistryPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(rootRegistryPath, "utf8"))
      if (Array.isArray(parsed.items)) {
        for (const item of parsed.items) {
          if (typeof item?.name !== "string" || item.name.length === 0) {
            continue
          }
          expectedRegistryItems.push(item.name)
          if (
            item.type === "registry:component" &&
            item.name.endsWith("-demo")
          ) {
            expectedPreviewRoutes.add(`/preview/${item.name}`)
          }
        }
      }
    } catch {
      // Fall back to filesystem-derived docs routes if root registry.json is unavailable.
    }
  }

  return {
    expectedRoutes: [...expectedRoutes].sort((a, b) =>
      a.localeCompare(b, "en"),
    ),
    expectedPreviewRoutes: [...expectedPreviewRoutes].sort((a, b) =>
      a.localeCompare(b, "en"),
    ),
    expectedRegistryItems: expectedRegistryItems.sort((a, b) =>
      a.localeCompare(b, "en"),
    ),
  }
}
