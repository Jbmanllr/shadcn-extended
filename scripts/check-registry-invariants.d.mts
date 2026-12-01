export function validateManifestItemMetadata(
  item: Record<string, unknown>,
  relManifest: string,
): string[]

export function validateImportSpecifier(
  specifier: string,
  relPath: string,
): string | null

export function validateManifestRegistryDependency(
  regDep: string,
  relManifest: string,
): string | null

export function validateCapabilityIsolation(
  items: readonly Record<string, unknown>[],
): string[]
