import type { ManifestEntry } from "./build-registry.mjs"
import type { RegistryItemLike } from "./lib/capability-isolation.mjs"
import type { RegistrySources } from "./lib/registry-scan.mjs"

export declare function validateManifestItemMetadata(
  item: Record<string, unknown>,
  relManifest: string,
): string[]

export declare function validateImportSpecifier(
  specifier: string,
  relPath: string,
): string | null

export declare function validateLayerImport(
  importerRelPath: string,
  specifier: string,
  options?: {
    readonly foundationUiNames?: ReadonlySet<string> | undefined
    readonly coreProviderNames?: ReadonlySet<string> | undefined
    readonly stockUiNames?: ReadonlySet<string> | undefined
  },
): string | null

export declare function validateManifestFilesCoverage(
  manifestEntries: readonly ManifestEntry[],
  registryFiles: readonly string[],
  scanRootDir?: string,
): string[]

export declare function validateManifestDependencySync(
  items: readonly RegistryItemLike[],
  options?: RegistrySources & {
    readonly stockUiNames?: ReadonlySet<string> | undefined
  },
): string[]

export declare function validateWorkspaceConsumers(
  scanRootDir?: string,
  items?: readonly RegistryItemLike[],
): string[]

export interface RunRegistryInvariantsOptions {
  readonly rootDir?: string | undefined
  readonly strictRuleKeys?: boolean | undefined
}

export declare function runRegistryInvariants(
  options?: RunRegistryInvariantsOptions,
): {
  readonly errors: string[]
  readonly manifestCount: number
}
