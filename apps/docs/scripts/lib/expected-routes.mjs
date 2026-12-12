import fs from "node:fs"
import path from "node:path"

import { recipeHref, recipes } from "../../src/lib/catalog/recipes.ts"

export const RECIPE_DETAIL_ROUTES = Object.freeze(recipes.map(recipeHref))

export const CORE_PUBLIC_ROUTES = Object.freeze([
  "/",
  "/components",
  "/docs",
  "/playgrounds",
])

export const REQUIRED_PLAYGROUND_ROUTES = Object.freeze([
  "/playgrounds/adaptive",
  "/playgrounds/navbar",
  "/playgrounds/time-pickers",
  "/playgrounds/faceted-filter",
  "/playgrounds/resolution-cascade",
])

export const REQUIRED_FAMILY_ROUTES = Object.freeze([
  "/families",
  "/families/overlays",
  "/families/menus",
  "/families/navigation",
  "/families/layout",
  "/families/pickers",
  "/families/forms",
  "/families/data-display",
  "/families/feedback",
  "/families/ai",
])

function walkMdxRelativePaths(rootDir, currentDir, out) {
  if (!fs.existsSync(currentDir)) {
    return
  }
  const entries = fs
    .readdirSync(currentDir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, "en"))

  for (const entry of entries) {
    const absPath = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      walkMdxRelativePaths(rootDir, absPath, out)
      continue
    }
    if (entry.isFile() && entry.name.endsWith(".mdx")) {
      out.push(path.relative(rootDir, absPath).split(path.sep).join("/"))
    }
  }
}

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
    ...REQUIRED_FAMILY_ROUTES,
    ...REQUIRED_PLAYGROUND_ROUTES,
    "/recipes",
    ...RECIPE_DETAIL_ROUTES,
  ])

  const docsContentDir = path.join(rootDir, "docs")
  if (fs.existsSync(path.join(docsContentDir, "index.mdx"))) {
    expectedRoutes.add("/docs")
  }
  for (const section of ["guides", "packages", "components"]) {
    const sectionDir = path.join(docsContentDir, section)
    const relPaths = []
    walkMdxRelativePaths(sectionDir, sectionDir, relPaths)
    for (const relPath of relPaths) {
      expectedRoutes.add(mdxRelPathToDocRoute(`${section}/${relPath}`))
    }
  }

  const expectedPreviewRoutes = new Set([
    "/preview/landing-hero",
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
