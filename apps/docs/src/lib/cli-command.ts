import {
  SITE_CONFIG,
  type RegistryCliAddressing,
  type SiteConfig,
} from "./site-config.ts"
import { normalizeOrigin } from "./site-config-core.mjs"

export type PackageManager = "pnpm" | "npm" | "yarn" | "bun"

export const PACKAGE_MANAGERS: readonly PackageManager[] = [
  "pnpm",
  "npm",
  "yarn",
  "bun",
] as const

export interface CliCommandOptions {
  readonly registryOrigin?: string | undefined
  readonly addressing?: RegistryCliAddressing | undefined
  readonly namespacePrefix?: string | undefined
}

function formatDlxCommand(pm: PackageManager, args: string): string {
  switch (pm) {
    case "pnpm":
      return `pnpm dlx ${args}`
    case "npm":
      return `npx ${args}`
    case "yarn":
      return `yarn dlx ${args}`
    case "bun":
      return `bunx --bun ${args}`
  }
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
