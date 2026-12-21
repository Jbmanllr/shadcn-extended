import fs from "node:fs"
import path from "node:path"

import {
  classifyRegistryItemKind,
  VALID_MANIFEST_ITEM_TYPES,
} from "../../../../scripts/lib/registry-scan.mjs"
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

export function deriveExpectedPublicRoutes(rootDir) {
  const expectedRoutes = new Set([
    ...CORE_PUBLIC_ROUTES,
    ...PLAYGROUND_SLUGS.map((slug) => `/playgrounds/${slug}`),
    "/recipes",
    ...RECIPE_DETAIL_ROUTES,
  ])

  const docsContentDir = path.join(rootDir, "docs")
  for (const section of [
    "quick-start",
    "learn",
    "guides",
    "reference",
    "components",
  ]) {
    const sectionDir = path.join(docsContentDir, section)
    for (const relPath of mdxRelativePaths(sectionDir)) {
      expectedRoutes.add(mdxRelPathToDocRoute(`${section}/${relPath}`))
    }
  }

  return [...expectedRoutes].sort((a, b) => a.localeCompare(b, "en"))
}

export function deriveDefaultExpectedInventory(rootDir) {
  const expectedPreviewRoutes = new Set([
    ...Object.values(standalonePreviews).map((name) => `/preview/${name}`),
    ...recipes.map(({ slug }) => `/preview/${slug}`),
  ])
  const expectedRegistryItems = new Set()

  const rootRegistryPath = path.join(rootDir, "registry.json")
  const raw = fs.readFileSync(rootRegistryPath, "utf8")
  let registry
  try {
    registry = JSON.parse(raw)
  } catch (cause) {
    throw new Error(`Invalid JSON in ${rootRegistryPath}`, { cause })
  }
  if (!Array.isArray(registry?.items) || !registry.items.length)
    throw new Error(`${rootRegistryPath} must contain a non-empty items array`)
  for (const item of registry.items) {
    const classification = classifyRegistryItemKind(item)
    if (
      typeof item?.name !== "string" ||
      !item.name ||
      item.name !== item.name.trim() ||
      !VALID_MANIFEST_ITEM_TYPES.has(item.type) ||
      classification.error !== null ||
      classification.kind === null
    )
      throw new Error(
        `${rootRegistryPath} contains an item without a valid name or type`,
      )
    if (expectedRegistryItems.has(item.name))
      throw new Error(
        `${rootRegistryPath} contains duplicate item "${item.name}"`,
      )
    expectedRegistryItems.add(item.name)
    if (classification.kind === "demo")
      expectedPreviewRoutes.add(`/preview/${item.name}`)
  }
  return {
    expectedRoutes: deriveExpectedPublicRoutes(rootDir),
    expectedPreviewRoutes: [...expectedPreviewRoutes].sort((a, b) =>
      a.localeCompare(b, "en"),
    ),
    expectedRegistryItems: [...expectedRegistryItems].sort((a, b) =>
      a.localeCompare(b, "en"),
    ),
  }
}
