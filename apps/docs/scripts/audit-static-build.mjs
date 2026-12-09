import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { findUnexpandedCustomTags } from "../src/build/custom-mdx-tags.mjs"
import {
  isIndexableSite,
  resolveSiteConfigFromEnv,
} from "../src/lib/site-config-core.mjs"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DOCS_DIR = path.resolve(SCRIPT_DIR, "..")
export const DEFAULT_CLIENT_DIR = path.join(DOCS_DIR, "build", "client")

const LEGACY_GITHUB_PREFIX = "Jbmanllr/shadcn-extended/"
const NEW_GITHUB_PREFIX = "Jbmanllr/systheme/"
const NEW_GITHUB_CLI_LEAK_RE = /(?<!github\.com\/)Jbmanllr\/systheme\//
const CLOUDFLARE_MAX_FILES = 20_000
const CLOUDFLARE_MAX_FILE_BYTES = 25 * 1024 * 1024
const CLOUDFLARE_MAX_HEADER_RULES = 100
const EXPECTED_HEADER_RULE_COUNT = 12
const OG_WIDTH = 1200
const OG_HEIGHT = 630
const OG_MAX_BYTES_PER_IMAGE = 100 * 1024
const OG_MAX_TOTAL_BYTES = 3 * 1024 * 1024
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

const EXCLUDED_PUBLIC_HTML_TOP_DIRS = new Set([
  "assets",
  "r",
  "og",
  "api",
  "preview",
  "404",
])

const TAILWIND_THEME_TOKEN_RE =
  /^--(spacing|text-|radius-|font-|tracking-|leading-|shadow-|inset-shadow-|drop-shadow-|blur-|color-|breakpoint-|container-|ease-|animate-)/

// Stock shadcn/ui ChartTooltipContent sets `--color-bg` and `--color-border`
// inline per series swatch and references them via Tailwind arbitrary variable
// utilities (`bg-(--color-bg)`, `border-(--color-border)`).
const RUNTIME_INLINE_THEME_VARS = new Set(["--color-bg", "--color-border"])

const REQUIRED_FAMILY_ROUTES = [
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
]

const EAGER_ISOLATION_ROUTES = [
  { routePath: "/", htmlRelPath: "index.html" },
  { routePath: "/components", htmlRelPath: "components/index.html" },
  { routePath: "/families", htmlRelPath: "families/index.html" },
]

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
  /(?:^|[;}\n]|\*\/)\s*(?:import|export)(?:\s+|\s*(?=[{*]))[^"'();=]*?\bfrom\s*["'](\.\.?\/[^"']+\.js)["']/gm
const STATIC_SIDE_EFFECT_IMPORT_RE =
  /(?:^|[;}\n]|\*\/)\s*import\s*["'](\.\.?\/[^"']+\.js)["']/gm

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "")
}

