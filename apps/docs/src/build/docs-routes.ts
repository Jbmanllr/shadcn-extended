import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { createGetUrl, getSlugs } from "fumadocs-core/source"

import { CATALOG_COMPONENTS } from "../.generated/catalog.ts"
import { FAMILY_ORDER } from "../families/taxonomy.ts"
import { isPublicSitemapRoute } from "../lib/seo/sitemap-robots.ts"
import { recipes, recipeHref } from "../recipes/catalog.ts"
import { PLAYGROUND_CATALOG } from "../playgrounds/playground-catalog.ts"

const BUILD_DIR = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_DOCS_CONTENT_DIR = path.resolve(BUILD_DIR, "../../../../docs")

function walkMdxRelativePaths(
  rootDir: string,
  currentDir: string,
  out: string[],
): void {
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
      const relPosix = path.relative(rootDir, absPath).split(path.sep).join("/")
      out.push(relPosix)
    }
  }
}

export function getDocsPrerenderPaths(
  docsRootDir: string = DEFAULT_DOCS_CONTENT_DIR,
): readonly string[] {
  const getUrl = createGetUrl("/docs")
  const urls = new Set<string>(["/docs"])

  const rootIndex = path.join(docsRootDir, "index.mdx")
  if (fs.existsSync(rootIndex)) {
    urls.add(getUrl(getSlugs("index.mdx")))
  }

  for (const component of CATALOG_COMPONENTS) {
    urls.add(`/docs/components/${component.name}`)
  }

  for (const section of ["guides", "packages", "components"] as const) {
    const sectionDir = path.join(docsRootDir, section)
    const relPaths: string[] = []
    walkMdxRelativePaths(sectionDir, sectionDir, relPaths)
    for (const relPath of relPaths) {
      urls.add(getUrl(getSlugs(`${section}/${relPath}`)))
    }
  }

  return [...urls].sort((a, b) => a.localeCompare(b, "en"))
}

export function getPublicPrerenderRoutes(
  docsRootDir: string = DEFAULT_DOCS_CONTENT_DIR,
): readonly string[] {
  const routes = new Set<string>([
    "/",
    "/docs",
    "/components",
    "/recipes",
    ...recipes.map(recipeHref),
    "/families",
    "/playgrounds",
  ])
  for (const family of FAMILY_ORDER) {
    routes.add(`/families/${family}`)
  }
  for (const playground of PLAYGROUND_CATALOG) {
    routes.add(`/playgrounds/${playground.slug}`)
  }
  for (const docPath of getDocsPrerenderPaths(docsRootDir)) {
    routes.add(docPath)
  }
  return [...routes]
    .filter((route) => isPublicSitemapRoute(route))
    .sort((a, b) => a.localeCompare(b, "en"))
}
