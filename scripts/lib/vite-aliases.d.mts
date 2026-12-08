import type { Plugin } from "vite"

export interface AliasRoot {
  readonly prefix: string
  readonly directories: readonly string[]
}

export interface RolldownCodeSplittingGroup {
  readonly name: string
  readonly test: RegExp
}

export interface RegistryAliasPluginOptions {
  readonly prependDirectories?:
    Readonly<Record<string, readonly string[]>> | undefined
}

export declare function loadAliasRootsFromTsconfig(
  rootDir?: string,
): readonly AliasRoot[]

export declare const ALIAS_ROOTS: readonly AliasRoot[]

export declare const ROLLDOWN_CODE_SPLITTING_GROUPS: readonly RolldownCodeSplittingGroup[]

export declare function registryAliasPlugin(
  options?: RegistryAliasPluginOptions,
): Plugin
