import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { frontmatter as parseYamlFrontmatter } from "fumadocs-core/content/md/frontmatter"
import ts from "typescript"

import {
  assembleRegistryObject,
  runRegistryBuild,
  serializeRegistry,
} from "../../../scripts/build-registry.mjs"
import {
  buildRegistryCatalog,
  INTERNAL_GITHUB_PREFIX,
  parseSourceFile,
  resolveTransitiveRegistryGraph,
  ROOT_DIR,
  toPosixPath,
} from "../../../scripts/lib/registry-scan.mjs"
import {
  COMPONENT_DOC_STATUSES,
  readComponentFrontmatter,
} from "../src/lib/catalog/metadata.ts"
import { CATEGORY_ORDER } from "../src/shared/catalog.ts"
import { resolveSiteConfigFromEnv } from "../src/lib/site-config-core.mjs"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DOCS_DIR = path.resolve(SCRIPT_DIR, "..")

const LEGACY_GITHUB_PREFIX = "Jbmanllr/systheme/"

function extractItemCss(item) {
  if (
    item &&
    typeof item.css === "object" &&
    item.css !== null &&
    !Array.isArray(item.css) &&
    Object.keys(item.css).length > 0
  ) {
    return item.css
  }
  return undefined
}

const TOP_ALIGNED_COMPONENTS = new Set([
  "navbar",
  "scroll-progress",
  "nav-list",
])

const SMALL_HEIGHT_COMPONENTS = new Set([
  "scroll-progress",
  "action-bar",
  "extended-checkbox",
])

const LARGE_HEIGHT_COMPONENTS = new Set([
  "navbar",
  "date-picker",
  "date-range-picker",
  "date-time-picker",
])

function assertZeroGithubLeaks(
  itemsByName,
  registryIndex,
  registryIndexPath,
  readFile,
) {
  const forbiddenPrefixes = [INTERNAL_GITHUB_PREFIX, LEGACY_GITHUB_PREFIX]
  for (const [itemName, item] of itemsByName.entries()) {
    for (const dep of item.registryDependencies ?? []) {
      if (typeof dep !== "string") continue
      for (const prefix of forbiddenPrefixes) {
        if (dep.includes(prefix)) {
          throw new Error(
            `GitHub leak detected in built registry item "${itemName}" dependency "${dep}".`,
          )
        }
      }
    }

    const serializedItem = JSON.stringify(item)
    for (const prefix of forbiddenPrefixes) {
      if (serializedItem.includes(prefix)) {
        throw new Error(
          `GitHub leak "${prefix}" detected in built registry item "${itemName}" payload.`,
        )
      }
    }
  }
  const indexContent =
    registryIndex !== null && registryIndex !== undefined
      ? JSON.stringify(registryIndex)
      : readFile(registryIndexPath, "utf8")
  for (const prefix of forbiddenPrefixes) {
    if (indexContent.includes(prefix)) {
      throw new Error(
        `GitHub leak "${prefix}" detected in ${registryIndexPath}.`,
      )
    }
  }
}

function deriveUiCategory(entry) {
  if (entry.entryFileError || !entry.entryFilePath) {
    throw new Error(
      entry.entryFileError ??
        `Public UI item "${entry.name}" is missing a primary entry file.`,
    )
  }
  const entryFilePath = entry.entryFilePath
  const targetMatch = /^registry\/shadcn\/ui\/([^/]+)\//.exec(entryFilePath)
  const category =
    targetMatch?.[1] ??
    (/^registry\/core\/providers\//.test(entryFilePath) ? "layout" : undefined)
  if (!category || !CATEGORY_ORDER.includes(category)) {
    throw new Error(
      `Could not derive valid primaryCategory from entryFilePath "${entryFilePath}" for "${entry.name}".`,
    )
  }

  const importPath = entry.importPath
  if (!importPath) {
    throw new Error(`Cannot resolve UI import path for "${entryFilePath}".`)
  }
  return { entryFilePath, importPath, primaryCategory: category }
}

function hasExportModifier(node) {
  return Boolean(
    ts.canHaveModifiers(node) &&
    ts
      .getModifiers(node)
      ?.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword),
  )
}

