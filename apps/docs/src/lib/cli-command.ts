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

export { PACKAGE_MANAGERS, type PackageManager }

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

export function formatStockAddCommand(
  item: string,
  pm: PackageManager = "pnpm",
): string {
  return getStockCliCommand(item, pm)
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
