import crypto from "node:crypto"
import fs from "node:fs"
import fsPromises from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { render } from "takumi-js"
import { container, text, type Node } from "takumi-js/helpers"
import { Renderer } from "takumi-js/node"

import {
  CATALOG_COMPONENTS,
  CATALOG_HOOKS,
  CATALOG_STATS,
  type CatalogComponentEntry,
  type CatalogHookEntry,
} from "../.generated/catalog.ts"
import {
  EXTENDED_CATEGORY_LABELS,
  FAMILY_ORDER,
  isFamilySlug,
} from "../families/taxonomy.ts"
import {
  getFamilySummary,
  UNIFIED_COUNTS,
} from "../families/unified-catalog.ts"
import {
  isPlaygroundSlug,
  PLAYGROUND_CATALOG_BY_SLUG,
} from "../playgrounds/playground-catalog.ts"
import { normalizePathname, ogImagePath, stripMarkdown } from "./seo.ts"

export const OG_WIDTH = 1200
export const OG_HEIGHT = 630
export const OG_MAX_BYTES_PER_IMAGE = 100 * 1024
export const OG_MAX_TOTAL_BYTES = 3 * 1024 * 1024
export const OG_DEFAULT_CONCURRENCY = 4
export const OG_TEMPLATE_VERSION = 3

export interface OgCardSpec {
  readonly pathname: string
  readonly title: string
  readonly description: string
  readonly eyebrow?: string | undefined
  readonly pills?: readonly string[] | undefined
}

export interface OgGeneratedImage {
  readonly spec: OgCardSpec
  readonly ogPath: string
  readonly hash: string
  readonly cacheHit: boolean
  readonly buffer: Uint8Array
}

export interface OgBatchResult {
  readonly items: readonly OgGeneratedImage[]
  readonly totalBytes: number
  readonly cacheHits: number
  readonly renderedCount: number
  readonly prunedCount: number
}

export type TakumiRenderer = Renderer

export interface OgGeneratorAdapters {
  readonly readFontFile: (fontPath: string) => Promise<Uint8Array>
  readonly createRenderer: (fonts: {
    readonly geist: Uint8Array
    readonly mono: Uint8Array
  }) => Promise<TakumiRenderer>
  readonly renderNode: (
    node: Node,
    renderer: TakumiRenderer,
  ) => Promise<Uint8Array>
}

export interface CreateOgGeneratorOptions {
  readonly cacheDir?: string | undefined
  readonly concurrency?: number | undefined
  readonly readFontFile?: OgGeneratorAdapters["readFontFile"] | undefined
  readonly createRenderer?: OgGeneratorAdapters["createRenderer"] | undefined
  readonly renderNode?: OgGeneratorAdapters["renderNode"] | undefined
}

export interface OgGenerator {
  readonly cacheDir: string
  readonly internals: OgGeneratorAdapters
  renderCard: (spec: OgCardSpec) => Promise<OgGeneratedImage>
  generateBatch: (
    specs: readonly OgCardSpec[],
    options?: { readonly pruneStale?: boolean | undefined },
  ) => Promise<OgBatchResult>
}

const require = createRequire(import.meta.url)

const DEFAULT_CACHE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cache/og",
)

const GEIST_FONT_PATH =
  require.resolve("@fontsource-variable/geist/files/geist-latin-wght-normal.woff2")
const MONO_FONT_PATH =
  require.resolve("@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2")

interface OgAssetFingerprint {
  readonly rendererVersion: string
  readonly fontsHash: string
}

let memoizedOgAssetFingerprint: OgAssetFingerprint | null = null

function findPackageJsonUpward(
  entryPath: string,
  expectedName: string,
): { readonly pkgPath: string; readonly pkg: Record<string, unknown> } | null {
  let currentDir = path.dirname(entryPath)
  while (true) {
    const candidate = path.join(currentDir, "package.json")
    if (fs.existsSync(candidate)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, "utf8")) as Record<
          string,
          unknown
        >
        if (parsed.name === expectedName) {
          return { pkgPath: candidate, pkg: parsed }
        }
      } catch {
        // Continue walking up if a non-matching or unreadable manifest is encountered.
      }
    }
    const parentDir = path.dirname(currentDir)
    if (parentDir === currentDir) {
      return null
    }
    currentDir = parentDir
  }
}

