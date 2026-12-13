import type { Plugin } from "vite"

export interface AliasRoot {
  readonly prefix: string
  readonly directories: readonly string[]
}

export interface RolldownCodeSplittingGroup {
  readonly name: string
  readonly test: RegExp
}

export declare const ALIAS_ROOTS: readonly AliasRoot[]

export declare const ROLLDOWN_CODE_SPLITTING_GROUPS: readonly RolldownCodeSplittingGroup[]

export declare function registryAliasPlugin(): Plugin
