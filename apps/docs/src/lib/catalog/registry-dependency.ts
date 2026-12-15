import type { SiteConfig } from "../site-config-core.mjs"

export function sameRegistryDependencyName(
  dependency: string,
  config: SiteConfig,
): string | null {
  // Either prefix can contain the other. Only a direct child names a flat item.
  const separator = dependency.lastIndexOf("/")
  if (separator < 0) return null
  const prefix = dependency.slice(0, separator)
  if (
    prefix !== config.registryDepPrefix &&
    prefix !== `${config.registryOrigin}/r`
  ) {
    return null
  }
  const item = dependency.slice(separator + 1)
  if (prefix.startsWith("@")) return item
  return item.endsWith(".json") ? item.slice(0, -".json".length) : null
}
