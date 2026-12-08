import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { frontmatter as parseYamlFrontmatter } from "fumadocs-core/content/md/frontmatter"
import ts from "typescript"

import {
  assembleRegistryObject,
  rewriteBuiltOutput,
  runRegistryBuild,
  serializeRegistry,
} from "../../../scripts/build-registry.mjs"
import {
  INTERNAL_GITHUB_PREFIX,
  INTERNAL_UI_ITEMS,
  normalizeRegistryDependencyName,
  parseSourceFile,
  ROOT_DIR,
  toPosixPath,
} from "../../../scripts/lib/registry-scan.mjs"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DOCS_DIR = path.resolve(SCRIPT_DIR, "..")

const VALID_PRIMARY_CATEGORIES = new Set([
  "overlays",
  "menus",
  "navigation",
  "pickers",
])

const TOP_ALIGNED_COMPONENTS = new Set([
  "navbar",
  "scroll-progress",
  "responsive-navigation-menu",
  "responsive-menubar",
  "responsive-breadcrumb",
])

const SMALL_HEIGHT_COMPONENTS = new Set([
  "hybrid-tooltip",
  "responsive-popover",
  "responsive-hover-card",
  "scroll-progress",
  "responsive-breadcrumb",
  "responsive-action-bar",
])

const LARGE_HEIGHT_COMPONENTS = new Set([
  "navbar",
  "responsive-navigation-menu",
  "responsive-inspector",
  "responsive-filters",
  "responsive-date-range-picker",
  "responsive-date-time-picker",
  "date-time-picker",
  "responsive-command-dialog",
])

function resolveCliConfigFromEnv(env) {
  const rawSiteEnv = env.SITE_ENV?.trim()
  const siteEnv =
    rawSiteEnv && rawSiteEnv.length > 0 ? rawSiteEnv : "development"
  if (
    siteEnv !== "production" &&
    siteEnv !== "preview" &&
    siteEnv !== "development"
  ) {
    throw new Error(
      `Invalid SITE_ENV "${rawSiteEnv}": expected "production", "preview", or "development".`,
    )
  }

  const rawSiteUrl = env.SITE_URL?.trim()
  const siteUrl = (
    rawSiteUrl && rawSiteUrl.length > 0 ? rawSiteUrl : "http://localhost:5173"
  ).replace(/\/+$/, "")

  const rawOrigin = env.REGISTRY_ORIGIN?.trim()
  const registryOrigin = (
    rawOrigin && rawOrigin.length > 0 ? rawOrigin : siteUrl
  ).replace(/\/+$/, "")

  const rawAddressing = env.REGISTRY_CLI_ADDRESSING?.trim()
  const registryCliAddressing =
    rawAddressing && rawAddressing.length > 0 ? rawAddressing : "url"
  if (
    registryCliAddressing !== "url" &&
    registryCliAddressing !== "namespace"
  ) {
    throw new Error(
      `Invalid REGISTRY_CLI_ADDRESSING "${rawAddressing}": expected "url" or "namespace".`,
    )
  }

  const hasExplicitDepPrefix = Object.hasOwn(env, "REGISTRY_DEP_PREFIX")
  const rawDepPrefix = env.REGISTRY_DEP_PREFIX?.trim()
  let registryDepPrefix
  if (hasExplicitDepPrefix && env.REGISTRY_DEP_PREFIX !== undefined) {
    if (!rawDepPrefix || rawDepPrefix.length === 0) {
      throw new Error(
        "REGISTRY_DEP_PREFIX must not be empty or whitespace when explicitly provided.",
      )
    }
    registryDepPrefix = rawDepPrefix.replace(/\/+$/, "")
  } else {
    registryDepPrefix =
      registryCliAddressing === "url"
        ? `${registryOrigin}/r`
        : "@shadcn-extended"
  }

  if (
    registryDepPrefix.startsWith("./") ||
    registryDepPrefix.startsWith("../") ||
    registryDepPrefix === "." ||
    registryDepPrefix === ".." ||
    (!registryDepPrefix.startsWith("http://") &&
      !registryDepPrefix.startsWith("https://") &&
      !registryDepPrefix.startsWith("@"))
  ) {
    throw new Error(
      `REGISTRY_DEP_PREFIX must be an absolute http(s) URL or @namespace (got "${registryDepPrefix}").`,
    )
  }

  if (registryCliAddressing === "url" && registryDepPrefix.startsWith("@")) {
    throw new Error(
      `REGISTRY_DEP_PREFIX "${registryDepPrefix}" cannot use @namespace addressing while REGISTRY_CLI_ADDRESSING="url".`,
    )
  }

  if (
    registryCliAddressing === "namespace" &&
    !registryDepPrefix.startsWith("@")
  ) {
    throw new Error(
      `REGISTRY_DEP_PREFIX "${registryDepPrefix}" must start with "@" when REGISTRY_CLI_ADDRESSING="namespace".`,
    )
  }

  return {
    siteEnv,
    siteUrl,
    registryOrigin,
    registryCliAddressing,
    registryDepPrefix,
  }
}

