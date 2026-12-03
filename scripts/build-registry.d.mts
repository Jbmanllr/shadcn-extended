export interface ManifestEntry {
  readonly category: string
  readonly fullPath: string
}

export function discoverManifestPaths(): ManifestEntry[]
export function assembleRegistryObject(): {
  readonly $schema: string
  readonly name: string
  readonly homepage: string
  readonly items: readonly Record<string, unknown>[]
}
export function serializeRegistry(registryObj: unknown): string
export function rewriteDependency(dep: string, prefix: string): string
export function cleanStaleRegistryOutputs(outputDir: string): string[]
