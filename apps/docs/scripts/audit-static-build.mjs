import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  INTERNAL_GITHUB_PREFIX,
  LEGACY_GITHUB_PREFIX,
  sameRegistryDependencyName,
} from "../../../scripts/lib/registry-addressing.mjs"
import { toPosixPath } from "../../../scripts/lib/registry-scan.mjs"
import { findUnexpandedCustomTags } from "../src/build/custom-mdx-tags.mjs"
import {
  htmlRelPathToRoutePath,
  inspectHtmlDocument,
} from "../src/build/html-document-inspector.mjs"
import { validateRedirects } from "../src/build/redirects-audit.ts"
import {
  OG_HEIGHT,
  OG_MAX_BYTES_PER_IMAGE,
  OG_MAX_TOTAL_BYTES,
  OG_WIDTH,
} from "../src/lib/seo/og-constants.ts"
import { validatePngBuffer } from "../src/lib/seo/png-validator.ts"
import {
  EXCLUDED_PUBLIC_HTML_TOP_DIRS,
  isIndexableSite,
  resolveSiteConfigFromEnv,
} from "../src/lib/site-config-core.mjs"
import { auditBuiltCssThemeTokens } from "./lib/css-token-audit.mjs"
import { auditBuiltHtmlLinks } from "./lib/html-link-audit.mjs"
import {
  CORE_PUBLIC_ROUTES,
  deriveDefaultExpectedInventory,
  RECIPE_DETAIL_ROUTES,
} from "./lib/expected-routes.mjs"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const DOCS_DIR = path.resolve(SCRIPT_DIR, "..")
const ROOT_DIR = path.resolve(DOCS_DIR, "..", "..")
const DEFAULT_CLIENT_DIR = path.join(DOCS_DIR, "build", "client")