function resolveInstalledRendererVersion(): string {
  const parts: string[] = []
  try {
    const takumiEntry = require.resolve("takumi-js")
    const takumiPkgInfo = findPackageJsonUpward(takumiEntry, "takumi-js")
    if (takumiPkgInfo !== null) {
      const takumiVersion =
        typeof takumiPkgInfo.pkg.version === "string"
          ? takumiPkgInfo.pkg.version
          : "unknown"
      parts.push(`takumi-js@${takumiVersion}`)
      try {
        const takumiRequire = createRequire(takumiPkgInfo.pkgPath)
        const coreEntry = takumiRequire.resolve("@takumi-rs/core")
        const corePkgInfo = findPackageJsonUpward(coreEntry, "@takumi-rs/core")
        if (
          corePkgInfo !== null &&
          typeof corePkgInfo.pkg.version === "string"
        ) {
          parts.push(`@takumi-rs/core@${corePkgInfo.pkg.version}`)
        }
      } catch {
        const deps = takumiPkgInfo.pkg.dependencies as
          Record<string, unknown> | undefined
        if (typeof deps?.["@takumi-rs/core"] === "string") {
          parts.push(`@takumi-rs/core@${deps["@takumi-rs/core"]}`)
        }
      }
    }
  } catch {
    // Fall back to empty version token if package metadata cannot be resolved.
  }
  return parts.length > 0 ? parts.join("|") : "unknown"
}

function getOgAssetFingerprint(): OgAssetFingerprint {
  if (memoizedOgAssetFingerprint === null) {
    const rendererVersion = resolveInstalledRendererVersion()
    const geistBytes = fs.readFileSync(GEIST_FONT_PATH)
    const monoBytes = fs.readFileSync(MONO_FONT_PATH)
    const fontsHash = crypto
      .createHash("sha256")
      .update(geistBytes)
      .update("\0")
      .update(monoBytes)
      .digest("hex")
      .slice(0, 16)
    memoizedOgAssetFingerprint = { rendererVersion, fontsHash }
  }
  return memoizedOgAssetFingerprint
}

