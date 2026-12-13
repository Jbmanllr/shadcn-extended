import {
  DEFAULT_PACKAGE_MANAGER,
  formatShadcnAddCommand,
  getStockCliCommand,
  type PackageManager,
} from "../families/package-manager.ts"
import type { UnifiedCatalogItem } from "../families/unified-catalog.ts"
import {
  SITE_CONFIG,
  type RegistryCliAddressing,
  type SiteConfig,
} from "./site-config.ts"
import { normalizeOrigin } from "./site-config-core.mjs"
import { DEFAULT_NAMESPACE_PREFIX } from "../../../../scripts/lib/registry-addressing.mjs"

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
  pm: PackageManager = DEFAULT_PACKAGE_MANAGER,
  options: CliCommandOptions = {},
  config: SiteConfig = SITE_CONFIG,
): string {
  const target = formatRegistryTarget(item, options, config)
  return formatShadcnAddCommand([target], pm)
}

export function formatUnifiedAddCommand(
  item: UnifiedCatalogItem,
  pm: PackageManager = DEFAULT_PACKAGE_MANAGER,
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