function hasDefaultModifier(node) {
  return Boolean(
    ts.canHaveModifiers(node) &&
    ts
      .getModifiers(node)
      ?.some((mod) => mod.kind === ts.SyntaxKind.DefaultKeyword),
  )
}

export function extractDemoExportName(source, fileName) {
  const sourceFile = parseSourceFile(source, fileName, false)
  const exportedNames = []
  let hasDefaultExport = false

  for (const stmt of sourceFile.statements) {
    if (ts.isExportAssignment(stmt) && !stmt.isExportEquals) {
      hasDefaultExport = true
      continue
    }
    if (
      ts.isExportDeclaration(stmt) &&
      !stmt.isTypeOnly &&
      stmt.exportClause &&
      ts.isNamedExports(stmt.exportClause)
    ) {
      for (const specifier of stmt.exportClause.elements) {
        if (!specifier.isTypeOnly) {
          exportedNames.push(specifier.name.text)
        }
      }
      continue
    }
    if (!hasExportModifier(stmt)) {
      continue
    }
    if (hasDefaultModifier(stmt)) {
      hasDefaultExport = true
      continue
    }
    if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      exportedNames.push(stmt.name.text)
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) {
          exportedNames.push(decl.name.text)
        }
      }
    }
  }

  const demoExport =
    exportedNames.find((name) => name.endsWith("Demo")) ??
    exportedNames.find((name) => /^[A-Z]/.test(name)) ??
    exportedNames[0] ??
    (hasDefaultExport ? "default" : undefined)

  if (!demoExport) {
    throw new Error(
      `Could not extract exported demo symbol via TypeScript AST in "${fileName}".`,
    )
  }

  return demoExport
}

function scanComponentMdxFrontmatter(componentDocsDir, readFile) {
  const metaBySlug = new Map()
  if (!fs.existsSync(componentDocsDir)) {
    return metaBySlug
  }

  const entries = fs
    .readdirSync(componentDocsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".mdx"))
    .sort((a, b) => a.name.localeCompare(b.name, "en"))

  for (const entry of entries) {
    const filePath = path.join(componentDocsDir, entry.name)
    const raw = readFile(filePath, "utf8")
    const meta = readComponentFrontmatter(parseYamlFrontmatter(raw).data)
    const slug = meta.component || entry.name.slice(0, -".mdx".length)
    metaBySlug.set(slug, meta)
  }

  return metaBySlug
}

function normalizePreviewTierSet(entries, fallback) {
  const source = entries ?? fallback
  return source instanceof Set ? source : new Set(source)
}

function resolvePreviewTiers(overrides) {
  return {
    topAligned: normalizePreviewTierSet(
      overrides?.topAligned,
      TOP_ALIGNED_COMPONENTS,
    ),
    smallHeight: normalizePreviewTierSet(
      overrides?.smallHeight,
      SMALL_HEIGHT_COMPONENTS,
    ),
    largeHeight: normalizePreviewTierSet(
      overrides?.largeHeight,
      LARGE_HEIGHT_COMPONENTS,
    ),
  }
}

export function assertValidPreviewTiers(publicComponentNames, previewTiers) {
  const resolved = resolvePreviewTiers(previewTiers)
  const tierEntries = [
    ["TOP_ALIGNED_COMPONENTS", resolved.topAligned],
    ["SMALL_HEIGHT_COMPONENTS", resolved.smallHeight],
    ["LARGE_HEIGHT_COMPONENTS", resolved.largeHeight],
  ]
  const missing = []
  for (const [tierName, slugs] of tierEntries) {
    for (const slug of slugs) {
      if (!publicComponentNames.has(slug)) {
        missing.push(`${tierName}: "${slug}"`)
      }
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `Stale or unmapped preview-tier component slug(s) in prepare-registry: ${missing.join(", ")}.`,
    )
  }
}

