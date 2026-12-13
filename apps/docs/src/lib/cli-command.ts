import { useSyncExternalStore } from "react"

import {
  formatDlxCommand,
  getStockCliCommand,
  PACKAGE_MANAGERS,
  type PackageManager,
} from "../families/stock-catalog.ts"
import type { UnifiedCatalogItem } from "../families/unified-catalog.ts"
import {
  SITE_CONFIG,
  type RegistryCliAddressing,
  type SiteConfig,
} from "./site-config.ts"
import {
  DEFAULT_NAMESPACE_PREFIX,
  normalizeOrigin,
} from "./site-config-core.mjs"
import {
  getSafeLocalStorage,
  normalizePackageManager,
  PM_STORAGE_KEY,
  type StorageLike,
} from "./preferences.ts"

export { PACKAGE_MANAGERS, type PackageManager }

const pmListeners = new Set<() => void>()
let detachPmStorageListener: (() => void) | null = null

function notifyPackageManagerListeners(): void {
  for (const listener of pmListeners) {
    listener()
  }
}

export function readStoredPackageManager(
  storage?: StorageLike | null,
): PackageManager {
  const target = storage !== undefined ? storage : getSafeLocalStorage()
  if (!target) {
    return "pnpm"
  }
  try {
    return normalizePackageManager(target.getItem(PM_STORAGE_KEY)) ?? "pnpm"
  } catch {
    return "pnpm"
  }
}

export function getPackageManagerSnapshot(): PackageManager {
  return readStoredPackageManager(getSafeLocalStorage())
}

export function getServerPackageManagerSnapshot(): PackageManager {
  return "pnpm"
}

export function subscribePackageManager(listener: () => void): () => void {
  pmListeners.add(listener)
  if (typeof window !== "undefined" && detachPmStorageListener === null) {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === PM_STORAGE_KEY) {
        notifyPackageManagerListeners()
      }
    }
    window.addEventListener("storage", handleStorage)
    detachPmStorageListener = () => {
      window.removeEventListener("storage", handleStorage)
      detachPmStorageListener = null
    }
  }
  return () => {
    pmListeners.delete(listener)
    if (pmListeners.size === 0 && detachPmStorageListener !== null) {
      detachPmStorageListener()
    }
  }
}

export function setPackageManagerPreference(
  nextPm: PackageManager,
  storage?: StorageLike | null,
): void {
  const target = storage !== undefined ? storage : getSafeLocalStorage()
  if (target?.setItem) {
    try {
      target.setItem(PM_STORAGE_KEY, nextPm)
    } catch {
      // Ignore storage write errors in restricted environments.
    }
  }
  notifyPackageManagerListeners()
}

export function usePackageManager(): readonly [
  PackageManager,
  (pm: PackageManager) => void,
] {
  const pm = useSyncExternalStore(
    subscribePackageManager,
    getPackageManagerSnapshot,
    getServerPackageManagerSnapshot,
  )
  return [pm, setPackageManagerPreference] as const
}

export interface CliCommandOptions {
  readonly registryOrigin?: string | undefined
  readonly addressing?: RegistryCliAddressing | undefined
  readonly namespacePrefix?: string | undefined
}

export function formatRegistryTarget(
  item: string,
  options: CliCommandOptions = {},
  config: SiteConfig = SITE_CONFIG,
): string {
  const cleanItem = item.trim().replace(/\.json$/, "")
  if (cleanItem.length === 0) {
    throw new Error("Registry item name must not be empty.")
  }

  const addressing = options.addressing ?? config.registryCliAddressing
  if (addressing === "namespace") {
    const ns = (
      options.namespacePrefix ??
      (config.registryDepPrefix.startsWith("@")
        ? config.registryDepPrefix
        : DEFAULT_NAMESPACE_PREFIX)
    ).replace(/\/+$/, "")
    return `${ns}/${cleanItem}`
  }

  const origin = normalizeOrigin(
    options.registryOrigin ?? config.registryOrigin,
    "registryOrigin",
  )
  return `${origin}/r/${cleanItem}.json`
}

export function formatRegistryAddCommand(
  item: string,
  pm: PackageManager = "pnpm",
  options: CliCommandOptions = {},
  config: SiteConfig = SITE_CONFIG,
): string {
  const target = formatRegistryTarget(item, options, config)
  return formatDlxCommand(pm, `shadcn@latest add ${target}`)
}

export function formatUnifiedAddCommand(
  item: UnifiedCatalogItem,
  pm: PackageManager = "pnpm",
  options: CliCommandOptions = {},
  config: SiteConfig = SITE_CONFIG,
): string {
  switch (item.source) {
    case "extended":
      return formatRegistryAddCommand(item.name, pm, options, config)
    case "stock":
      return getStockCliCommand(item.name, pm)
  }
}

export function formatPackageInstallCommand(
  packageName: string,
  pm: PackageManager = "pnpm",
): string {
  const cleanPkg = packageName.trim()
  if (cleanPkg.length === 0) {
    throw new Error("Package name must not be empty.")
  }
  switch (pm) {
    case "pnpm":
      return `pnpm add ${cleanPkg}`
    case "npm":
      return `npm install ${cleanPkg}`
    case "yarn":
      return `yarn add ${cleanPkg}`
    case "bun":
      return `bun add ${cleanPkg}`
  }
}