function clampText(value: string, maxLength: number): string {
  const normalized = value.replace(/\s+/g, " ").trim()
  if (normalized.length <= maxLength) {
    return normalized
  }
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`
}

export function buildComponentCapabilityPills(
  component: CatalogComponentEntry,
): readonly string[] {
  const pills: string[] = []
  if (component.adaptation === "breakpoint") {
    pills.push(
      component.primaryCategory === "layout"
        ? "Breakpoint Cascade"
        : "4-Edge Responsive",
    )
  } else if (component.adaptation === "hybrid") {
    pills.push("Hybrid Component")
  } else {
    pills.push("Native Surface")
  }

  if (component.usesInputCapability) {
    pills.push("Input Capability")
  }

  pills.push(EXTENDED_CATEGORY_LABELS[component.primaryCategory])
  pills.push(`Tier ${component.tier}`)
  return pills
}

export function buildHookCapabilityPills(
  hook: CatalogHookEntry,
): readonly string[] {
  return ["Hook", `Tier ${hook.tier}`, "Zero Radix"]
}

const COMPONENT_BY_SLUG = new Map(
  CATALOG_COMPONENTS.map((entry) => [entry.name, entry] as const),
)
const HOOK_BY_SLUG = new Map(
  CATALOG_HOOKS.map((entry) => [entry.name, entry] as const),
)

export function resolveOgSpecForPathname(
  pathname: string,
  fallback?: {
    readonly title?: string | undefined
    readonly description?: string | undefined
  },
): OgCardSpec {
  const normalized = normalizePathname(pathname)

  if (normalized === "/") {
    return {
      pathname: "/",
      eyebrow: "REGISTRY",
      title: fallback?.title ?? "Systheme",
      description:
        fallback?.description ??
        `${CATALOG_STATS.publicComponents} adaptive Base UI components and ${CATALOG_STATS.hooks} standalone hooks with zero Radix UI dependencies.`,
      pills: [
        "Native Surface · Drawer · Sheet",
        "Input Capability",
        "Zero Radix",
      ],
    }
  }

  if (normalized === "/components") {
    return {
      pathname: "/components",
      eyebrow: "CATALOG",
      title: fallback?.title ?? "Component Catalog",
      description:
        fallback?.description ??
        `${UNIFIED_COUNTS.total} components (${UNIFIED_COUNTS.extended} extended + ${UNIFIED_COUNTS.stock} stock) across ${FAMILY_ORDER.length} Base UI families.`,
      pills: [
        `${UNIFIED_COUNTS.total} Components`,
        `${FAMILY_ORDER.length} Families`,
        "5 Base UI Styles",
      ],
    }
  }

  if (normalized === "/families") {
    return {
      pathname: "/families",
      eyebrow: "FAMILIES",
      title: fallback?.title ?? "Component Families",
      description:
        fallback?.description ??
        `Browse all ${UNIFIED_COUNTS.total} Base UI components (${UNIFIED_COUNTS.extended} extended + ${UNIFIED_COUNTS.stock} stock shadcn/ui) across ${FAMILY_ORDER.length} unified families.`,
      pills: [
        `${FAMILY_ORDER.length} Families`,
        `${UNIFIED_COUNTS.extended} Extended`,
        `${UNIFIED_COUNTS.stock} Stock`,
        "5 Base UI Styles",
      ],
    }
  }

  if (normalized.startsWith("/families/")) {
    const slug = normalized.slice("/families/".length)
    if (isFamilySlug(slug)) {
      const summary = getFamilySummary(slug)
      const pills: string[] = []
      if (summary.extendedCount > 0) {
        pills.push(`${summary.extendedCount} Extended`)
      }
      pills.push(`${summary.stockCount} Stock`)
      pills.push(`${summary.total} Components`)
      pills.push("Base UI")
      return {
        pathname: normalized,
        eyebrow: "FAMILY",
        title: fallback?.title ?? summary.meta.label,
        description: fallback?.description ?? summary.meta.description,
        pills,
      }
    }
  }

  if (normalized === "/docs") {
    return {
      pathname: "/docs",
      eyebrow: "DOCUMENTATION",
      title: fallback?.title ?? "Documentation",
      description:
        fallback?.description ??
        "Architecture, responsive primitives, and API reference for Systheme.",
      pills: ["Breakpoint", "Selection Commit", "Base UI"],
    }
  }

  if (normalized.startsWith("/components/")) {
    const slug = normalized.slice("/components/".length)
    const component = COMPONENT_BY_SLUG.get(slug)
    if (component) {
      return {
        pathname: normalized,
        eyebrow:
          EXTENDED_CATEGORY_LABELS[component.primaryCategory].toUpperCase(),
        title: component.title,
        description: component.description,
        pills: buildComponentCapabilityPills(component),
      }
    }
  }

  if (normalized.startsWith("/docs/components/")) {
    const slug = normalized.slice("/docs/components/".length)
    const component = COMPONENT_BY_SLUG.get(slug)
    if (component) {
      return {
        pathname: normalized,
        eyebrow:
          EXTENDED_CATEGORY_LABELS[component.primaryCategory].toUpperCase(),
        title: fallback?.title ?? component.title,
        description: fallback?.description ?? component.description,
        pills: buildComponentCapabilityPills(component),
      }
    }
  }

  if (normalized.startsWith("/docs/hooks/")) {
    const slug = normalized.slice("/docs/hooks/".length)
    const hook = HOOK_BY_SLUG.get(slug)
    if (hook) {
      return {
        pathname: normalized,
        eyebrow: "HOOK",
        title: fallback?.title ?? hook.title,
        description: fallback?.description ?? hook.description,
        pills: buildHookCapabilityPills(hook),
      }
    }
  }

  if (normalized === "/playgrounds") {
    return {
      pathname: normalized,
      eyebrow: "PLAYGROUNDS",
      title: fallback?.title ?? "Interactive Playgrounds",
      description:
        fallback?.description ??
        "Full-screen interactive workbenches for Adaptive Composer Studio, 4-edge Navbar, Wall Time & DST, virtualized Faceted Filter, and Resolution Cascade.",
      pills: ["Adaptive Studio", "Navbar", "Time & DST", "Faceted Filter"],
    }
  }

  if (normalized.startsWith("/playgrounds/")) {
    const slug = normalized.slice("/playgrounds/".length)
    const playground = isPlaygroundSlug(slug)
      ? PLAYGROUND_CATALOG_BY_SLUG[slug]
      : undefined
    if (playground) {
      return {
        pathname: normalized,
        eyebrow: "PLAYGROUND",
        title: fallback?.title ?? playground.name,
        description: fallback?.description ?? playground.metaDescription,
        pills: playground.highlights.slice(0, 4),
      }
    }
    const component = COMPONENT_BY_SLUG.get(slug)
    const titleBase = component ? component.title : slug
    return {
      pathname: normalized,
      eyebrow: "PLAYGROUND",
      title: fallback?.title ?? `${titleBase} Playground`,
      description:
        fallback?.description ??
        (component
          ? component.description
          : "Interactive Breakpoint, Edge Direction, and Input Capability simulator."),
      pills: component
        ? buildComponentCapabilityPills(component)
        : ["Breakpoint", "Input Capability"],
    }
  }

  return {
    pathname: normalized,
    eyebrow: normalized.startsWith("/docs") ? "DOCUMENTATION" : "SYSTHEME",
    title: fallback?.title ?? "Systheme",
    description:
      fallback?.description ??
      "Open-source responsive component registry for shadcn/ui targeting @base-ui/react.",
    pills: ["Breakpoint", "Input Capability", "Zero Radix"],
  }
}

export function buildOgNode(spec: OgCardSpec): Node {
  const normalizedPath = normalizePathname(spec.pathname)
  const titleText = clampText(spec.title, 64)
  const descriptionText = clampText(stripMarkdown(spec.description), 165)
  const eyebrowText = (spec.eyebrow ?? "SYSTHEME").toUpperCase()
  const pills = (spec.pills ?? ["Breakpoint", "Base UI"]).slice(0, 4)

  return container({
    style: {
      width: OG_WIDTH,
      height: OG_HEIGHT,
      display: "flex",
      flexDirection: "column",
      padding: 48,
      backgroundColor: "#09090b",
      color: "#fafafa",
      fontFamily: "Geist, sans-serif",
    },
    children: [
      container({
        style: {
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 44,
          backgroundColor: "#09090b",
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: "#27272a",
          borderRadius: 20,
        },
        children: [
          container({
            style: {
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
            },
            children: [
              container({
                style: {
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 14,
                },
                children: [
                  container({
                    style: {
                      width: 24,
                      height: 24,
                      borderRadius: 6,
                      backgroundColor: "#fafafa",
                    },
                  }),
                  text("Systheme", {
                    fontFamily: "JetBrains Mono, monospace",
                    fontSize: 20,
                    fontWeight: 600,
                    color: "#fafafa",
                  }),
                ],
              }),
              container({
                style: {
                  display: "flex",
                  alignItems: "center",
                  paddingTop: 6,
                  paddingBottom: 6,
                  paddingLeft: 14,
                  paddingRight: 14,
                  backgroundColor: "#18181b",
                  borderWidth: 1,
                  borderStyle: "solid",
                  borderColor: "#27272a",
                  borderRadius: 9999,
                },
                children: [
                  text(eyebrowText, {
                    fontFamily: "JetBrains Mono, monospace",
                    fontSize: 14,
                    fontWeight: 500,
                    letterSpacing: "0.08em",
                    color: "#a1a1aa",
                  }),
                ],
              }),
            ],
          }),
          container({
            style: {
              display: "flex",
              flexDirection: "column",
              gap: 18,
              width: "100%",
            },
            children: [
              text(titleText, {
                fontFamily: "Geist, sans-serif",
                fontSize: 56,
                fontWeight: 600,
                lineHeight: 1.12,
                letterSpacing: "-0.03em",
                color: "#fafafa",
              }),
              text(descriptionText, {
                fontFamily: "Geist, sans-serif",
                fontSize: 24,
                fontWeight: 400,
                lineHeight: 1.4,
                color: "#a1a1aa",
                maxWidth: 940,
              }),
            ],
          }),
          container({
            style: {
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              gap: 16,
            },
            children: [
              container({
                style: {
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                },
                children: pills.map((pill) =>
                  container({
                    style: {
                      display: "flex",
                      alignItems: "center",
                      paddingTop: 7,
                      paddingBottom: 7,
                      paddingLeft: 14,
                      paddingRight: 14,
                      backgroundColor: "#18181b",
                      borderWidth: 1,
                      borderStyle: "solid",
                      borderColor: "#27272a",
                      borderRadius: 9999,
                    },
                    children: [
                      text(pill, {
                        fontFamily: "JetBrains Mono, monospace",
                        fontSize: 15,
                        fontWeight: 500,
                        color: "#e4e4e7",
                      }),
                    ],
                  }),
                ),
              }),
              text(normalizedPath, {
                fontFamily: "JetBrains Mono, monospace",
                fontSize: 15,
                fontWeight: 400,
                color: "#71717a",
              }),
            ],
          }),
        ],
      }),
    ],
  })
}

export function computeOgContentHash(spec: OgCardSpec): string {
  const { rendererVersion, fontsHash } = getOgAssetFingerprint()
  const payload = {
    version: OG_TEMPLATE_VERSION,
    rendererVersion,
    fontsHash,
    pathname: normalizePathname(spec.pathname),
    eyebrow: spec.eyebrow ?? "SYSTHEME",
    title: clampText(spec.title, 64),
    description: clampText(stripMarkdown(spec.description), 165),
    pills: [...(spec.pills ?? ["Breakpoint", "Base UI"]).slice(0, 4)],
  }
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 32)
}

async function defaultReadFontFile(fontPath: string): Promise<Uint8Array> {
  return fsPromises.readFile(fontPath)
}

async function defaultCreateRenderer(fonts: {
  readonly geist: Uint8Array
  readonly mono: Uint8Array
}): Promise<TakumiRenderer> {
  const renderer = new Renderer()
  await renderer.registerFont({
    name: "Geist",
    data: fonts.geist,
    style: "normal",
    generic: "sans-serif",
  })
  await renderer.registerFont({
    name: "JetBrains Mono",
    data: fonts.mono,
    style: "normal",
    generic: "monospace",
  })
  return renderer
}

async function defaultRenderNode(
  node: Node,
  renderer: TakumiRenderer,
): Promise<Uint8Array> {
  return render(node, {
    renderer,
    width: OG_WIDTH,
    height: OG_HEIGHT,
    format: "png",
    emoji: "from-font",
    fontFamilies: ["Geist", "JetBrains Mono"],
  })
}

async function writeFileAtomic(
  targetPath: string,
  data: Uint8Array,
): Promise<void> {
  const dir = path.dirname(targetPath)
  await fsPromises.mkdir(dir, { recursive: true })
  const tempPath = `${targetPath}.tmp-${process.pid}-${crypto.randomUUID()}`
  try {
    await fsPromises.writeFile(tempPath, data)
    await fsPromises.rename(tempPath, targetPath)
  } catch (error) {
    await fsPromises.rm(tempPath, { force: true }).catch(() => undefined)
    throw error
  }
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array<R>(items.length)
  let nextIndex = 0

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex
      nextIndex += 1
      results[current] = await worker(items[current], current)
    }
  }

  const workerCount = Math.min(Math.max(1, limit), items.length)
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()))
  return results
}

const STALE_TMP_MAX_AGE_MS = 10 * 60 * 1000
const TMP_PID_RE = /\.tmp-(\d+)-/

function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false
  }
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code
    return code === "EPERM"
  }
}

export async function pruneStaleCacheEntries(
  cacheDir: string,
  activeHashes: ReadonlySet<string>,
  options: { readonly staleTmpMaxAgeMs?: number | undefined } = {},
): Promise<number> {
  let entries: string[]
  try {
    entries = await fsPromises.readdir(cacheDir)
  } catch {
    return 0
  }

  const maxAgeMs = options.staleTmpMaxAgeMs ?? STALE_TMP_MAX_AGE_MS
  const nowMs = Date.now()
  let pruned = 0
  for (const name of entries) {
    if (name.includes(".tmp-")) {
      const fullPath = path.join(cacheDir, name)
      const pidMatch = TMP_PID_RE.exec(name)
      if (pidMatch?.[1]) {
        const pid = Number.parseInt(pidMatch[1], 10)
        if (pid === process.pid || isProcessAlive(pid)) {
          continue
        }
      }
      try {
        const stat = await fsPromises.stat(fullPath)
        if (nowMs - stat.mtimeMs < maxAgeMs) {
          continue
        }
      } catch {
        continue
      }
      await fsPromises.rm(fullPath, { force: true })
      continue
    }
    if (!name.endsWith(".png")) {
      continue
    }
    const hash = name.slice(0, -".png".length)
    if (!activeHashes.has(hash)) {
      await fsPromises.rm(path.join(cacheDir, name), { force: true })
      pruned += 1
    }
  }
  return pruned
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const
const PNG_VALID_BIT_DEPTHS = new Map<number, ReadonlySet<number>>([
  [0, new Set([1, 2, 4, 8, 16])],
  [2, new Set([8, 16])],
  [3, new Set([1, 2, 4, 8])],
  [4, new Set([8, 16])],
  [6, new Set([8, 16])],
])

const PNG_CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function computePngCrc32(
  bytes: Uint8Array,
  start: number,
  end: number,
): number {
  let c = 0xffffffff
  for (let i = start; i < end; i += 1) {
    c = (PNG_CRC32_TABLE[(c ^ bytes[i]!) & 0xff] ?? 0) ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function isValidCachedOgPng(buffer: Uint8Array): boolean {
  if (
    buffer.byteLength < 8 + 12 + 13 + 12 ||
    buffer.byteLength > OG_MAX_BYTES_PER_IMAGE
  ) {
    return false
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (buffer[i] !== PNG_SIGNATURE[i]) {
      return false
    }
  }

  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  let offset = 8
  let chunkIndex = 0
  let hasIdat = false
  let sawIend = false

  while (offset < buffer.byteLength) {
    if (offset + 12 > buffer.byteLength) {
      return false
    }
    const length = view.getUint32(offset, false)
    const type = String.fromCharCode(
      buffer[offset + 4]!,
      buffer[offset + 5]!,
      buffer[offset + 6]!,
      buffer[offset + 7]!,
    )
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    const crcOffset = dataEnd
    if (crcOffset + 4 > buffer.byteLength) {
      return false
    }
    const expectedCrc = view.getUint32(crcOffset, false)
    if (computePngCrc32(buffer, offset + 4, dataEnd) !== expectedCrc) {
      return false
    }

    if (chunkIndex === 0) {
      if (type !== "IHDR" || length !== 13) {
        return false
      }
      const width = view.getUint32(dataStart, false)
      const height = view.getUint32(dataStart + 4, false)
      const bitDepth = buffer[dataStart + 8]!
      const colorType = buffer[dataStart + 9]!
      const compression = buffer[dataStart + 10]!
      const filter = buffer[dataStart + 11]!
      const interlace = buffer[dataStart + 12]!
      const allowedDepths = PNG_VALID_BIT_DEPTHS.get(colorType)
      if (
        width !== OG_WIDTH ||
        height !== OG_HEIGHT ||
        !allowedDepths?.has(bitDepth) ||
        compression !== 0 ||
        filter !== 0 ||
        (interlace !== 0 && interlace !== 1)
      ) {
        return false
      }
    } else if (type === "IDAT") {
      if (length > 0) {
        hasIdat = true
      }
    } else if (type === "IEND") {
      if (length !== 0) {
        return false
      }
      sawIend = true
      offset = crcOffset + 4
      break
    }

    offset = crcOffset + 4
    chunkIndex += 1
  }

  return hasIdat && sawIend && offset === buffer.byteLength
}

export function createOgGenerator(
  options: CreateOgGeneratorOptions = {},
): OgGenerator {
  const cacheDir = options.cacheDir ?? DEFAULT_CACHE_DIR
  const concurrency = options.concurrency ?? OG_DEFAULT_CONCURRENCY
  const internals: OgGeneratorAdapters = {
    readFontFile: options.readFontFile ?? defaultReadFontFile,
    createRenderer: options.createRenderer ?? defaultCreateRenderer,
    renderNode: options.renderNode ?? defaultRenderNode,
  }

  let rendererPromise: Promise<TakumiRenderer> | null = null

  function ensureRenderer(): Promise<TakumiRenderer> {
    if (rendererPromise === null) {
      rendererPromise = (async () => {
        const [geist, mono] = await Promise.all([
          internals.readFontFile(GEIST_FONT_PATH),
          internals.readFontFile(MONO_FONT_PATH),
        ])
        return internals.createRenderer({ geist, mono })
      })().catch((error) => {
        rendererPromise = null
        throw error
      })
    }
    return rendererPromise
  }

  async function renderCard(spec: OgCardSpec): Promise<OgGeneratedImage> {
    const hash = computeOgContentHash(spec)
    const ogPath = ogImagePath(spec.pathname)
    const cacheFile = path.join(cacheDir, `${hash}.png`)

    try {
      const cachedBuffer = await fsPromises.readFile(cacheFile)
      if (isValidCachedOgPng(cachedBuffer)) {
        return {
          spec,
          ogPath,
          hash,
          cacheHit: true,
          buffer: cachedBuffer,
        }
      }
    } catch {
      // Cache miss; proceed to render.
    }

    const renderer = await ensureRenderer()
    const node = buildOgNode(spec)
    const buffer = await internals.renderNode(node, renderer)

    if (buffer.byteLength > OG_MAX_BYTES_PER_IMAGE) {
      throw new Error(
        `Generated OG image for "${spec.pathname}" (${buffer.byteLength} bytes) exceeds ${OG_MAX_BYTES_PER_IMAGE} bytes (100 KiB) cap.`,
      )
    }

    await writeFileAtomic(cacheFile, buffer)

    return {
      spec,
      ogPath,
      hash,
      cacheHit: false,
      buffer,
    }
  }

  async function generateBatch(
    specs: readonly OgCardSpec[],
    batchOptions: { readonly pruneStale?: boolean | undefined } = {},
  ): Promise<OgBatchResult> {
    await fsPromises.mkdir(cacheDir, { recursive: true })
    const items = await runWithConcurrency(specs, concurrency, (spec) =>
      renderCard(spec),
    )

    let totalBytes = 0
    let cacheHits = 0
    let renderedCount = 0
    const activeHashes = new Set<string>()

    for (const item of items) {
      totalBytes += item.buffer.byteLength
      if (item.cacheHit) {
        cacheHits += 1
      } else {
        renderedCount += 1
      }
      activeHashes.add(item.hash)
    }

    if (totalBytes > OG_MAX_TOTAL_BYTES) {
      throw new Error(
        `Total generated /og/ size (${totalBytes} bytes) exceeds ${OG_MAX_TOTAL_BYTES} bytes (3 MiB) cap.`,
      )
    }

    const prunedCount =
      batchOptions.pruneStale !== false
        ? await pruneStaleCacheEntries(cacheDir, activeHashes)
        : 0

    return {
      items,
      totalBytes,
      cacheHits,
      renderedCount,
      prunedCount,
    }
  }

  return {
    cacheDir,
    internals,
    renderCard,
    generateBatch,
  }
}

let defaultSingletonGenerator: OgGenerator | null = null

export function getDefaultOgGenerator(): OgGenerator {
  if (defaultSingletonGenerator === null) {
    defaultSingletonGenerator = createOgGenerator()
  }
  return defaultSingletonGenerator
}