function derivePreviewMeta(
  name,
  adaptation,
  usesInputCapability,
  previewTiers,
) {
  const heightTier = previewTiers.largeHeight.has(name)
    ? "lg"
    : previewTiers.smallHeight.has(name)
      ? "sm"
      : "md"
  const align = previewTiers.topAligned.has(name) ? "top" : "center"
  return {
    heightTier,
    align,
    inputCapabilityControl: usesInputCapability,
    surfaceProbe: adaptation === "breakpoint",
  }
}

function toImportPathWithoutExtension(fromDir, targetAbsPath) {
  const rel = toPosixPath(path.relative(fromDir, targetAbsPath))
  const withDot = rel.startsWith(".") ? rel : `./${rel}`
  return withDot.replace(/\.(tsx|ts|jsx|js)$/, "")
}

function renderCatalogTs({
  catalogComponents,
  catalogHooks,
  catalogItems,
  stats,
}) {
  return [
    "// Generated by apps/docs/scripts/prepare-registry.mjs — DO NOT EDIT.",
    "",
    `export type PrimaryCategory = ${CATEGORY_ORDER.map((name) => JSON.stringify(name)).join(" | ")}`,
    'export type AdaptationKind = "breakpoint" | "hybrid" | "standalone"',
    'export type PreviewHeightTier = "sm" | "md" | "lg"',
    'export type PreviewAlign = "center" | "top"',
    `export type ComponentDocStatus = ${COMPONENT_DOC_STATUSES.map((status) => JSON.stringify(status)).join(" | ")}`,
    "",
    "export interface CatalogPreviewMeta {",
    "  readonly heightTier: PreviewHeightTier",
    "  readonly align: PreviewAlign",
    "  readonly inputCapabilityControl: boolean",
    "  readonly surfaceProbe: boolean",
    "}",
    "",
    "interface CatalogMetadata {",
    "  readonly name: string",
    "  readonly title: string",
    "  readonly description: string",
    "  readonly tier: 1 | 2 | 3",
    "  readonly categories: readonly string[]",
    "  readonly internalDependencies: readonly string[]",
    "  readonly hostDependencies: readonly string[]",
    "  readonly npmDependencies: readonly string[]",
    "}",
    "",
    "export interface CatalogComponentEntry extends CatalogMetadata {",
    "  readonly primaryCategory: PrimaryCategory",
    "  readonly entryFilePath: string",
    "  readonly importPath: string",
    "  readonly adaptation: AdaptationKind",
    "  readonly usesInputCapability: boolean",
    "  readonly demoName: string",
    "  readonly demoExportName: string",
    "  readonly demoFilePath: string",
    "  readonly related: readonly string[]",
    "  readonly playground?: string | undefined",
    "  readonly status?: ComponentDocStatus | undefined",
    "  readonly preview: CatalogPreviewMeta",
    "}",
    "",
    "export interface CatalogHookEntry extends CatalogMetadata {",
    "  readonly entryFilePath: string",
    "}",
    "",
    "export interface CatalogItemSummary extends CatalogMetadata {",
    "  readonly type: string",
    "  readonly isInternal: boolean",
    "  readonly registryDependencies: readonly string[]",
    "  readonly dependencies: readonly string[]",
    "  readonly css?: Readonly<Record<string, unknown>> | undefined",
    "}",
    "",
    "export interface CatalogStats {",
    "  readonly totalItems: number",
    "  readonly publicComponents: number",
    "  readonly internalUiItems: number",
    "  readonly hooks: number",
    "  readonly styles: number",
    "  readonly libs: number",
    "  readonly demos: number",
    "  readonly categories: Readonly<Record<PrimaryCategory, number>>",
    "}",
    "",
    `export const CATALOG_STATS: CatalogStats = ${JSON.stringify(stats, null, 2)}`,
    "",
    `export const CATALOG_COMPONENTS: readonly CatalogComponentEntry[] = ${JSON.stringify(catalogComponents, null, 2)}`,
    "",
    "export const CATALOG_COMPONENTS_BY_NAME: Readonly<Record<string, CatalogComponentEntry>> = Object.freeze(",
    "  Object.fromEntries(CATALOG_COMPONENTS.map((entry) => [entry.name, entry])),",
    ")",
    "",
    `export const CATALOG_HOOKS: readonly CatalogHookEntry[] = ${JSON.stringify(catalogHooks, null, 2)}`,
    "",
    `export const CATALOG_ITEMS: readonly CatalogItemSummary[] = ${JSON.stringify(catalogItems, null, 2)}`,
    "",
    "export const CATALOG_ITEMS_BY_NAME: Readonly<Record<string, CatalogItemSummary>> = Object.freeze(",
    "  Object.fromEntries(CATALOG_ITEMS.map((entry) => [entry.name, entry])),",
    ")",
    "",
  ].join("\n")
}