const INTERNAL_GITHUB_CLI_LEAK_RE = new RegExp(
  `(?<!github\\.com/)${INTERNAL_GITHUB_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
)
const RETIRED_COMPONENT_SLUG_RE =
  /(?:^|[^a-z0-9-])(systheme-(?:action-bar|alert-dialog|breadcrumb|combobox|command-dialog|command|context-menu|date-picker|date-range-picker|date-time-picker|dialog|dropdown-menu|faceted-filter|filters|hover-card|inspector|menubar|navigation-menu|popover|select|sheet|time-picker|time-range-picker)(?:-demo)?)(?=$|[^a-z0-9-])/g
const CLOUDFLARE_MAX_FILES = 20_000
const CLOUDFLARE_MAX_FILE_BYTES = 25 * 1024 * 1024
const CLOUDFLARE_MAX_HEADER_RULES = 100
const REQUIRED_HEADER_PATHS = Object.freeze([
  "/assets/*",
  "/r/*",
  "/r/registry.json",
  "/registry.json",
  "/llms.txt",
  "/llms-full.txt",
  "/*.md",
  "/api/search.json",
  "/og/*",
  "/sitemap.xml",
  "/robots.txt",
  "/preview/*",
])

const EAGER_ISOLATION_ROUTE_PATHS = [
  "/",
  "/components",
  "/playgrounds",
  "/recipes",
]

const PUBLIC_ROUTE_FAMILY_CONTRACTS = Object.freeze([
  Object.freeze({
    id: "home",
    label: "Home route",
    matches: (routePath) => routePath === "/",
    requiredJsonLdTypes: Object.freeze(["WebSite", "SoftwareSourceCode"]),
    companionMarkdownRelPath: null,
  }),
  Object.freeze({
    id: "components",
    label: "Components route",
    matches: (routePath) => routePath === "/components",
    requiredJsonLdTypes: Object.freeze(["CollectionPage", "BreadcrumbList"]),
    companionMarkdownRelPath: null,
  }),
  Object.freeze({
    id: "docs",
    label: "Docs route",
    matches: (routePath) =>
      routePath === "/docs" || routePath.startsWith("/docs/"),
    requiredJsonLdTypes: Object.freeze(["TechArticle", "BreadcrumbList"]),
    companionMarkdownRelPath: (routePath) =>
      routePath === "/docs" ? "docs.md" : `${routePath.slice(1)}.md`,
  }),
  Object.freeze({
    id: "playgrounds",
    label: "Playground route",
    matches: (routePath) =>
      routePath === "/playgrounds" || routePath.startsWith("/playgrounds/"),
    requiredJsonLdTypes: Object.freeze(["WebApplication", "BreadcrumbList"]),
    companionMarkdownRelPath: null,
  }),
  Object.freeze({
    id: "recipes-index",
    label: "Recipes index route",
    matches: (routePath) => routePath === "/recipes",
    requiredJsonLdTypes: Object.freeze(["CollectionPage", "BreadcrumbList"]),
    companionMarkdownRelPath: () => "recipes.md",
  }),
  Object.freeze({
    id: "recipe-detail",
    label: "Recipe route",
    matches: (routePath) =>
      routePath.startsWith("/recipes/") &&
      routePath.length > "/recipes/".length,
    requiredJsonLdTypes: Object.freeze(["TechArticle", "BreadcrumbList"]),
    companionMarkdownRelPath: (routePath) => `${routePath.slice(1)}.md`,
  }),
])

const HEAVY_LAZY_LIBRARIES = [
  {
    name: "recharts",
    filenameRe: /(?:^|[-_.])recharts(?:[-_.]|$)/i,
    contentRe: /\brecharts-(?:wrapper|surface|cartesian-grid|bar-rectangle)\b/,
  },
  {
    name: "shiki",
    filenameRe: /(?:^|[-_.])(?:shiki|github-dark|github-light)(?:[-_.]|$)/i,
    contentRe:
      /\b(?:createHighlighterCore|createJavaScriptRegexEngine|ShikiError)\b/,
  },
]

const STATIC_IMPORT_FROM_RE =
  /(?:^|[;}\n]|\*\/)\s*(?:import|export)(?:\s+|\s*(?=[{*]))[^"'();=]*?\bfrom\s*["']((?:\.\.?\/|\/assets\/)[^"']+\.js)["']/gm
const STATIC_SIDE_EFFECT_IMPORT_RE =
  /(?:^|[;}\n]|\*\/)\s*import\s*["']((?:\.\.?\/|\/assets\/)[^"']+\.js)["']/gm

function auditRetiredComponentSlugs(content, relPath, errors) {
  const leaks = new Set()
  for (const match of content.matchAll(RETIRED_COMPONENT_SLUG_RE)) {
    if (match[1]) {
      leaks.add(match[1])
    }
  }
  if (leaks.size > 0) {
    const sorted = [...leaks].sort((a, b) => a.localeCompare(b, "en"))
    errors.push(
      `Stale systheme-* component slug leak (${sorted.join(", ")}) in /${relPath}`,
    )
  }
}

function auditJsonGithubPrefixes(content, relPath, errors) {
  if (content.includes(LEGACY_GITHUB_PREFIX)) {
    errors.push(
      `Legacy GitHub prefix leak "${LEGACY_GITHUB_PREFIX}" in /${relPath}`,
    )
  }
  if (content.includes(INTERNAL_GITHUB_PREFIX)) {
    errors.push(
      `GitHub fallback leak "${INTERNAL_GITHUB_PREFIX}" in /${relPath}`,
    )
  }
  auditRetiredComponentSlugs(content, relPath, errors)
}

function auditMarkdownGithubPrefixes(content, relPath, errors) {
  if (content.includes(LEGACY_GITHUB_PREFIX)) {
    errors.push(
      `Legacy GitHub prefix leak "${LEGACY_GITHUB_PREFIX}" in /${relPath}`,
    )
  }
  if (INTERNAL_GITHUB_CLI_LEAK_RE.test(content)) {
    errors.push(
      `GitHub CLI prefix leak "${INTERNAL_GITHUB_PREFIX}" in /${relPath}`,
    )
  }
  auditRetiredComponentSlugs(content, relPath, errors)
}

function createStaticBuildSnapshot(clientDir) {
  const files = []
  const filesByRelPosix = new Map()
  const dirs = new Set()
  const bufferCache = new Map()
  const utf8Cache = new Map()

  function walk(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name)
      const relPosix = toPosixPath(path.relative(clientDir, fullPath))
      if (entry.isDirectory()) {
        dirs.add(relPosix)
        walk(fullPath)
      } else if (entry.isFile()) {
        const stat = fs.statSync(fullPath)
        const record = { fullPath, relPosix, size: stat.size }
        files.push(record)
        filesByRelPosix.set(relPosix, record)
      }
    }
  }

  walk(clientDir)

  return {
    files,
    hasFile(relPosix) {
      return filesByRelPosix.has(relPosix)
    },
    hasPath(relPosix) {
      return filesByRelPosix.has(relPosix) || dirs.has(relPosix)
    },
    readBuffer(relPosix) {
      if (bufferCache.has(relPosix)) {
        return bufferCache.get(relPosix)
      }
      const entry = filesByRelPosix.get(relPosix)
      if (!entry) {
        return null
      }
      const buf = fs.readFileSync(entry.fullPath)
      bufferCache.set(relPosix, buf)
      return buf
    },
    readUtf8(relPosix) {
      if (utf8Cache.has(relPosix)) {
        return utf8Cache.get(relPosix)
      }
      if (bufferCache.has(relPosix)) {
        const text = bufferCache.get(relPosix).toString("utf8")
        utf8Cache.set(relPosix, text)
        return text
      }
      const entry = filesByRelPosix.get(relPosix)
      if (!entry) {
        return null
      }
      const text = fs.readFileSync(entry.fullPath, "utf8")
      utf8Cache.set(relPosix, text)
      return text
    },
  }
}

function isAllowedRouterDataSidecar(relPosix) {
  if (relPosix === "docs.data" || relPosix === "api/search.json.data") {
    return true
  }
  if (relPosix.startsWith("docs/") && relPosix.endsWith(".data")) {
    return !relPosix.endsWith(".md.data")
  }
  return false
}

function auditAntiFoucStatus(antiFouc, routePath, errors) {
  if (!antiFouc.present) {
    errors.push(
      `Route ${routePath} missing blocking inline <script> anti-FOUC boot snippet in <head>`,
    )
    return
  }
  if (!antiFouc.beforeStylesheets) {
    errors.push(
      `Route ${routePath} anti-FOUC inline <script> must appear before <link rel="stylesheet"> in <head>`,
    )
  }
}

function routePathToOgRelPath(routePath) {
  if (routePath === "/") {
    return "og/index.png"
  }
  return `og${routePath}.png`
}

function parseHeadersRules(content) {
  const rules = new Map()
  let currentPath = null

  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (trimmed.length === 0 || trimmed.startsWith("#")) {
      continue
    }
    if (!/^\s/.test(rawLine) && trimmed.startsWith("/")) {
      currentPath = trimmed
      if (!rules.has(currentPath)) {
        rules.set(currentPath, [])
      }
      continue
    }
    if (currentPath !== null && /^\s/.test(rawLine)) {
      rules.get(currentPath).push(trimmed)
    }
  }

  return rules
}

function isPlainRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

function validateRegistryItemPayload(parsed, expectedName, relPosix, errors) {
  if (!isPlainRecord(parsed)) {
    errors.push(`Invalid registry item object in /${relPosix}`)
    return
  }
  if (typeof parsed.name !== "string" || parsed.name.trim().length === 0) {
    errors.push(`Registry item /${relPosix} missing non-empty "name"`)
  } else if (parsed.name !== expectedName) {
    errors.push(
      `Registry item /${relPosix} name "${parsed.name}" does not match filename "${expectedName}"`,
    )
  }
  if (typeof parsed.type !== "string" || parsed.type.trim().length === 0) {
    errors.push(`Registry item /${relPosix} missing non-empty "type"`)
  }
  if (parsed.type === "registry:style") {
    if (Array.isArray(parsed.files) && parsed.files.length > 0) {
      errors.push(`Registry style item /${relPosix} must not declare "files"`)
    }
    if (!isPlainRecord(parsed.css) || Object.keys(parsed.css).length === 0) {
      errors.push(
        `Registry style item /${relPosix} missing non-empty "css" object`,
      )
    }
  } else if (!Array.isArray(parsed.files) || parsed.files.length === 0) {
    errors.push(`Registry item /${relPosix} missing non-empty "files" array`)
  } else {
    for (const file of parsed.files) {
      if (
        !isPlainRecord(file) ||
        typeof file.path !== "string" ||
        file.path.trim().length === 0 ||
        typeof file.type !== "string" ||
        file.type.trim().length === 0
      ) {
        errors.push(`Registry item /${relPosix} contains invalid file entry`)
        break
      }
    }
  }
}

function validateSearchIndexPayload(parsed, errors) {
  if (!isPlainRecord(parsed)) {
    errors.push(
      "Invalid /api/search.json payload: expected a Fumadocs static search export object",
    )
    return
  }
  if (parsed.type !== "advanced" && parsed.type !== "simple") {
    errors.push(
      `Invalid /api/search.json export type ${JSON.stringify(parsed.type)}: expected "advanced" or "simple"`,
    )
  }
  if (!isPlainRecord(parsed.index) || !isPlainRecord(parsed.index.indexes)) {
    errors.push(
      "Invalid /api/search.json payload: missing serialized index.indexes map",
    )
  }
  const docsSection = parsed.docs
  const docCount =
    isPlainRecord(docsSection) && typeof docsSection.count === "number"
      ? docsSection.count
      : 0
  const docsMap =
    isPlainRecord(docsSection) && isPlainRecord(docsSection.docs)
      ? docsSection.docs
      : null
  if (!docsMap || docCount <= 0 || Object.keys(docsMap).length === 0) {
    errors.push(
      "Invalid /api/search.json payload: search index contains zero indexed documents",
    )
  }
}

function auditHeadersFile(snapshot, errors) {
  const content = snapshot.readUtf8("_headers")
  if (content === null) {
    errors.push("Missing build/client/_headers")
    return
  }
  const rules = parseHeadersRules(content)

  if (rules.size > CLOUDFLARE_MAX_HEADER_RULES) {
    errors.push(
      `_headers rule count (${rules.size}) exceeds Cloudflare cap (${CLOUDFLARE_MAX_HEADER_RULES})`,
    )
  }
  if (rules.size !== REQUIRED_HEADER_PATHS.length) {
    errors.push(
      `_headers must define exactly ${REQUIRED_HEADER_PATHS.length} rules (found ${rules.size})`,
    )
  }

  for (const requiredPath of REQUIRED_HEADER_PATHS) {
    if (!rules.has(requiredPath)) {
      errors.push(`_headers missing required rule "${requiredPath}"`)
    }
  }

  const rRegistryRules = rules.get("/r/registry.json") ?? []
  if (!rRegistryRules.some((line) => line === "! Cache-Control")) {
    errors.push('_headers /r/registry.json must include "! Cache-Control"')
  }

  const requiredDirectivesByPath = [
    [
      "/r/*",
      [
        "Access-Control-Allow-Origin: *",
        "Access-Control-Allow-Methods: GET, HEAD, OPTIONS",
        "Content-Type: application/json; charset=utf-8",
      ],
    ],
    [
      "/registry.json",
      [
        "Access-Control-Allow-Origin: *",
        "Access-Control-Allow-Methods: GET, HEAD, OPTIONS",
        "Content-Type: application/json; charset=utf-8",
      ],
    ],
    [
      "/llms.txt",
      [
        "Access-Control-Allow-Origin: *",
        "Content-Type: text/plain; charset=utf-8",
      ],
    ],
    [
      "/llms-full.txt",
      [
        "Access-Control-Allow-Origin: *",
        "Content-Type: text/plain; charset=utf-8",
      ],
    ],
    [
      "/*.md",
      [
        "Access-Control-Allow-Origin: *",
        "Content-Type: text/markdown; charset=utf-8",
      ],
    ],
    [
      "/preview/*",
      [
        "X-Robots-Tag: noindex, nofollow",
        "X-Frame-Options: SAMEORIGIN",
        "Content-Security-Policy: frame-ancestors 'self'",
      ],
    ],
  ]

  for (const [rulePath, expectedLines] of requiredDirectivesByPath) {
    const actualLines = rules.get(rulePath) ?? []
    for (const expectedLine of expectedLines) {
      if (!actualLines.includes(expectedLine)) {
        errors.push(`_headers ${rulePath} missing "${expectedLine}"`)
      }
    }
  }
}

function auditRedirectsFile(
  snapshot,
  emittedRoutes,
  inspectedPublicRoutes,
  errors,
) {
  const content = snapshot.readUtf8("_redirects")
  if (content === null) {
    errors.push("Missing build/client/_redirects")
    return
  }
  const anchorsByRoute = {}
  for (const [routePath, inspection] of inspectedPublicRoutes.entries()) {
    anchorsByRoute[routePath] = [...inspection.elementIds]
  }
  const validation = validateRedirects(content, emittedRoutes, {
    anchorsByRoute,
  })
  for (const error of validation.errors) {
    errors.push(error)
  }
}

function resolveAssetChunkSpecifier(fromChunk, specifier) {
  if (specifier.startsWith("/assets/")) {
    const normalized = path.posix
      .normalize(specifier.slice("/assets/".length))
      .replace(/^\/+/, "")
    return normalized.length === 0 ||
      normalized.startsWith("../") ||
      normalized === ".."
      ? null
      : normalized
  }
  const fromDir = path.posix.dirname(fromChunk)
  const resolved = path.posix
    .normalize(
      fromDir === "." ? specifier : path.posix.join(fromDir, specifier),
    )
    .replace(/^\/+/, "")
  return resolved.length === 0 ||
    resolved.startsWith("../") ||
    resolved === ".."
    ? null
    : resolved
}

function extractStaticJsImports(chunkName, code) {
  const imports = []
  for (const match of code.matchAll(STATIC_IMPORT_FROM_RE)) {
    const nextChunk = match[1]
      ? resolveAssetChunkSpecifier(chunkName, match[1])
      : null
    if (nextChunk) {
      imports.push(nextChunk)
    }
  }
  for (const match of code.matchAll(STATIC_SIDE_EFFECT_IMPORT_RE)) {
    const nextChunk = match[1]
      ? resolveAssetChunkSpecifier(chunkName, match[1])
      : null
    if (nextChunk) {
      imports.push(nextChunk)
    }
  }
  return imports
}

function collectTransitiveStaticJsChunks(
  snapshot,
  entryChunks,
  chunkImportsCache,
  missingChunks,
) {
  const visited = new Set()
  const queue = [...entryChunks]

  while (queue.length > 0) {
    const chunkName = queue.shift()
    if (!chunkName || visited.has(chunkName)) {
      continue
    }
    visited.add(chunkName)

    const code = snapshot.readUtf8(`assets/${chunkName}`)
    if (code === null) {
      missingChunks.add(chunkName)
      continue
    }

    let imports = chunkImportsCache.get(chunkName)
    if (imports === undefined) {
      imports = extractStaticJsImports(chunkName, code)
      chunkImportsCache.set(chunkName, imports)
    }
    for (const nextChunk of imports) {
      queue.push(nextChunk)
    }
  }

  return visited
}

function auditLazyChunkIsolation(snapshot, inspectedPublicRoutes, errors) {
  const chunkImportsCache = new Map()

  for (const routePath of EAGER_ISOLATION_ROUTE_PATHS) {
    const inspection = inspectedPublicRoutes.get(routePath)
    if (!inspection) {
      errors.push(
        `Missing required eager-isolation HTML route ${routePath} (cannot verify recharts/shiki isolation)`,
      )
      continue
    }
    const missingChunks = new Set()
    const reachableChunks = collectTransitiveStaticJsChunks(
      snapshot,
      inspection.eagerAssetScripts,
      chunkImportsCache,
      missingChunks,
    )

    for (const missingChunk of [...missingChunks].sort()) {
      errors.push(
        `Route ${routePath} references missing static JS chunk "/assets/${missingChunk}"`,
      )
    }

    for (const chunkName of [...reachableChunks].sort()) {
      const code = snapshot.readUtf8(`assets/${chunkName}`)
      if (code === null) {
        continue
      }
      for (const lib of HEAVY_LAZY_LIBRARIES) {
        if (lib.filenameRe.test(chunkName) || lib.contentRe.test(code)) {
          errors.push(
            `Route ${routePath} eagerly references ${lib.name} chunk "${chunkName}" (must stay lazy-loaded)`,
          )
        }
      }
    }
  }
}

function parseArtifact(text, source, errors) {
  try {
    return JSON.parse(text)
  } catch {
    errors.push(`Invalid JSON in /${source}`)
    return undefined
  }
}

function auditDependencies(item, source, emitted, siteConfig, errors) {
  const dependencies = item.registryDependencies
  if (dependencies === undefined) return
  if (
    !Array.isArray(dependencies) ||
    dependencies.some((dep) => typeof dep !== "string" || !dep.trim())
  ) {
    errors.push(
      `Invalid registryDependencies in ${source}: expected an array of non-empty strings`,
    )
    return
  }
  for (const dep of dependencies) {
    let name
    try {
      name = sameRegistryDependencyName(dep.trim(), siteConfig)
    } catch (error) {
      errors.push(`${error.message} in ${source}`)
      continue
    }
    if (name && !emitted.has(name))
      errors.push(
        `Unresolved same-registry dependency "${dep}" in ${source}: missing /r/${name}.json`,
      )
  }
}

function auditOutputFiles(allFiles, expectedRoutes, stats, errors) {
  // Recipe detail routes emit required `.data` sidecars alongside their HTML.
  const missingRecipeData = new Set(
    RECIPE_DETAIL_ROUTES.filter((route) => expectedRoutes.includes(route)).map(
      (route) => route.slice(1) + ".data",
    ),
  )

  if (allFiles.length > CLOUDFLARE_MAX_FILES) {
    errors.push(
      `Total static files (${allFiles.length}) exceed Cloudflare cap (${CLOUDFLARE_MAX_FILES})`,
    )
  }

  for (const file of allFiles) {
    if (file.size > stats.maxFileBytes) {
      stats.maxFileBytes = file.size
    }
    if (file.size > CLOUDFLARE_MAX_FILE_BYTES) {
      errors.push(
        `File "${file.relPosix}" (${file.size} bytes) exceeds Cloudflare 25 MiB cap`,
      )
    }
    if (missingRecipeData.has(file.relPosix)) {
      missingRecipeData.delete(file.relPosix)
      if (file.size === 0)
        errors.push(`Empty recipe loader data: ${file.relPosix}`)
    } else if (
      file.relPosix.endsWith(".data") &&
      !isAllowedRouterDataSidecar(file.relPosix)
    ) {
      errors.push(`Unexpected .data sidecar emitted: ${file.relPosix}`)
    }
    auditRetiredComponentSlugs(file.relPosix, file.relPosix, errors)
  }

  for (const missing of missingRecipeData) {
    errors.push(`Missing recipe loader data: ${missing}`)
  }
}

function auditStatic404(snapshot, errors) {
  if (snapshot.hasPath("404")) {
    errors.push("Leftover build/client/404/ directory must be deleted")
  }
  if (snapshot.hasFile("__spa-fallback.html")) {
    errors.push("Leftover build/client/__spa-fallback.html must be deleted")
  }
  const html404 = snapshot.readUtf8("404.html")
  if (html404 === null) {
    errors.push("Missing build/client/404.html")
    return null
  }
  const inspection = inspectHtmlDocument(html404)
  if (inspection.htmlAttrs["data-static-404"] !== "true") {
    errors.push('404.html missing data-static-404="true" attribute')
  }
  if (inspection.head.robots !== "noindex, nofollow") {
    errors.push(
      `404.html must emit noindex, nofollow (got ${JSON.stringify(inspection.head.robots)})`,
    )
  }
  if (inspection.head.canonical !== null) {
    errors.push('404.html must omit <link rel="canonical">')
  }
  return inspection
}

function auditRegistry({
  snapshot,
  expectedRegistryItems,
  siteConfig,
  stats,
  errors,
}) {
  const emittedRegistryItemNames = new Set()
  const rItemFiles = snapshot.files.filter(
    (file) =>
      file.relPosix.startsWith("r/") &&
      file.relPosix.endsWith(".json") &&
      file.relPosix !== "r/registry.json",
  )
  for (const file of rItemFiles) {
    emittedRegistryItemNames.add(
      file.relPosix.slice("r/".length, -".json".length),
    )
  }

  const rootBuf = snapshot.readBuffer("registry.json")
  const rBuf = snapshot.readBuffer("r/registry.json")
  const indexItemNames = new Set()
  if (rootBuf === null || rBuf === null) {
    errors.push("Missing /registry.json or /r/registry.json")
  } else {
    if (Buffer.compare(rootBuf, rBuf) !== 0) {
      errors.push("/registry.json must be byte-identical to /r/registry.json")
    }
    const rootText = snapshot.readUtf8("registry.json") ?? ""
    auditJsonGithubPrefixes(rootText, "registry.json", errors)
    const parsed = parseArtifact(rootText, "registry.json", errors)
    if (parsed !== undefined) {
      if (
        !isPlainRecord(parsed) ||
        !Array.isArray(parsed.items) ||
        parsed.items.length === 0
      ) {
        errors.push("/registry.json must contain a non-empty items array")
      } else {
        stats.registryItems = parsed.items.length
        for (const item of parsed.items) {
          if (typeof item?.name !== "string" || item.name.trim().length === 0) {
            errors.push("/registry.json contains item without a valid name")
            continue
          }
          indexItemNames.add(item.name)
          if (!snapshot.hasFile(`r/${item.name}.json`)) {
            errors.push(
              `Missing hosted registry item JSON: /r/${item.name}.json`,
            )
          }
          auditDependencies(
            item,
            `/registry.json item "${item.name}"`,
            emittedRegistryItemNames,
            siteConfig,
            errors,
          )
        }
        if (expectedRegistryItems) {
          for (const expectedName of expectedRegistryItems) {
            if (!indexItemNames.has(expectedName)) {
              errors.push(
                `/registry.json missing expected registry item "${expectedName}"`,
              )
            }
          }
        }
      }
    }
  }

  for (const file of snapshot.files) {
    if (file.relPosix.startsWith("r/") && file.relPosix.endsWith(".json")) {
      const content = snapshot.readUtf8(file.relPosix)
      if (content === null) continue
      auditJsonGithubPrefixes(content, file.relPosix, errors)
      if (file.relPosix === "r/registry.json") {
        continue
      }
      const expectedName = file.relPosix.slice("r/".length, -".json".length)
      const parsed = parseArtifact(content, file.relPosix, errors)
      if (parsed === undefined) continue
      validateRegistryItemPayload(parsed, expectedName, file.relPosix, errors)
      if (isPlainRecord(parsed))
        auditDependencies(
          parsed,
          `/${file.relPosix}`,
          emittedRegistryItemNames,
          siteConfig,
          errors,
        )
    }
  }
}

function auditTextArtifacts(snapshot, stats, errors) {
  const searchJsonContent = snapshot.readUtf8("api/search.json")
  if (searchJsonContent === null) {
    errors.push("Missing /api/search.json")
  } else {
    auditMarkdownGithubPrefixes(searchJsonContent, "api/search.json", errors)
    const parsedSearch = parseArtifact(
      searchJsonContent,
      "api/search.json",
      errors,
    )
    if (parsedSearch !== undefined)
      validateSearchIndexPayload(parsedSearch, errors)
  }

  const auditedTextArtifacts = new Set()
  for (const textArtifact of ["llms.txt", "llms-full.txt", "docs.md"]) {
    const content = snapshot.readUtf8(textArtifact)
    if (content === null) {
      errors.push(`Missing /${textArtifact}`)
      continue
    }
    auditedTextArtifacts.add(textArtifact)
    if (content.trim().length === 0) {
      errors.push(`Empty /${textArtifact}`)
    }
    auditMarkdownGithubPrefixes(content, textArtifact, errors)
    const unexpanded = findUnexpandedCustomTags(content)
    if (unexpanded.length > 0) {
      errors.push(
        `Unexpanded custom MDX tag(s) in /${textArtifact}: ${unexpanded.join(", ")}`,
      )
    }
  }

  const markdownFiles = snapshot.files.filter((f) => f.relPosix.endsWith(".md"))
  stats.markdownFiles = markdownFiles.length
  for (const mdFile of markdownFiles) {
    if (auditedTextArtifacts.has(mdFile.relPosix)) {
      continue
    }
    const content = snapshot.readUtf8(mdFile.relPosix)
    if (content === null) continue
    if (content.trim().length === 0) {
      errors.push(`Empty /${mdFile.relPosix}`)
    }
    auditMarkdownGithubPrefixes(content, mdFile.relPosix, errors)
    const unexpanded = findUnexpandedCustomTags(content)
    if (unexpanded.length > 0) {
      errors.push(
        `Unexpanded custom MDX tag(s) in /${mdFile.relPosix}: ${unexpanded.join(", ")}`,
      )
    }
  }
}

function auditOgImages(snapshot, stats, errors) {
  const ogFiles = snapshot.files.filter(
    (f) => f.relPosix.startsWith("og/") && f.relPosix.endsWith(".png"),
  )
  stats.ogCount = ogFiles.length
  let totalOgBytes = 0
  for (const ogFile of ogFiles) {
    totalOgBytes += ogFile.size
    if (ogFile.size >= OG_MAX_BYTES_PER_IMAGE) {
      errors.push(
        `OG PNG /${ogFile.relPosix} (${ogFile.size} bytes) must be < 100 KiB (${OG_MAX_BYTES_PER_IMAGE} bytes)`,
      )
    }
    const pngBuffer = snapshot.readBuffer(ogFile.relPosix)
    if (pngBuffer === null) continue
    const pngInfo = validatePngBuffer(pngBuffer)
    if (
      !pngInfo.valid ||
      pngInfo.width !== OG_WIDTH ||
      pngInfo.height !== OG_HEIGHT
    ) {
      const detail = pngInfo.reason ? ` (${pngInfo.reason})` : ""
      errors.push(
        `OG PNG /${ogFile.relPosix} must be valid ${OG_WIDTH}x${OG_HEIGHT} PNG (got valid=${pngInfo.valid} ${pngInfo.width}x${pngInfo.height})${detail}`,
      )
    }
  }
  stats.totalOgBytes = totalOgBytes
  if (totalOgBytes >= OG_MAX_TOTAL_BYTES) {
    errors.push(
      `Total /og/ size (${totalOgBytes} bytes) must be < 3 MiB (${OG_MAX_TOTAL_BYTES} bytes)`,
    )
  }
}

function auditPreviews(snapshot, expectedPreviewRoutes, errors) {
  const previewHtmlFiles = snapshot.files.filter(
    (f) => f.relPosix.startsWith("preview/") && f.relPosix.endsWith(".html"),
  )
  const emittedPreviewRoutes = new Set()
  const inspectedPreviewRoutes = new Map()
  if (previewHtmlFiles.length === 0) {
    errors.push("Missing prerendered /preview/* HTML routes (found 0)")
  }
  for (const previewFile of previewHtmlFiles) {
    const previewRoute = htmlRelPathToRoutePath(previewFile.relPosix)
    if (previewRoute) {
      emittedPreviewRoutes.add(previewRoute)
    }
    const html = snapshot.readUtf8(previewFile.relPosix)
    if (html === null) continue
    auditRetiredComponentSlugs(html, previewFile.relPosix, errors)
    const inspection = inspectHtmlDocument(html)
    if (previewRoute) {
      inspectedPreviewRoutes.set(previewRoute, inspection)
    }
    if (inspection.head.robots !== "noindex, nofollow") {
      errors.push(
        `Preview route /${previewFile.relPosix} must emit noindex, nofollow (got ${JSON.stringify(inspection.head.robots)})`,
      )
    }
    if (inspection.head.canonical !== null) {
      errors.push(
        `Preview route /${previewFile.relPosix} must omit <link rel="canonical">`,
      )
    }
  }
  if (expectedPreviewRoutes) {
    for (const expectedPreview of expectedPreviewRoutes) {
      if (!emittedPreviewRoutes.has(expectedPreview)) {
        errors.push(`Missing required preview route ${expectedPreview}`)
      }
    }
  }
  return { inspectedPreviewRoutes }
}

function auditPublicRouteFamilyContract({
  routePath,
  inspection,
  snapshot,
  siteConfig,
  errors,
}) {
  const contract = PUBLIC_ROUTE_FAMILY_CONTRACTS.find((entry) =>
    entry.matches(routePath),
  )
  if (!contract) {
    errors.push(
      `Route ${routePath} does not match any declared public route-family publication contract`,
    )
    return
  }

  if (contract.companionMarkdownRelPath) {
    const mdRelPath = contract.companionMarkdownRelPath(routePath)
    if (!snapshot.hasFile(mdRelPath)) {
      errors.push(
        `${contract.label} ${routePath} missing companion /${mdRelPath}`,
      )
    }
    const expectedAltMd = `${siteConfig.siteUrl}/${mdRelPath}`
    if (inspection.head.markdownAlternate !== expectedAltMd) {
      errors.push(
        `${contract.label} ${routePath} alternate markdown link mismatch: expected "${expectedAltMd}", got ${JSON.stringify(inspection.head.markdownAlternate)}`,
      )
    }
  }

  const missingJsonLd = contract.requiredJsonLdTypes.some(
    (type) => !inspection.jsonLdTypes.has(type),
  )
  if (missingJsonLd) {
    errors.push(
      `${contract.label} ${routePath} missing ${contract.requiredJsonLdTypes.join("/")} JSON-LD`,
    )
  }
}

function auditPublicRoutes({
  snapshot,
  expectedRoutes,
  siteConfig,
  indexable,
  stats,
  errors,
}) {
  const publicHtmlFiles = snapshot.files.filter((f) => {
    if (!f.relPosix.endsWith(".html")) return false
    if (f.relPosix === "404.html" || f.relPosix === "__spa-fallback.html")
      return false
    const topDir = f.relPosix.split("/")[0] ?? ""
    return !EXCLUDED_PUBLIC_HTML_TOP_DIRS.has(topDir)
  })

  const expectedSitemapLocs = new Set()
  const emittedRoutes = new Set()
  const inspectedPublicRoutes = new Map()
  const linkedCssRelPaths = new Set()
  const expectedRobotsMeta = indexable ? "index, follow" : "noindex, nofollow"

  for (const htmlFile of publicHtmlFiles) {
    const routePath = htmlRelPathToRoutePath(htmlFile.relPosix)
    if (!routePath) continue
    stats.publicHtmlRoutes += 1
    emittedRoutes.add(routePath)

    const expectedCanonical = `${siteConfig.siteUrl}${routePath}`
    expectedSitemapLocs.add(expectedCanonical)

    const html = snapshot.readUtf8(htmlFile.relPosix)
    if (html === null) continue
    auditRetiredComponentSlugs(html, htmlFile.relPosix, errors)

    const inspection = inspectHtmlDocument(html)
    inspectedPublicRoutes.set(routePath, inspection)
    for (const cssRel of inspection.linkedAssetStylesheets) {
      linkedCssRelPaths.add(cssRel)
    }
    auditAntiFoucStatus(inspection.antiFouc, routePath, errors)

    if (inspection.head.robots !== expectedRobotsMeta) {
      errors.push(
        `Route ${routePath} robots meta mismatch: expected "${expectedRobotsMeta}", got ${JSON.stringify(inspection.head.robots)}`,
      )
    }

    if (inspection.head.canonical !== expectedCanonical) {
      errors.push(
        `Route ${routePath} canonical mismatch: expected "${expectedCanonical}", got ${JSON.stringify(inspection.head.canonical)}`,
      )
    }

    const ogRelPath = routePathToOgRelPath(routePath)
    if (!snapshot.hasFile(ogRelPath)) {
      errors.push(`Route ${routePath} missing OG image file /${ogRelPath}`)
    }
    const ogImgContent = inspection.head.og["og:image"]
    const expectedOgUrl = `${siteConfig.siteUrl}/${ogRelPath}`
    if (ogImgContent !== expectedOgUrl) {
      errors.push(
        `Route ${routePath} og:image mismatch: expected "${expectedOgUrl}", got ${JSON.stringify(ogImgContent)}`,
      )
    }

    auditPublicRouteFamilyContract({
      routePath,
      inspection,
      snapshot,
      siteConfig,
      errors,
    })
  }

  for (const requiredRoute of expectedRoutes) {
    if (!emittedRoutes.has(requiredRoute)) {
      errors.push(`Missing required route ${requiredRoute}`)
    }
  }

  const sitemapXml = snapshot.readUtf8("sitemap.xml")
  if (sitemapXml === null) {
    errors.push("Missing /sitemap.xml")
  } else {
    auditRetiredComponentSlugs(sitemapXml, "sitemap.xml", errors)
    const actualLocs = new Set()
    for (const match of sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      actualLocs.add(match[1].trim())
    }
    stats.sitemapUrls = actualLocs.size

    for (const expected of expectedSitemapLocs) {
      if (!actualLocs.has(expected)) {
        errors.push(`sitemap.xml missing indexable route ${expected}`)
      }
    }
    for (const actual of actualLocs) {
      if (!expectedSitemapLocs.has(actual)) {
        errors.push(
          `sitemap.xml contains unexpected/non-indexable URL ${actual}`,
        )
      }
    }
  }

  return { linkedCssRelPaths, inspectedPublicRoutes, emittedRoutes }
}

function auditRobots(snapshot, siteConfig, indexable, errors) {
  const actualRobots = snapshot.readUtf8("robots.txt")
  if (actualRobots === null) {
    errors.push("Missing /robots.txt")
  } else {
    const expectedRobotsTxt = indexable
      ? `User-agent: *\nAllow: /\n\nSitemap: ${siteConfig.siteUrl}/sitemap.xml\n`
      : "User-agent: *\nDisallow: /\n"
    if (actualRobots !== expectedRobotsTxt) {
      errors.push(
        `robots.txt mismatch for SITE_ENV="${siteConfig.siteEnv}" SITE_URL="${siteConfig.siteUrl}"`,
      )
    }
  }
}

export function auditStaticBuild(options = {}) {
  const clientDir = options.clientDir ?? DEFAULT_CLIENT_DIR
  const isDefaultBuild =
    path.resolve(clientDir) === path.resolve(DEFAULT_CLIENT_DIR)
  const siteConfig = resolveSiteConfigFromEnv(options.env ?? process.env)
  const indexable = isIndexableSite(siteConfig)
  const errors = []

  const defaultInventory = isDefaultBuild
    ? deriveDefaultExpectedInventory(ROOT_DIR)
    : null

  const expectedRoutes = options.expectedRoutes
    ? [...options.expectedRoutes]
    : defaultInventory
      ? defaultInventory.expectedRoutes
      : CORE_PUBLIC_ROUTES

  const expectedPreviewRoutes = options.expectedPreviewRoutes
    ? [...options.expectedPreviewRoutes]
    : defaultInventory
      ? defaultInventory.expectedPreviewRoutes
      : null

  const expectedRegistryItems = options.expectedRegistryItems
    ? [...options.expectedRegistryItems]
    : defaultInventory
      ? defaultInventory.expectedRegistryItems
      : null

  const stats = {
    totalFiles: 0,
    maxFileBytes: 0,
    ogCount: 0,
    totalOgBytes: 0,
    sitemapUrls: 0,
    publicHtmlRoutes: 0,
    markdownFiles: 0,
    registryItems: 0,
  }

  if (!fs.existsSync(clientDir)) {
    return {
      ok: false,
      errors: [`Missing static build output directory: ${clientDir}`],
      stats,
    }
  }

  const snapshot = createStaticBuildSnapshot(clientDir)
  stats.totalFiles = snapshot.files.length

  auditOutputFiles(snapshot.files, expectedRoutes, stats, errors)
  const inspected404 = auditStatic404(snapshot, errors)
  auditRegistry({
    snapshot,
    expectedRegistryItems,
    siteConfig,
    stats,
    errors,
  })
  auditTextArtifacts(snapshot, stats, errors)
  auditOgImages(snapshot, stats, errors)
  const { inspectedPreviewRoutes } = auditPreviews(
    snapshot,
    expectedPreviewRoutes,
    errors,
  )
  const { linkedCssRelPaths, inspectedPublicRoutes, emittedRoutes } =
    auditPublicRoutes({
      snapshot,
      expectedRoutes,
      siteConfig,
      indexable,
      stats,
      errors,
    })
  auditRobots(snapshot, siteConfig, indexable, errors)
  auditHeadersFile(snapshot, errors)
  auditRedirectsFile(snapshot, emittedRoutes, inspectedPublicRoutes, errors)

  auditBuiltCssThemeTokens(snapshot, linkedCssRelPaths, errors)

  auditLazyChunkIsolation(snapshot, inspectedPublicRoutes, errors)
  auditBuiltHtmlLinks({
    snapshot,
    inspectedPublicRoutes,
    inspectedPreviewRoutes,
    inspected404,
    errors,
  })

  return {
    ok: errors.length === 0,
    errors,
    stats,
  }
}

const isMainModule =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMainModule) {
  const result = auditStaticBuild()
  if (!result.ok) {
    for (const error of result.errors) {
      console.error(`[audit:build] ${error}`)
    }
    process.exitCode = 1
  } else {
    console.log(
      `[audit:build] PASSED: ${result.stats.totalFiles} files (max ${Math.round(result.stats.maxFileBytes / 1024)} KiB), ${result.stats.publicHtmlRoutes} routes, ${result.stats.sitemapUrls} sitemap URLs, ${result.stats.ogCount} OG PNGs (${Math.round(result.stats.totalOgBytes / 1024)} KiB), ${result.stats.markdownFiles} Markdown files, ${result.stats.registryItems} registry items.`,
    )
  }
}