function assertZeroGithubLeaks(itemsByName, registryIndexPath, readFile) {
  for (const [itemName, item] of itemsByName.entries()) {
    for (const dep of item.registryDependencies ?? []) {
      if (typeof dep === "string" && dep.includes(INTERNAL_GITHUB_PREFIX)) {
        throw new Error(
          `GitHub leak detected in built registry item "${itemName}" dependency "${dep}".`,
        )
      }
    }
  }
  const indexContent = readFile(registryIndexPath, "utf8")
  if (indexContent.includes(INTERNAL_GITHUB_PREFIX)) {
    throw new Error(
      `GitHub leak "${INTERNAL_GITHUB_PREFIX}" detected in ${registryIndexPath}.`,
    )
  }
}

function deriveEntryFileAndCategory(item) {
  const files = Array.isArray(item.files) ? item.files : []
  const expectedSuffix = `/${item.name}.tsx`
  const entryFile = files.find((file) => {
    if (typeof file?.path !== "string") {
      return false
    }
    return toPosixPath(file.path).endsWith(expectedSuffix)
  })

  if (!entryFile || typeof entryFile.path !== "string") {
    throw new Error(
      `Public UI item "${item.name}" is missing an entry file ending in "${expectedSuffix}".`,
    )
  }

  const entryFilePath = toPosixPath(entryFile.path)
  const match = /^registry\/base\/ui\/([^/]+)\//.exec(entryFilePath)
  const category = match?.[1]
  if (!category || !VALID_PRIMARY_CATEGORIES.has(category)) {
    throw new Error(
      `Could not derive valid primaryCategory from entryFilePath "${entryFilePath}" for "${item.name}".`,
    )
  }

  return { entryFilePath, primaryCategory: category }
}

function collectTransitiveDependencies(
  startName,
  itemsByName,
  { excludeNames = new Set() } = {},
) {
  const visited = new Set()
  const postOrder = []
  const hostDeps = new Set()
  const npmDeps = new Set()

  function visit(name, isRoot) {
    if (excludeNames.has(name) || visited.has(name)) {
      return
    }
    visited.add(name)
    const item = itemsByName.get(name)
    if (!item) {
      return
    }

    for (const npmDep of item.dependencies ?? []) {
      if (typeof npmDep === "string" && npmDep.length > 0) {
        npmDeps.add(npmDep)
      }
    }

    for (const regDep of item.registryDependencies ?? []) {
      if (typeof regDep !== "string" || regDep.length === 0) {
        continue
      }
      const normalized = normalizeRegistryDependencyName(regDep)
      if (itemsByName.has(normalized)) {
        visit(normalized, false)
      } else {
        hostDeps.add(regDep)
      }
    }

    if (!isRoot) {
      postOrder.push(name)
    }
  }

  visit(startName, true)
  return {
    internalDependencies: postOrder,
    hostDependencies: [...hostDeps].sort((a, b) => a.localeCompare(b, "en")),
    npmDependencies: [...npmDeps].sort((a, b) => a.localeCompare(b, "en")),
  }
}

function hasExportModifier(node) {
  return Boolean(
    ts.canHaveModifiers(node) &&
    ts
      .getModifiers(node)
      ?.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword),
  )
}