function renderDemosTs({ catalogComponents, generatedDir, rootDir }) {
  const lines = [
    "// Generated by apps/docs/scripts/prepare-registry.mjs — DO NOT EDIT.",
    'import { lazy, type ComponentType, type LazyExoticComponent } from "react"',
    "",
    "export const DEMO_EXPORT_NAMES = {",
  ]

  for (const component of catalogComponents) {
    lines.push(
      `  ${JSON.stringify(component.demoName)}: ${JSON.stringify(component.demoExportName)},`,
    )
  }

  lines.push(
    "} as const",
    "",
    "export type DemoName = keyof typeof DEMO_EXPORT_NAMES",
    "",
    "export const LAZY_DEMOS: Readonly<Record<DemoName, LazyExoticComponent<ComponentType>>> = {",
  )

  for (const component of catalogComponents) {
    const absDemoPath = path.resolve(rootDir, component.demoFilePath)
    const importSpecifier = toImportPathWithoutExtension(
      generatedDir,
      absDemoPath,
    )
    lines.push(
      `  ${JSON.stringify(component.demoName)}: lazy(() =>`,
      `    import(${JSON.stringify(importSpecifier)}).then((mod) => ({`,
      `      default: mod.${component.demoExportName},`,
      "    })),",
      "  ),",
    )
  }

  lines.push("}", "")
  return lines.join("\n")
}

function renderSourcesTs(itemsByName) {
  const sources = {}
  const sortedNames = [...itemsByName.keys()].sort((a, b) =>
    a.localeCompare(b, "en"),
  )

  for (const name of sortedNames) {
    const item = itemsByName.get(name)
    const css = extractItemCss(item)
    sources[name] = {
      name: item.name,
      type: item.type,
      title: item.title ?? item.name,
      dependencies: item.dependencies ?? [],
      registryDependencies: item.registryDependencies ?? [],
      ...(css ? { css } : {}),
      files: (item.files ?? []).map((file) => ({
        path: toPosixPath(file.path),
        type: file.type,
        ...(file.target ? { target: file.target } : {}),
        content: typeof file.content === "string" ? file.content : "",
      })),
    }
  }

  return [
    "// Generated by apps/docs/scripts/prepare-registry.mjs — DO NOT EDIT.",
    "// Build-time-only source map; never import into client runtime bundles.",
    "",
    "export interface RegistrySourceFile {",
    "  readonly path: string",
    "  readonly type: string",
    "  readonly target?: string | undefined",
    "  readonly content: string",
    "}",
    "",
    "export interface RegistryItemSource {",
    "  readonly name: string",
    "  readonly type: string",
    "  readonly title: string",
    "  readonly dependencies: readonly string[]",
    "  readonly registryDependencies: readonly string[]",
    "  readonly css?: Readonly<Record<string, unknown>> | undefined",
    "  readonly files: readonly RegistrySourceFile[]",
    "}",
    "",
    `export const REGISTRY_SOURCES: Readonly<Record<string, RegistryItemSource>> = ${JSON.stringify(sources, null, 2)}`,
    "",
  ].join("\n")
}

