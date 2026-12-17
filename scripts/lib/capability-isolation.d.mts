import type {
  RegistryItemLike,
  RegistryItemsInput,
  RegistrySources,
} from "./registry-scan.mjs"

export type { RegistryItemLike }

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

export declare const TEMPORAL_FORBIDDEN_PACKAGES: readonly string[]
export declare const ICON_LIBRARY_PACKAGES: readonly string[]
export declare const TIER1_CAPABILITY_ISOLATION_RULES: Readonly<
  Record<string, CapabilityIsolationRule>
>
export declare const ALL_CAPABILITY_ISOLATION_RULES: Readonly<
  Record<string, CapabilityIsolationRule>
>

export declare function validateCapabilityIsolation(
  itemsOrMap: RegistryItemsInput,
  options?: RegistrySources & {
    readonly rules?:
      Readonly<Record<string, CapabilityIsolationRule>> | undefined
    readonly strictRuleKeys?: boolean | undefined
    readonly allowedRegistryDepUrlPrefix?: string | null | undefined
  },
): string[]