export function extractDemoExportName(source, fileName) {
  const sourceFile = parseSourceFile(source, fileName, false)
  const exportedNames = []

  for (const stmt of sourceFile.statements) {
    if (!hasExportModifier(stmt)) {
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
    exportedNames[0]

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
    const parsed = parseYamlFrontmatter(raw)
    const data =
      parsed.data && typeof parsed.data === "object" ? parsed.data : {}
    const slug =
      typeof data.component === "string" && data.component.length > 0
        ? data.component
        : entry.name.slice(0, -".mdx".length)

    const related = Array.isArray(data.related)
      ? data.related.filter((rel) => typeof rel === "string")
      : []

    metaBySlug.set(slug, {
      related,
      playground:
        typeof data.playground === "string" ? data.playground : undefined,
      status:
        data.status === "stable" ||
        data.status === "new" ||
        data.status === "beta" ||
        data.status === "experimental"
          ? data.status
          : undefined,
    })
  }

  return metaBySlug
}

function derivePreviewMeta(name, adaptation, usesInputCapability) {
  const heightTier = LARGE_HEIGHT_COMPONENTS.has(name)
    ? "lg"
    : SMALL_HEIGHT_COMPONENTS.has(name)
      ? "sm"
      : "md"
  const align = TOP_ALIGNED_COMPONENTS.has(name) ? "top" : "center"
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
    'export type PrimaryCategory = "overlays" | "menus" | "navigation" | "pickers"',
    'export type AdaptationKind = "breakpoint" | "hybrid" | "standalone"',
    'export type PreviewHeightTier = "sm" | "md" | "lg"',
    'export type PreviewAlign = "center" | "top"',
    'export type ComponentDocStatus = "stable" | "new" | "beta" | "experimental"',
    "",
    "export interface CatalogPreviewMeta {",
    "  readonly heightTier: PreviewHeightTier",
    "  readonly align: PreviewAlign",
    "  readonly inputCapabilityControl: boolean",
    "  readonly surfaceProbe: boolean",
    "}",
    "",
    "export interface CatalogComponentEntry {",
    "  readonly name: string",
    "  readonly title: string",
    "  readonly description: string",
    "  readonly tier: 1 | 2 | 3",
    "  readonly categories: readonly string[]",
    "  readonly primaryCategory: PrimaryCategory",
    "  readonly entryFilePath: string",
    "  readonly adaptation: AdaptationKind",
    "  readonly usesInputCapability: boolean",
    "  readonly internalDependencies: readonly string[]",
    "  readonly hostDependencies: readonly string[]",
    "  readonly npmDependencies: readonly string[]",
    "  readonly demoName: string",
    "  readonly demoExportName: string",
    "  readonly demoFilePath: string",
    "  readonly related: readonly string[]",
    "  readonly playground?: string | undefined",
    "  readonly status?: ComponentDocStatus | undefined",
    "  readonly preview: CatalogPreviewMeta",
    "}",
    "",
    "export interface CatalogHookEntry {",
    "  readonly name: string",
    "  readonly title: string",
    "  readonly description: string",
    "  readonly tier: 1 | 2 | 3",
    "  readonly categories: readonly string[]",
    "  readonly entryFilePath: string",
    "  readonly internalDependencies: readonly string[]",
    "  readonly npmDependencies: readonly string[]",
    "}",
    "",
    "export interface CatalogItemSummary {",
    "  readonly name: string",
    "  readonly type: string",
    "  readonly title: string",
    "  readonly description: string",
    "  readonly tier: 1 | 2 | 3",
    "  readonly categories: readonly string[]",
    "  readonly isInternal: boolean",
    "  readonly registryDependencies: readonly string[]",
    "  readonly dependencies: readonly string[]",
    "}",
    "",
    "export interface CatalogStats {",
    "  readonly totalItems: number",
    "  readonly publicComponents: number",
    "  readonly internalUiItems: number",
    "  readonly hooks: number",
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
    sources[name] = {
      name: item.name,
      type: item.type,
      title: item.title ?? item.name,
      dependencies: item.dependencies ?? [],
      registryDependencies: item.registryDependencies ?? [],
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
  const rewriteOutput = options.rewriteOutput ?? rewriteBuiltOutput
  const readFile = options.readFile ?? fs.readFileSync
  const writeFile = options.writeFile ?? fs.writeFileSync
  const copyFile = options.copyFile ?? fs.copyFileSync

  const config = resolveCliConfigFromEnv(env)
  const registryObj = assembleRegistry({ homepage: config.siteUrl })
  const serialized = serialize(registryObj)

  const exitStatus = runBuild({
    serialized,
    outputDir: publicRDir,
    noSync: true,
  })
  if (exitStatus !== 0) {
    throw new Error(
      `Registry build failed with exit code ${String(exitStatus)}.`,
    )
  }

  const itemsByName = rewriteOutput(publicRDir, config.registryDepPrefix)
  const rRegistryIndexPath = path.join(publicRDir, "registry.json")
  assertZeroGithubLeaks(itemsByName, rRegistryIndexPath, readFile)

  fs.mkdirSync(publicDir, { recursive: true })
  const rootRegistryIndexPath = path.join(publicDir, "registry.json")
  copyFile(rRegistryIndexPath, rootRegistryIndexPath)

  const mdxMetaBySlug = scanComponentMdxFrontmatter(componentDocsDir, readFile)

  const sortedItems = [...itemsByName.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "en"),
  )

  const catalogComponents = []
  const catalogHooks = []
  const catalogItems = []
  const categoryCounts = {
    overlays: 0,
    menus: 0,
    navigation: 0,
    pickers: 0,
  }
  let internalUiItems = 0
  let libs = 0
  let demos = 0

  for (const item of sortedItems) {
    const tier =
      item.meta?.tier === 1 || item.meta?.tier === 2 || item.meta?.tier === 3
        ? item.meta.tier
        : 1
    const isInternal =
      item.type === "registry:ui" && INTERNAL_UI_ITEMS.has(item.name)

    catalogItems.push({
      name: item.name,
      type: item.type,
      title: item.title ?? item.name,
      description: item.description ?? "",
      tier,
      categories: Array.isArray(item.categories) ? item.categories : [],
      isInternal,
      registryDependencies: Array.isArray(item.registryDependencies)
        ? item.registryDependencies
        : [],
      dependencies: Array.isArray(item.dependencies) ? item.dependencies : [],
    })

    if (item.type === "registry:lib") {
      libs += 1
      continue
    }

    if (item.type === "registry:component") {
      demos += 1
      continue
    }

    if (item.type === "registry:hook") {
      const hookFile = item.files?.[0]
      if (!hookFile?.path) {
        throw new Error(`Hook "${item.name}" is missing a file path.`)
      }
      const deps = collectTransitiveDependencies(item.name, itemsByName)
      catalogHooks.push({
        name: item.name,
        title: item.title ?? item.name,
        description: item.description ?? "",
        tier,
        categories: Array.isArray(item.categories) ? item.categories : [],
        entryFilePath: toPosixPath(hookFile.path),
        internalDependencies: deps.internalDependencies,
        npmDependencies: deps.npmDependencies,
      })
      continue
    }

    if (item.type !== "registry:ui") {
      continue
    }

    if (isInternal) {
      internalUiItems += 1
      continue
    }

    const { entryFilePath, primaryCategory } = deriveEntryFileAndCategory(item)
    categoryCounts[primaryCategory] += 1

    const fullDeps = collectTransitiveDependencies(item.name, itemsByName)
    const nonSurfaceDeps = collectTransitiveDependencies(
      item.name,
      itemsByName,
      { excludeNames: new Set(["use-responsive-surface"]) },
    )

    const fullDepSet = new Set(fullDeps.internalDependencies)
    const nonSurfaceDepSet = new Set(nonSurfaceDeps.internalDependencies)

    const hasBreakpoint =
      fullDepSet.has("use-responsive-surface") ||
      fullDepSet.has("responsive-overlay") ||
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
    const demoItem = itemsByName.get(demoName)
    if (!demoItem || demoItem.type !== "registry:component") {
      throw new Error(
        `Public component "${item.name}" is missing demo item "${demoName}".`,
      )
    }
    const demoFile = demoItem.files?.[0]
    if (!demoFile?.path) {
      throw new Error(`Demo "${demoName}" is missing a source file path.`)
    }
    const demoFilePath = toPosixPath(demoFile.path)
    const demoSource =
      typeof demoFile.content === "string" && demoFile.content.length > 0
        ? demoFile.content
        : readFile(path.resolve(rootDir, demoFilePath), "utf8")
    const demoExportName = extractDemoExportName(demoSource, demoFilePath)

    const mdxMeta = mdxMetaBySlug.get(item.name)

    catalogComponents.push({
      name: item.name,
      title: item.title ?? item.name,
      description: item.description ?? "",
      tier,
      categories: Array.isArray(item.categories) ? item.categories : [],
      primaryCategory,
      entryFilePath,
      adaptation,
      usesInputCapability,
      internalDependencies: fullDeps.internalDependencies,
      hostDependencies: fullDeps.hostDependencies,
      npmDependencies: fullDeps.npmDependencies,
      demoName,
      demoExportName,
      demoFilePath,
      related: mdxMeta?.related ?? [],
      ...(mdxMeta?.playground ? { playground: mdxMeta.playground } : {}),
      ...(mdxMeta?.status ? { status: mdxMeta.status } : {}),
      preview: derivePreviewMeta(item.name, adaptation, usesInputCapability),
    })
  }

  const stats = {
    totalItems: catalogItems.length,
    publicComponents: catalogComponents.length,
    internalUiItems,
    hooks: catalogHooks.length,
    libs,
    demos,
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
