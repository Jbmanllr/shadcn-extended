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
import { normalizeOrigin } from "./site-config-core.mjs"
import {
  normalizePackageManager,
  PM_STORAGE_KEY,
  type StorageLike,
} from "./style-preference.ts"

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
  const target =
    storage !== undefined
      ? storage
      : typeof window !== "undefined"
        ? window.localStorage
        : null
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
  if (typeof window === "undefined") {
    return "pnpm"
  }
  return readStoredPackageManager(window.localStorage)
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
  const target =
    storage !== undefined
      ? storage
      : typeof window !== "undefined"
        ? window.localStorage
        : null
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
        : "@shadcn-extended")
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
