import type { RegistrySources } from "./registry-scan.mjs"

export interface RegistryItemLike {
  readonly name?: unknown
  readonly type?: unknown
  readonly dependencies?: readonly string[] | undefined
  readonly devDependencies?: readonly string[] | undefined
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
  readonly allowedTransitiveRegistryDeps?: readonly string[] | undefined
  readonly forbiddenTransitiveRegistryDeps?: readonly string[] | undefined
  readonly forbiddenTransitiveRegistryTypes?: readonly string[] | undefined
  readonly forbiddenTransitivePackages?: readonly string[] | undefined
  readonly forbiddenDirectPackages?: readonly string[] | undefined
  readonly forbidAllRegistryDeps?: boolean | undefined
  readonly allowedNonReactPackages?: readonly string[] | undefined
  readonly forbidAllNonReactPackages?: boolean | undefined
}

export interface TransitiveRegistryGraph {
  readonly found: boolean
  readonly visitedInternal: ReadonlySet<string>
  readonly registryDependencies: ReadonlySet<string>
  readonly directDependencies: ReadonlySet<string>
  readonly transitiveDependencies: ReadonlySet<string>
}

export declare const TEMPORAL_FORBIDDEN_PACKAGES: readonly string[]
export declare const ICON_LIBRARY_PACKAGES: readonly string[]
export declare const TIER1_CAPABILITY_ISOLATION_RULES: Readonly<
  Record<string, CapabilityIsolationRule>
>
export declare const ALL_CAPABILITY_ISOLATION_RULES: Readonly<
  Record<string, CapabilityIsolationRule>
>

export declare function resolveTransitiveRegistryGraph(
  itemName: string,
  itemsByName: ReadonlyMap<string, RegistryItemLike>,
  rootDir?: string,
): TransitiveRegistryGraph

export declare function validateCapabilityIsolation(
  itemsOrMap:
    ReadonlyMap<string, RegistryItemLike> | readonly RegistryItemLike[],
  options?: RegistrySources & {
    readonly rules?:
      Readonly<Record<string, CapabilityIsolationRule>> | undefined
    readonly strictRuleKeys?: boolean | undefined
    readonly allowedRegistryDepUrlPrefix?: string | null | undefined
  },
): string[]

export declare function loadBuiltRegistryItemsMap(
  builtDir: string,
): Map<string, RegistryItemLike>