export function prepareRegistry(options = {}) {
  const rootDir = options.rootDir ?? ROOT_DIR
  const docsDir = options.docsDir ?? DOCS_DIR
  const env = options.env ?? process.env
  const componentDocsDir =
    options.componentDocsDir ?? path.join(rootDir, "docs", "components")
  const publicDir = options.publicDir ?? path.join(docsDir, "public")
  const publicRDir = path.join(publicDir, "r")
  const generatedDir =
    options.generatedDir ?? path.join(docsDir, "src", ".generated")

  const assembleRegistry = options.assembleRegistry ?? assembleRegistryObject
  const serialize = options.serialize ?? serializeRegistry
  const runBuild = options.runBuild ?? runRegistryBuild
  const readFile = options.readFile ?? fs.readFileSync
  const writeFile = options.writeFile ?? fs.writeFileSync
  const copyFile = options.copyFile ?? fs.copyFileSync
  const previewTiers = resolvePreviewTiers(options.previewTiers)

  const config = resolveSiteConfigFromEnv(env)
  const registryObj = assembleRegistry({ homepage: config.siteUrl })
  const serialized = serialize(registryObj)

  const buildResult = runBuild({
    rootDir,
    serialized,
    outputDir: publicRDir,
    noSync: true,
    depPrefix: config.registryDepPrefix,
  })
  if (buildResult.status !== 0) {
    throw new Error(
      `Registry build failed with exit code ${String(buildResult.status)}.`,
    )
  }

  const { itemsByName, registryIndex } = buildResult
  const rRegistryIndexPath = path.join(publicRDir, "registry.json")
  assertZeroGithubLeaks(
    itemsByName,
    registryIndex,
    rRegistryIndexPath,
    readFile,
  )

  fs.mkdirSync(publicDir, { recursive: true })
  const rootRegistryIndexPath = path.join(publicDir, "registry.json")
  copyFile(rRegistryIndexPath, rootRegistryIndexPath)

  const mdxMetaBySlug = scanComponentMdxFrontmatter(componentDocsDir, readFile)

  const catalog = buildRegistryCatalog(itemsByName)
  if (catalog.validationErrors.length > 0) {
    throw new Error(
      `Invalid registry catalog in prepare-registry:\n${catalog.validationErrors.join("\n")}`,
    )
  }

  const catalogComponents = []
  const catalogHooks = []
  const catalogItems = []
  const categoryCounts = Object.fromEntries(
    CATEGORY_ORDER.map((name) => [name, 0]),
  )

  for (const entry of catalog.entries) {
    const { item, kind, effectiveTier: tier, isInternal } = entry
    const { internalDependencies, hostDependencies, npmDependencies } =
      resolveTransitiveRegistryGraph(item.name, itemsByName, {
        includeSourceSpecifiers: false,
      })
    const itemCss = extractItemCss(item)

    const metadata = {
      name: item.name,
      title: item.title ?? item.name,
      description: item.description ?? "",
      tier,
      categories: Array.isArray(item.categories) ? item.categories : [],
      internalDependencies,
      hostDependencies,
      npmDependencies,
    }
    catalogItems.push({
      ...metadata,
      type: item.type,
      isInternal,
      registryDependencies: Array.isArray(item.registryDependencies)
        ? item.registryDependencies
        : [],
      dependencies: Array.isArray(item.dependencies) ? item.dependencies : [],
      ...(itemCss ? { css: itemCss } : {}),
    })

    if (kind === "hook") {
      if (entry.entryFileError || !entry.entryFilePath) {
        throw new Error(
          entry.entryFileError ??
            `Hook "${item.name}" is missing a primary entry file.`,
        )
      }
      catalogHooks.push({ ...metadata, entryFilePath: entry.entryFilePath })
      continue
    }

    if (kind !== "public-ui") {
      continue
    }

    const { entryFilePath, importPath, primaryCategory } =
      deriveUiCategory(entry)
    categoryCounts[primaryCategory] += 1

    const nonSurfaceDeps = resolveTransitiveRegistryGraph(
      item.name,
      itemsByName,
      {
        excludeNames: new Set(["use-responsive-surface"]),
        includeSourceSpecifiers: false,
      },
    )

    const fullDepSet = new Set(internalDependencies)
    const nonSurfaceDepSet = new Set(nonSurfaceDeps.internalDependencies)

    const hasBreakpoint =
      fullDepSet.has("use-responsive-surface") ||
      fullDepSet.has("responsive-engine")
    const usesInputCapability =
      nonSurfaceDepSet.has("use-input-capability") ||
      nonSurfaceDepSet.has("input-capability-context")
    const adaptation = hasBreakpoint
      ? "breakpoint"
      : usesInputCapability
        ? "hybrid"
        : "standalone"

    const demoName = `${item.name}-demo`
    const demoEntry = catalog.entriesByName.get(demoName)
    if (!demoEntry || demoEntry.kind !== "demo") {
      throw new Error(
        `Public component "${item.name}" is missing demo item "${demoName}".`,
      )
    }
    if (demoEntry.entryFileError || !demoEntry.entryFilePath) {
      throw new Error(
        demoEntry.entryFileError ??
          `Demo "${demoName}" is missing a source file path.`,
      )
    }
    const demoFilePath = demoEntry.entryFilePath
    const demoFile = (demoEntry.item.files ?? []).find(
      (file) =>
        typeof file?.path === "string" &&
        toPosixPath(file.path) === demoFilePath,
    )
    const demoSource =
      typeof demoFile?.content === "string" && demoFile.content.length > 0
        ? demoFile.content
        : readFile(path.resolve(rootDir, demoFilePath), "utf8")
    const demoExportName = extractDemoExportName(demoSource, demoFilePath)

    const mdxMeta = mdxMetaBySlug.get(item.name)

    catalogComponents.push({
      ...metadata,
      primaryCategory,
      entryFilePath,
      importPath,
      adaptation,
      usesInputCapability,
      demoName,
      demoExportName,
      demoFilePath,
      related: mdxMeta?.related ?? [],
      ...(mdxMeta?.playground ? { playground: mdxMeta.playground } : {}),
      ...(mdxMeta?.status ? { status: mdxMeta.status } : {}),
      preview: derivePreviewMeta(
        item.name,
        adaptation,
        usesInputCapability,
        previewTiers,
      ),
    })
  }

  if (catalog.ownershipErrors.length > 0) {
    throw new Error(
      `Registry file ownership conflict in prepare-registry:\n${catalog.ownershipErrors.join("\n")}`,
    )
  }

  const publicComponentNames = new Set(
    catalogComponents.map((entry) => entry.name),
  )
  assertValidPreviewTiers(publicComponentNames, previewTiers)

  const stats = {
    totalItems: catalogItems.length,
    publicComponents: catalogComponents.length,
    internalUiItems: catalog.byKind["internal-ui"].length,
    hooks: catalogHooks.length,
    styles: catalog.byKind.style.length,
    libs: catalog.byKind.lib.length,
    demos: catalog.byKind.demo.length,
    categories: categoryCounts,
  }

  fs.mkdirSync(generatedDir, { recursive: true })
  writeFile(
    path.join(generatedDir, "catalog.ts"),
    renderCatalogTs({
      catalogComponents,
      catalogHooks,
      catalogItems,
      stats,
    }),
    "utf8",
  )
  writeFile(
    path.join(generatedDir, "demos.ts"),
    renderDemosTs({ catalogComponents, generatedDir, rootDir }),
    "utf8",
  )
  writeFile(
    path.join(generatedDir, "sources.ts"),
    renderSourcesTs(itemsByName),
    "utf8",
  )

  return {
    config,
    stats,
    catalogComponents,
    catalogHooks,
    catalogItems,
  }
}

const isMainModule =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMainModule) {
  const result = prepareRegistry()
  console.log(
    `Prepared docs registry: ${result.stats.publicComponents} components, ${result.stats.hooks} hooks, ${result.stats.totalItems} total items (${result.config.registryDepPrefix}).`,
  )
}
