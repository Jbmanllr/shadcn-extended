import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { findUnexpandedCustomTags } from "../src/build/custom-mdx-tags.mjs"
import { validatePngBuffer } from "../src/lib/seo/png-validator.ts"
import {
  isIndexableSite,
  resolveSiteConfigFromEnv,
} from "../src/lib/site-config-core.mjs"
import {
  auditBuiltCssThemeTokens,
  extractLinkedAssetStylesheets,
} from "./lib/css-token-audit.mjs"
import {
  CORE_PUBLIC_ROUTES,
  deriveDefaultExpectedInventory,
  RECIPE_DETAIL_ROUTES,
} from "./lib/expected-routes.mjs"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DOCS_DIR = path.resolve(SCRIPT_DIR, "..")
export const ROOT_DIR = path.resolve(DOCS_DIR, "..", "..")
export const DEFAULT_CLIENT_DIR = path.join(DOCS_DIR, "build", "client")

const LEGACY_GITHUB_PREFIX = "Jbmanllr/systheme/"
const NEW_GITHUB_PREFIX = "Jbmanllr/shadcn-extended/"
const NEW_GITHUB_CLI_LEAK_RE = /(?<!github\.com\/)Jbmanllr\/shadcn-extended\//
const RETIRED_COMPONENT_SLUG_RE =
  /(?:^|[^a-z0-9-])(systheme-(?:action-bar|alert-dialog|breadcrumb|combobox|command-dialog|command|context-menu|date-picker|date-range-picker|date-time-picker|dialog|dropdown-menu|faceted-filter|filters|hover-card|inspector|menubar|navigation-menu|popover|select|sheet|time-picker|time-range-picker)(?:-demo)?)(?=$|[^a-z0-9-])/g
const CLOUDFLARE_MAX_FILES = 20_000
const CLOUDFLARE_MAX_FILE_BYTES = 25 * 1024 * 1024
const CLOUDFLARE_MAX_HEADER_RULES = 100
const EXPECTED_HEADER_RULE_COUNT = 12
const OG_WIDTH = 1200
const OG_HEIGHT = 630
const OG_MAX_BYTES_PER_IMAGE = 100 * 1024
const OG_MAX_TOTAL_BYTES = 3 * 1024 * 1024

const EXCLUDED_PUBLIC_HTML_TOP_DIRS = new Set([
  "assets",
  "r",
  "og",
  "api",
  "preview",
  "404",
])

const EAGER_ISOLATION_ROUTE_PATHS = ["/", "/components", "/playgrounds"]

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
  if (content.includes(NEW_GITHUB_PREFIX)) {
    errors.push(`GitHub fallback leak "${NEW_GITHUB_PREFIX}" in /${relPath}`)
  }
  auditRetiredComponentSlugs(content, relPath, errors)
}

function auditMarkdownGithubPrefixes(content, relPath, errors) {
  if (content.includes(LEGACY_GITHUB_PREFIX)) {
    errors.push(
      `Legacy GitHub prefix leak "${LEGACY_GITHUB_PREFIX}" in /${relPath}`,
    )
  }
  if (NEW_GITHUB_CLI_LEAK_RE.test(content)) {
    errors.push(`GitHub CLI prefix leak "${NEW_GITHUB_PREFIX}" in /${relPath}`)
  }
  auditRetiredComponentSlugs(content, relPath, errors)
}

function toPosix(relPath) {
  return relPath.split(path.sep).join("/")
}

function walkAllFiles(rootDir, currentDir = rootDir, results = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      walkAllFiles(rootDir, fullPath, results)
    } else if (entry.isFile()) {
      const stat = fs.statSync(fullPath)
      results.push({
        fullPath,
        relPosix: toPosix(path.relative(rootDir, fullPath)),
        size: stat.size,
      })
    }
  }
  return results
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