function auditBuiltCssThemeTokens(allFiles, errors) {
  const cssFiles = allFiles.filter(
    (entry) =>
      entry.relPosix.startsWith("assets/") && entry.relPosix.endsWith(".css"),
  )
  if (cssFiles.length === 0) {
    return
  }

  const declaredVars = new Set()
  const parsedFiles = cssFiles.map((entry) => {
    const cleaned = stripCssComments(fs.readFileSync(entry.fullPath, "utf8"))
    for (const m of cleaned.matchAll(/(?:^|[{;,\s])(--[A-Za-z0-9_-]+)\s*:/g)) {
      declaredVars.add(m[1])
    }
    for (const m of cleaned.matchAll(/@property\s+(--[A-Za-z0-9_-]+)\b/g)) {
      declaredVars.add(m[1])
    }
    return { relPosix: entry.relPosix, cleaned }
  })

  for (const { relPosix, cleaned } of parsedFiles) {
    const missing = new Set()
    for (const m of cleaned.matchAll(/\bvar\(\s*(--[A-Za-z0-9_-]+)/g)) {
      const name = m[1]
      if (
        !TAILWIND_THEME_TOKEN_RE.test(name) ||
        declaredVars.has(name) ||
        RUNTIME_INLINE_THEME_VARS.has(name)
      ) {
        continue
      }
      let depth = 1
      let hasTopLevelComma = false
      for (
        let i = m.index + m[0].length;
        i < cleaned.length && depth > 0;
        i += 1
      ) {
        const ch = cleaned[i]
        if (ch === "(") {
          depth += 1
        } else if (ch === ")") {
          depth -= 1
        } else if (ch === "," && depth === 1) {
          hasTopLevelComma = true
          break
        }
      }
      if (!hasTopLevelComma) {
        missing.add(name)
      }
    }
    if (missing.size > 0) {
      errors.push(
        `Built stylesheet ${relPosix} references undeclared Tailwind theme tokens without fallback: ${[...missing].sort().join(", ")}`,
      )
    }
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
  const attrRe = /([a-zA-Z_:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  let match
  while ((match = attrRe.exec(tagContent)) !== null) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? ""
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

  return { metaTags, linkTags, jsonLdTypes }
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

function readPngDimensions(buffer) {
  if (buffer.byteLength < 24) {
    return { valid: false, width: 0, height: 0 }
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (buffer[i] !== PNG_SIGNATURE[i]) {
      return { valid: false, width: 0, height: 0 }
    }
  }
  const ihdr = buffer.subarray(12, 16).toString("ascii")
  if (ihdr !== "IHDR") {
    return { valid: false, width: 0, height: 0 }
  }
  return {
    valid: true,
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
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
    "/docs/*.md",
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

  const previewRules = rules.get("/preview/*") ?? []
  for (const expectedLine of [
    "X-Robots-Tag: noindex, nofollow",
    "X-Frame-Options: SAMEORIGIN",
    "Content-Security-Policy: frame-ancestors 'self'",
  ]) {
    if (!previewRules.includes(expectedLine)) {
      errors.push(`_headers /preview/* missing "${expectedLine}"`)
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

function resolveRelativeAssetChunk(fromChunk, specifier) {
  const fromDir = path.posix.dirname(fromChunk)
  const resolved = path.posix.normalize(
    fromDir === "." ? specifier : path.posix.join(fromDir, specifier),
  )
  return resolved.startsWith("../") ? null : resolved
}

function collectTransitiveStaticJsChunks(assetsDir, entryChunks, chunkCache) {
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
      code = fs.existsSync(chunkPath) ? fs.readFileSync(chunkPath, "utf8") : ""
      chunkCache.set(chunkName, code)
    }

    for (const match of code.matchAll(STATIC_IMPORT_FROM_RE)) {
      const nextChunk = match[1]
        ? resolveRelativeAssetChunk(chunkName, match[1])
        : null
      if (nextChunk) {
        queue.push(nextChunk)
      }
    }
    for (const match of code.matchAll(STATIC_SIDE_EFFECT_IMPORT_RE)) {
      const nextChunk = match[1]
        ? resolveRelativeAssetChunk(chunkName, match[1])
        : null
      if (nextChunk) {
        queue.push(nextChunk)
      }
    }
  }

  return visited
}

function auditLazyChunkIsolation(clientDir, errors) {
  const assetsDir = path.join(clientDir, "assets")
  const chunkCache = new Map()

  for (const { routePath, htmlRelPath } of EAGER_ISOLATION_ROUTES) {
    const htmlPath = path.join(clientDir, htmlRelPath)
    if (!fs.existsSync(htmlPath)) {
      continue
    }
    const html = fs.readFileSync(htmlPath, "utf8")
    const entryChunks = extractEagerAssetScripts(html)
    const reachableChunks = collectTransitiveStaticJsChunks(
      assetsDir,
      entryChunks,
      chunkCache,
    )

    for (const chunkName of [...reachableChunks].sort()) {
      const code = chunkCache.get(chunkName) ?? ""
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

export function auditStaticBuild(options = {}) {
  const clientDir = options.clientDir ?? DEFAULT_CLIENT_DIR
  const siteConfig = resolveSiteConfigFromEnv(options.env ?? process.env)
  const indexable = isIndexableSite(siteConfig)
  const errors = []

  const stats = {
    totalFiles: 0,
    maxFileBytes: 0,
    ogCount: 0,
    totalOgBytes: 0,
    sitemapUrls: 0,
    publicHtmlRoutes: 0,
    familyRoutes: 0,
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

  // 1. Cloudflare file-count and single-file-size caps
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
    if (
      file.relPosix.endsWith(".data") &&
      !isAllowedRouterDataSidecar(file.relPosix)
    ) {
      errors.push(`Unexpected .data sidecar emitted: ${file.relPosix}`)
    }
  }

  // 2. Static 404 hygiene (zero 404/ dir, zero __spa-fallback.html, valid stamped 404.html)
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

  // 3. Registry parity & zero GitHub leaks
  const rootRegistryPath = path.join(clientDir, "registry.json")
  const rRegistryPath = path.join(clientDir, "r", "registry.json")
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
    try {
      const parsed = JSON.parse(rootText)
      const items = Array.isArray(parsed.items) ? parsed.items : []
      stats.registryItems = items.length
      for (const item of items) {
        if (typeof item?.name !== "string") continue
        const itemPath = path.join(clientDir, "r", `${item.name}.json`)
        if (!fs.existsSync(itemPath)) {
          errors.push(`Missing hosted registry item JSON: /r/${item.name}.json`)
        }
      }
    } catch {
      errors.push("Invalid JSON in /registry.json")
    }
  }

  for (const file of allFiles) {
    if (file.relPosix.startsWith("r/") && file.relPosix.endsWith(".json")) {
      const content = fs.readFileSync(file.fullPath, "utf8")
      auditJsonGithubPrefixes(content, file.relPosix, errors)
    }
  }

  // 4. LLM, search index, dual-prefix leak & Markdown unexpanded tag checks
  const searchJsonPath = path.join(clientDir, "api", "search.json")
  if (!fs.existsSync(searchJsonPath)) {
    errors.push("Missing /api/search.json")
  } else {
    const searchJsonContent = fs.readFileSync(searchJsonPath, "utf8")
    auditMarkdownGithubPrefixes(searchJsonContent, "api/search.json", errors)
    try {
      JSON.parse(searchJsonContent)
    } catch {
      errors.push("Invalid JSON in /api/search.json")
    }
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
    auditMarkdownGithubPrefixes(content, mdFile.relPosix, errors)
    const unexpanded = findUnexpandedCustomTags(content)
    if (unexpanded.length > 0) {
      errors.push(
        `Unexpanded custom MDX tag(s) in /${mdFile.relPosix}: ${unexpanded.join(", ")}`,
      )
    }
  }

  // 5. OG PNG verification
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
    const dims = readPngDimensions(fs.readFileSync(ogFile.fullPath))
    if (!dims.valid || dims.width !== OG_WIDTH || dims.height !== OG_HEIGHT) {
      errors.push(
        `OG PNG /${ogFile.relPosix} must be valid ${OG_WIDTH}x${OG_HEIGHT} PNG (got valid=${dims.valid} ${dims.width}x${dims.height})`,
      )
    }
  }
  stats.totalOgBytes = totalOgBytes
  if (totalOgBytes >= OG_MAX_TOTAL_BYTES) {
    errors.push(
      `Total /og/ size (${totalOgBytes} bytes) must be < 3 MiB (${OG_MAX_TOTAL_BYTES} bytes)`,
    )
  }

  // 6. Preview routes noindex + no canonical
  const previewHtmlFiles = allFiles.filter(
    (f) => f.relPosix.startsWith("preview/") && f.relPosix.endsWith(".html"),
  )
  for (const previewFile of previewHtmlFiles) {
    const html = fs.readFileSync(previewFile.fullPath, "utf8")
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

  // 7. Public HTML routes, canonicals, JSON-LD, markdown alternates, and 1:1 sitemap.xml parity
  const publicHtmlFiles = allFiles.filter((f) => {
    if (!f.relPosix.endsWith(".html")) return false
    if (f.relPosix === "404.html" || f.relPosix === "__spa-fallback.html")
      return false
    const topDir = f.relPosix.split("/")[0] ?? ""
    return !EXCLUDED_PUBLIC_HTML_TOP_DIRS.has(topDir)
  })

  const expectedSitemapLocs = new Set()
  const emittedRoutes = new Set()
  const expectedRobotsMeta = indexable ? "index, follow" : "noindex, nofollow"

  for (const htmlFile of publicHtmlFiles) {
    const routePath = htmlRelPathToRoutePath(htmlFile.relPosix)
    if (!routePath) continue
    stats.publicHtmlRoutes += 1
    emittedRoutes.add(routePath)

    const expectedCanonical = `${siteConfig.siteUrl}${routePath}`
    expectedSitemapLocs.add(expectedCanonical)

    const html = fs.readFileSync(htmlFile.fullPath, "utf8")
    const { metaTags, linkTags, jsonLdTypes } = extractHeadMetadata(html)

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
      routePath === "/families" ||
      routePath.startsWith("/families/")
    ) {
      stats.familyRoutes += 1
      if (
        !jsonLdTypes.has("CollectionPage") ||
        !jsonLdTypes.has("BreadcrumbList")
      ) {
        errors.push(
          `Family route ${routePath} missing CollectionPage/BreadcrumbList JSON-LD`,
        )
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

  for (const requiredFamilyRoute of REQUIRED_FAMILY_ROUTES) {
    if (!emittedRoutes.has(requiredFamilyRoute)) {
      errors.push(`Missing required family route ${requiredFamilyRoute}`)
    }
  }

  const sitemapPath = path.join(clientDir, "sitemap.xml")
  if (!fs.existsSync(sitemapPath)) {
    errors.push("Missing /sitemap.xml")
  } else {
    const sitemapXml = fs.readFileSync(sitemapPath, "utf8")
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

  // 8. /robots.txt contract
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

  // 9. _headers contract
  auditHeadersFile(clientDir, errors)

  // 10. Built assets/*.css Tailwind theme-token declarations
  auditBuiltCssThemeTokens(allFiles, errors)

  // 11. Lazy chunk isolation (/, /components, /families never eagerly load recharts/shiki)
  auditLazyChunkIsolation(clientDir, errors)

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
      `[audit:build] PASSED: ${result.stats.totalFiles} files (max ${Math.round(result.stats.maxFileBytes / 1024)} KiB), ${result.stats.publicHtmlRoutes} routes (${result.stats.familyRoutes} family routes), ${result.stats.sitemapUrls} sitemap URLs, ${result.stats.ogCount} OG PNGs (${Math.round(result.stats.totalOgBytes / 1024)} KiB), ${result.stats.markdownFiles} Markdown files, ${result.stats.registryItems} registry items.`,
    )
  }
}
