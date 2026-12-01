export interface RegistryItemLike {
  readonly name?: unknown
  readonly dependencies?: readonly string[] | undefined
  readonly registryDependencies?: readonly string[] | undefined
  readonly files?:
    | readonly {
        readonly path?: string | undefined
        readonly content?: string | undefined
      }[]
    | undefined
  readonly [key: string]: unknown
}

export interface CapabilityIsolationRule {
  readonly forbiddenTransitiveRegistryDeps?: readonly string[] | undefined
  readonly forbiddenTransitivePackages?: readonly string[] | undefined
  readonly forbiddenDirectPackages?: readonly string[] | undefined
}

export interface TransitiveRegistryGraph {
  readonly found: boolean
  readonly visitedInternal: ReadonlySet<string>
  readonly registryDependencies: ReadonlySet<string>
  readonly directDependencies: ReadonlySet<string>
  readonly transitiveDependencies: ReadonlySet<string>
}

export declare const ICON_LIBRARY_PACKAGES: readonly string[]

export declare const TIER2_CAPABILITY_ISOLATION_RULES: Readonly<
  Record<string, CapabilityIsolationRule>
>

export declare const TIER3_CAPABILITY_ISOLATION_RULES: Readonly<
  Record<string, CapabilityIsolationRule>
>

export declare const ALL_CAPABILITY_ISOLATION_RULES: Readonly<
  Record<string, CapabilityIsolationRule>
>

export declare function normalizeRegistryDependencyName(dep: string): string

export declare function resolveTransitiveRegistryGraph(
  itemName: string,
  itemsByName: ReadonlyMap<string, RegistryItemLike>,
  rootDir?: string,
): TransitiveRegistryGraph

export declare function validateCapabilityIsolation(
  itemsOrMap:
    ReadonlyMap<string, RegistryItemLike> | readonly RegistryItemLike[],
  options?: {
    readonly rootDir?: string | undefined
    readonly rules?:
      Readonly<Record<string, CapabilityIsolationRule>> | undefined
  },
): string[]

export declare function loadBuiltRegistryItemsMap(
  builtDir: string,
): Map<string, RegistryItemLike>