export type RegistryCssTree = Readonly<Record<string, unknown>>

export interface RegistryGraphItemLike {
  readonly name: string
  readonly dependencies?: readonly string[] | undefined
  readonly registryDependencies?: readonly string[] | undefined
  readonly internalDependencies?: readonly string[] | undefined
  readonly hostDependencies?: readonly string[] | undefined
  readonly npmDependencies?: readonly string[] | undefined
  readonly css?: RegistryCssTree | undefined
}

export interface RegistryItemDependencyResolution {
  readonly internalDependencies: readonly string[]
  readonly hostDependencies: readonly string[]
  readonly npmDependencies: readonly string[]
}

const REGISTRY_URL_ITEM_RE = /\/r\/([^/?#]+)\.json$/
const REGISTRY_SCOPED_ITEM_RE = /^@[^/]+\/([^/?#]+)$/
const REGISTRY_REPO_ITEM_RE = /^[^/]+\/[^/]+\/([^/?#]+)$/

function extractRegistryItemSlug(rawDependency: string): string | null {
  const trimmed = rawDependency.trim()
  if (trimmed.length === 0) {
    return null
  }
  const urlMatch = REGISTRY_URL_ITEM_RE.exec(trimmed)
  if (urlMatch?.[1]) {
    return urlMatch[1]
  }
  const scopedMatch = REGISTRY_SCOPED_ITEM_RE.exec(trimmed)
  if (scopedMatch?.[1]) {
    return scopedMatch[1]
  }
  const repoMatch = REGISTRY_REPO_ITEM_RE.exec(trimmed)
  if (repoMatch?.[1]) {
    return repoMatch[1]
  }
  return null
}

function isPlainRecord(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function formatRegistryCssTree(
  css: RegistryCssTree | null | undefined,
  indent = "",
): string {
  if (!isPlainRecord(css)) {
    return ""
  }
  const blocks: string[] = []
  for (const [key, value] of Object.entries(css)) {
    if (typeof value === "string") {
      blocks.push(`${indent}${key}: ${value};`)
    } else if (isPlainRecord(value)) {
      const inner = formatRegistryCssTree(value, `${indent}  `)
      if (inner.length > 0) {
        blocks.push(`${indent}${key} {\n${inner}\n${indent}}`)
      }
    }
  }
  return blocks.join("\n")
}

export function resolveRegistryItemDependencies(
  itemName: string,
  catalogItems: readonly RegistryGraphItemLike[],
  catalogComponentsByName?: Readonly<Record<string, RegistryGraphItemLike>>,
  sourcesByName?: Readonly<Record<string, RegistryGraphItemLike>>,
): RegistryItemDependencyResolution {
  const componentEntry =
    catalogComponentsByName && Object.hasOwn(catalogComponentsByName, itemName)
      ? catalogComponentsByName[itemName]
      : undefined
  if (
    componentEntry?.internalDependencies &&
    componentEntry.hostDependencies &&
    componentEntry.npmDependencies
  ) {
    return {
      internalDependencies: componentEntry.internalDependencies,
      hostDependencies: componentEntry.hostDependencies,
      npmDependencies: componentEntry.npmDependencies,
    }
  }

  const graph = new Map<string, RegistryGraphItemLike>()
  for (const item of catalogItems) {
    graph.set(item.name, item)
  }
  if (sourcesByName) {
    for (const [name, sourceItem] of Object.entries(sourcesByName)) {
      if (!graph.has(name)) {
        graph.set(name, sourceItem)
      }
    }
  }

  const target = graph.get(itemName)
  if (
    target?.internalDependencies &&
    target.hostDependencies &&
    target.npmDependencies
  ) {
    return {
      internalDependencies: target.internalDependencies,
      hostDependencies: target.hostDependencies,
      npmDependencies: target.npmDependencies,
    }
  }

  const visited = new Set<string>()
  const internalOrder: string[] = []
  const internalSeen = new Set<string>()
  const hostSeen = new Set<string>()
  const npmSeen = new Set<string>()

  const visit = (name: string) => {
    if (visited.has(name)) {
      return
    }
    visited.add(name)
    const entry = graph.get(name)
    if (!entry) {
      return
    }

    for (const npmDep of entry.dependencies ?? []) {
      npmSeen.add(npmDep)
    }

    for (const rawDep of entry.registryDependencies ?? []) {
      const candidateSlug = extractRegistryItemSlug(rawDep)
      if (candidateSlug && graph.has(candidateSlug)) {
        visit(candidateSlug)
        if (candidateSlug !== itemName && !internalSeen.has(candidateSlug)) {
          internalSeen.add(candidateSlug)
          internalOrder.push(candidateSlug)
        }
      } else if (graph.has(rawDep)) {
        visit(rawDep)
        if (rawDep !== itemName && !internalSeen.has(rawDep)) {
          internalSeen.add(rawDep)
          internalOrder.push(rawDep)
        }
      } else if (!rawDep.includes("://") && !rawDep.includes("/")) {
        hostSeen.add(rawDep)
      }
    }
  }

  visit(itemName)

  return {
    internalDependencies: internalOrder,
    hostDependencies: [...hostSeen].sort(),
    npmDependencies: [...npmSeen].sort(),
  }
}