function parseTagAttributes(tagContent) {
  const attrs = {}
  const attrRe =
    /([a-zA-Z_:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let match
  while ((match = attrRe.exec(tagContent)) !== null) {
    const key = match[1].toLowerCase()
    attrs[key] = match[2] ?? match[3] ?? match[4] ?? ""
  }
  return attrs
}

function extractHeadMetadata(html) {
  const headMatch = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html)
  const head = headMatch?.[1] ?? html

  const metaTags = []
  for (const match of head.matchAll(/<meta\b([^>]*)>/gi)) {
    metaTags.push(parseTagAttributes(match[1] ?? ""))
  }

  const linkTags = []
  for (const match of head.matchAll(/<link\b([^>]*)>/gi)) {
    linkTags.push(parseTagAttributes(match[1] ?? ""))
  }

  const jsonLdTypes = new Set()
  for (const match of head.matchAll(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
  )) {
    const attrs = parseTagAttributes(match[1] ?? "")
    if (attrs.type === "application/ld+json") {
      try {
        const parsed = JSON.parse(match[2] ?? "")
        if (parsed && typeof parsed["@type"] === "string") {
          jsonLdTypes.add(parsed["@type"])
        }
      } catch {
        // Invalid JSON-LD handled as missing expected type.
      }
    }
  }

  return { head, metaTags, linkTags, jsonLdTypes }
}

function auditAntiFoucHeadScript(headHtml, routePath, errors) {
  let bootScriptIndex = -1
  for (const match of headHtml.matchAll(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
  )) {
    const attrs = parseTagAttributes(match[1] ?? "")
    const body = match[2] ?? ""
    const hasSrc = Object.hasOwn(attrs, "src")
    const hasAsync = Object.hasOwn(attrs, "async")
    const hasDefer = Object.hasOwn(attrs, "defer")
    const type = attrs.type?.toLowerCase()
    const isClassicInline =
      !type || type === "text/javascript" || type === "application/javascript"

    if (
      !hasSrc &&
      !hasAsync &&
      !hasDefer &&
      isClassicInline &&
      body.includes("classList.add") &&
      body.includes("colorScheme")
    ) {
      bootScriptIndex = match.index ?? -1
      break
    }
  }

  if (bootScriptIndex < 0) {
    errors.push(
      `Route ${routePath} missing blocking inline <script> anti-FOUC boot snippet in <head>`,
    )
    return
  }

  let firstStylesheetIndex = -1
  for (const match of headHtml.matchAll(/<link\b([^>]*)>/gi)) {
    const attrs = parseTagAttributes(match[1] ?? "")
    if ((attrs.rel ?? "").toLowerCase() === "stylesheet") {
      firstStylesheetIndex = match.index ?? -1
      break
    }
  }

  if (firstStylesheetIndex >= 0 && bootScriptIndex > firstStylesheetIndex) {
    errors.push(
      `Route ${routePath} anti-FOUC inline <script> must appear before <link rel="stylesheet"> in <head>`,
    )
  }
}

function htmlRelPathToRoutePath(relPosix) {
  if (relPosix === "index.html") {
    return "/"
  }
  if (relPosix.endsWith("/index.html")) {
    return `/${relPosix.slice(0, -"/index.html".length)}`
  }
  if (relPosix.endsWith(".html")) {
    return `/${relPosix.slice(0, -".html".length)}`
  }
  return null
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

function extractSameRegistryDepName(dep, siteConfig) {
  if (typeof dep !== "string" || dep.length === 0) {
    return null
  }
  const cleanOrigin = siteConfig.registryOrigin.replace(/\/+$/, "")
  const originPrefix = `${cleanOrigin}/r/`
  if (dep.startsWith(originPrefix) && dep.endsWith(".json")) {
    return dep.slice(originPrefix.length, -".json".length)
  }

  const depPrefix = siteConfig.registryDepPrefix.replace(/\/+$/, "")
  if (
    (depPrefix.startsWith("http://") || depPrefix.startsWith("https://")) &&
    dep.startsWith(`${depPrefix}/`) &&
    dep.endsWith(".json")
  ) {
    return dep.slice(`${depPrefix}/`.length, -".json".length)
  }
  if (depPrefix.startsWith("@") && dep.startsWith(`${depPrefix}/`)) {
    return dep.slice(`${depPrefix}/`.length)
  }
  return null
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

function auditHeadersFile(clientDir, errors) {
  const headersPath = path.join(clientDir, "_headers")
  if (!fs.existsSync(headersPath)) {
    errors.push("Missing build/client/_headers")
    return
  }
  const content = fs.readFileSync(headersPath, "utf8")
  const rules = parseHeadersRules(content)

  if (rules.size > CLOUDFLARE_MAX_HEADER_RULES) {
    errors.push(
      `_headers rule count (${rules.size}) exceeds Cloudflare cap (${CLOUDFLARE_MAX_HEADER_RULES})`,
    )
  }
  if (rules.size !== EXPECTED_HEADER_RULE_COUNT) {
    errors.push(
      `_headers must define exactly ${EXPECTED_HEADER_RULE_COUNT} rules (found ${rules.size})`,
    )
  }

  const requiredPaths = [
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
  ]
  for (const requiredPath of requiredPaths) {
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

function extractEagerAssetScripts(html) {
  const scripts = new Set()
  for (const match of html.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = parseTagAttributes(match[1] ?? "")
    const src = attrs.src ?? ""
    if (src.startsWith("/assets/") && src.endsWith(".js")) {
      scripts.add(src.slice("/assets/".length))
    }
  }
  for (const match of html.matchAll(/<link\b([^>]*)>/gi)) {
    const attrs = parseTagAttributes(match[1] ?? "")
    const rel = attrs.rel ?? ""
    const href = attrs.href ?? ""
    if (
      rel === "modulepreload" &&
      href.startsWith("/assets/") &&
      href.endsWith(".js")
    ) {
      scripts.add(href.slice("/assets/".length))
    }
  }
  return [...scripts]
}

function resolveAssetChunkSpecifier(fromChunk, specifier) {
  if (specifier.startsWith("/assets/")) {
    const normalized = path.posix.normalize(specifier.slice("/assets/".length))
    return normalized.startsWith("../") || normalized === ".."
      ? null
      : normalized
  }
  const fromDir = path.posix.dirname(fromChunk)
  const resolved = path.posix.normalize(
    fromDir === "." ? specifier : path.posix.join(fromDir, specifier),
  )
  return resolved.startsWith("../") ? null : resolved
}

function collectTransitiveStaticJsChunks(
  assetsDir,
  entryChunks,
  chunkCache,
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

    let code = chunkCache.get(chunkName)
    if (code === undefined) {
      const chunkPath = path.join(assetsDir, chunkName)
      if (!fs.existsSync(chunkPath)) {
        chunkCache.set(chunkName, null)
        missingChunks.add(chunkName)
        continue
      }
      code = fs.readFileSync(chunkPath, "utf8")
      chunkCache.set(chunkName, code)
    } else if (code === null) {
      missingChunks.add(chunkName)
      continue
    }

    for (const match of code.matchAll(STATIC_IMPORT_FROM_RE)) {
      const nextChunk = match[1]
        ? resolveAssetChunkSpecifier(chunkName, match[1])
        : null
      if (nextChunk) {
        queue.push(nextChunk)
      }
    }
    for (const match of code.matchAll(STATIC_SIDE_EFFECT_IMPORT_RE)) {
      const nextChunk = match[1]
        ? resolveAssetChunkSpecifier(chunkName, match[1])
        : null
      if (nextChunk) {
        queue.push(nextChunk)
      }
    }
  }

  return visited
}

function auditLazyChunkIsolation(clientDir, emittedRouteHtmlPaths, errors) {
  const assetsDir = path.join(clientDir, "assets")
  const chunkCache = new Map()

  for (const routePath of EAGER_ISOLATION_ROUTE_PATHS) {
    const htmlPath = emittedRouteHtmlPaths.get(routePath)
    if (!htmlPath || !fs.existsSync(htmlPath)) {
      errors.push(
        `Missing required eager-isolation HTML route ${routePath} (cannot verify recharts/shiki isolation)`,
      )
      continue
    }
    const html = fs.readFileSync(htmlPath, "utf8")
    const entryChunks = extractEagerAssetScripts(html)
    const missingChunks = new Set()
    const reachableChunks = collectTransitiveStaticJsChunks(
      assetsDir,
      entryChunks,
      chunkCache,
      missingChunks,
    )

    for (const missingChunk of [...missingChunks].sort()) {
      errors.push(
        `Route ${routePath} references missing static JS chunk "/assets/${missingChunk}"`,
      )
    }

    for (const chunkName of [...reachableChunks].sort()) {
      const code = chunkCache.get(chunkName)
      if (typeof code !== "string") {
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
    const name = extractSameRegistryDepName(dep, siteConfig)
    if (name && !emitted.has(name))
      errors.push(
        `Unresolved same-registry dependency "${dep}" in ${source}: missing /r/${name}.json`,
      )
  }
}

function auditOutputFiles(allFiles, expectedRoutes, stats, errors) {
  // Only recipe detail pages have a loader. Their HTML is required below.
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

function auditStatic404(clientDir, errors) {
  if (fs.existsSync(path.join(clientDir, "404"))) {
    errors.push("Leftover build/client/404/ directory must be deleted")
  }
  if (fs.existsSync(path.join(clientDir, "__spa-fallback.html"))) {
    errors.push("Leftover build/client/__spa-fallback.html must be deleted")
  }
  const static404Path = path.join(clientDir, "404.html")
  if (!fs.existsSync(static404Path)) {
    errors.push("Missing build/client/404.html")
  } else {
    const html404 = fs.readFileSync(static404Path, "utf8")
    if (!html404.includes('data-static-404="true"')) {
      errors.push('404.html missing data-static-404="true" attribute')
    }
    const { metaTags, linkTags } = extractHeadMetadata(html404)
    const robots = metaTags.find((m) => m.name === "robots")?.content
    if (robots !== "noindex, nofollow") {
      errors.push(
        `404.html must emit noindex, nofollow (got ${JSON.stringify(robots)})`,
      )
    }
    if (linkTags.some((l) => l.rel === "canonical")) {
      errors.push('404.html must omit <link rel="canonical">')
    }
  }
}

function auditRegistry({
  clientDir,
  allFiles,
  expectedRegistryItems,
  siteConfig,
  stats,
  errors,
}) {
  const emittedRegistryItemNames = new Set()
  const rItemFiles = allFiles.filter(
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

  const rootRegistryPath = path.join(clientDir, "registry.json")
  const rRegistryPath = path.join(clientDir, "r", "registry.json")
  const indexItemNames = new Set()
  if (!fs.existsSync(rootRegistryPath) || !fs.existsSync(rRegistryPath)) {
    errors.push("Missing /registry.json or /r/registry.json")
  } else {
    const rootBuf = fs.readFileSync(rootRegistryPath)
    const rBuf = fs.readFileSync(rRegistryPath)
    if (Buffer.compare(rootBuf, rBuf) !== 0) {
      errors.push("/registry.json must be byte-identical to /r/registry.json")
    }
    const rootText = rootBuf.toString("utf8")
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
          const itemPath = path.join(clientDir, "r", `${item.name}.json`)
          if (!fs.existsSync(itemPath)) {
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

  for (const file of allFiles) {
    if (file.relPosix.startsWith("r/") && file.relPosix.endsWith(".json")) {
      const content = fs.readFileSync(file.fullPath, "utf8")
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

function auditTextArtifacts(clientDir, allFiles, stats, errors) {
  const searchJsonPath = path.join(clientDir, "api", "search.json")
  if (!fs.existsSync(searchJsonPath)) {
    errors.push("Missing /api/search.json")
  } else {
    const searchJsonContent = fs.readFileSync(searchJsonPath, "utf8")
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
    const fullPath = path.join(clientDir, textArtifact)
    if (!fs.existsSync(fullPath)) {
      errors.push(`Missing /${textArtifact}`)
      continue
    }
    auditedTextArtifacts.add(textArtifact)
    const content = fs.readFileSync(fullPath, "utf8")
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

  const markdownFiles = allFiles.filter((f) => f.relPosix.endsWith(".md"))
  stats.markdownFiles = markdownFiles.length
  for (const mdFile of markdownFiles) {
    if (auditedTextArtifacts.has(mdFile.relPosix)) {
      continue
    }
    const content = fs.readFileSync(mdFile.fullPath, "utf8")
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

function auditOgImages(allFiles, stats, errors) {
  const ogFiles = allFiles.filter(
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
    const pngInfo = validatePngBuffer(fs.readFileSync(ogFile.fullPath))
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

function auditPreviews(allFiles, expectedPreviewRoutes, errors) {
  const previewHtmlFiles = allFiles.filter(
    (f) => f.relPosix.startsWith("preview/") && f.relPosix.endsWith(".html"),
  )
  const emittedPreviewRoutes = new Set()
  if (previewHtmlFiles.length === 0) {
    errors.push("Missing prerendered /preview/* HTML routes (found 0)")
  }
  for (const previewFile of previewHtmlFiles) {
    const previewRoute = htmlRelPathToRoutePath(previewFile.relPosix)
    if (previewRoute) {
      emittedPreviewRoutes.add(previewRoute)
    }
    const html = fs.readFileSync(previewFile.fullPath, "utf8")
    auditRetiredComponentSlugs(html, previewFile.relPosix, errors)
    const { metaTags, linkTags } = extractHeadMetadata(html)
    const robots = metaTags.find((m) => m.name === "robots")?.content
    if (robots !== "noindex, nofollow") {
      errors.push(
        `Preview route /${previewFile.relPosix} must emit noindex, nofollow (got ${JSON.stringify(robots)})`,
      )
    }
    if (linkTags.some((l) => l.rel === "canonical")) {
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
}

function auditPublicRoutes({
  clientDir,
  allFiles,
  expectedRoutes,
  siteConfig,
  indexable,
  stats,
  errors,
}) {
  const publicHtmlFiles = allFiles.filter((f) => {
    if (!f.relPosix.endsWith(".html")) return false
    if (f.relPosix === "404.html" || f.relPosix === "__spa-fallback.html")
      return false
    const topDir = f.relPosix.split("/")[0] ?? ""
    return !EXCLUDED_PUBLIC_HTML_TOP_DIRS.has(topDir)
  })

  const expectedSitemapLocs = new Set()
  const emittedRoutes = new Set()
  const emittedRouteHtmlPaths = new Map()
  const linkedCssRelPaths = new Set()
  const expectedRobotsMeta = indexable ? "index, follow" : "noindex, nofollow"

  for (const htmlFile of publicHtmlFiles) {
    const routePath = htmlRelPathToRoutePath(htmlFile.relPosix)
    if (!routePath) continue
    stats.publicHtmlRoutes += 1
    emittedRoutes.add(routePath)
    emittedRouteHtmlPaths.set(routePath, htmlFile.fullPath)

    const expectedCanonical = `${siteConfig.siteUrl}${routePath}`
    expectedSitemapLocs.add(expectedCanonical)

    const html = fs.readFileSync(htmlFile.fullPath, "utf8")
    auditRetiredComponentSlugs(html, htmlFile.relPosix, errors)
    for (const cssRel of extractLinkedAssetStylesheets(html)) {
      linkedCssRelPaths.add(cssRel)
    }
    const { head, metaTags, linkTags, jsonLdTypes } = extractHeadMetadata(html)
    auditAntiFoucHeadScript(head, routePath, errors)

    const robots = metaTags.find((m) => m.name === "robots")?.content
    if (robots !== expectedRobotsMeta) {
      errors.push(
        `Route ${routePath} robots meta mismatch: expected "${expectedRobotsMeta}", got ${JSON.stringify(robots)}`,
      )
    }

    const canonicalHref = linkTags.find((l) => l.rel === "canonical")?.href
    if (canonicalHref !== expectedCanonical) {
      errors.push(
        `Route ${routePath} canonical mismatch: expected "${expectedCanonical}", got ${JSON.stringify(canonicalHref)}`,
      )
    }

    const ogRelPath = routePathToOgRelPath(routePath)
    if (!fs.existsSync(path.join(clientDir, ogRelPath))) {
      errors.push(`Route ${routePath} missing OG image file /${ogRelPath}`)
    }
    const ogImgContent = metaTags.find(
      (m) => m.property === "og:image",
    )?.content
    const expectedOgUrl = `${siteConfig.siteUrl}/${ogRelPath}`
    if (ogImgContent !== expectedOgUrl) {
      errors.push(
        `Route ${routePath} og:image mismatch: expected "${expectedOgUrl}", got ${JSON.stringify(ogImgContent)}`,
      )
    }

    if (routePath === "/docs" || routePath.startsWith("/docs/")) {
      const mdRelPath =
        routePath === "/docs" ? "docs.md" : `${routePath.slice(1)}.md`
      if (!fs.existsSync(path.join(clientDir, mdRelPath))) {
        errors.push(`Docs route ${routePath} missing companion /${mdRelPath}`)
      }
      const altMd = linkTags.find(
        (l) => l.rel === "alternate" && l.type === "text/markdown",
      )?.href
      const expectedAltMd = `${siteConfig.siteUrl}/${mdRelPath}`
      if (altMd !== expectedAltMd) {
        errors.push(
          `Docs route ${routePath} alternate markdown link mismatch: expected "${expectedAltMd}", got ${JSON.stringify(altMd)}`,
        )
      }
      if (
        !jsonLdTypes.has("TechArticle") ||
        !jsonLdTypes.has("BreadcrumbList")
      ) {
        errors.push(
          `Docs route ${routePath} missing TechArticle/BreadcrumbList JSON-LD`,
        )
      }
    } else if (routePath === "/") {
      if (
        !jsonLdTypes.has("WebSite") ||
        !jsonLdTypes.has("SoftwareSourceCode")
      ) {
        errors.push("Home route / missing WebSite/SoftwareSourceCode JSON-LD")
      }
    } else if (routePath === "/components") {
      if (
        !jsonLdTypes.has("CollectionPage") ||
        !jsonLdTypes.has("BreadcrumbList")
      ) {
        errors.push("/components missing CollectionPage/BreadcrumbList JSON-LD")
      }
    } else if (
      routePath === "/playgrounds" ||
      routePath.startsWith("/playgrounds/")
    ) {
      if (
        !jsonLdTypes.has("WebApplication") ||
        !jsonLdTypes.has("BreadcrumbList")
      ) {
        errors.push(
          `Playground route ${routePath} missing WebApplication/BreadcrumbList JSON-LD`,
        )
      }
    }
  }

  for (const requiredRoute of expectedRoutes) {
    if (!emittedRoutes.has(requiredRoute)) {
      errors.push(`Missing required route ${requiredRoute}`)
    }
  }

  const sitemapPath = path.join(clientDir, "sitemap.xml")
  if (!fs.existsSync(sitemapPath)) {
    errors.push("Missing /sitemap.xml")
  } else {
    const sitemapXml = fs.readFileSync(sitemapPath, "utf8")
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

  return { linkedCssRelPaths, emittedRouteHtmlPaths }
}

function auditRobots(clientDir, siteConfig, indexable, errors) {
  const robotsPath = path.join(clientDir, "robots.txt")
  if (!fs.existsSync(robotsPath)) {
    errors.push("Missing /robots.txt")
  } else {
    const actualRobots = fs.readFileSync(robotsPath, "utf8")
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

  const allFiles = walkAllFiles(clientDir)
  stats.totalFiles = allFiles.length

  auditOutputFiles(allFiles, expectedRoutes, stats, errors)
  auditStatic404(clientDir, errors)
  auditRegistry({
    clientDir,
    allFiles,
    expectedRegistryItems,
    siteConfig,
    stats,
    errors,
  })
  auditTextArtifacts(clientDir, allFiles, stats, errors)
  auditOgImages(allFiles, stats, errors)
  auditPreviews(allFiles, expectedPreviewRoutes, errors)
  const { linkedCssRelPaths, emittedRouteHtmlPaths } = auditPublicRoutes({
    clientDir,
    allFiles,
    expectedRoutes,
    siteConfig,
    indexable,
    stats,
    errors,
  })
  auditRobots(clientDir, siteConfig, indexable, errors)
  auditHeadersFile(clientDir, errors)

  auditBuiltCssThemeTokens(allFiles, linkedCssRelPaths, errors)

  auditLazyChunkIsolation(clientDir, emittedRouteHtmlPaths, errors)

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
