import type ts from "typescript"

import type { SourceInspectionContext } from "./governance-invariants.mjs"
import type { RegistrySources } from "./registry-scan.mjs"

export declare const CORE_FORBIDDEN_STYLE_ALIASES: readonly string[]
export declare const CORE_ALWAYS_FORBIDDEN_PACKAGES: readonly string[]
export declare const CORE_FORBIDDEN_ROOT_BARRELS: ReadonlySet<string>
export declare const CORE_STYLESHEET_IMPORT_RE: RegExp

export interface CoreIsolationManifestEntry {
  readonly relPath: string
  readonly item: {
    readonly name?: string | undefined
    readonly type?: string | undefined
    readonly registryDependencies?: readonly unknown[] | undefined
    readonly files?:
      | readonly {
          readonly path?: string | undefined
          readonly type?: string | undefined
          readonly content?: string | undefined
        }[]
      | undefined
    readonly css?: unknown
    readonly cssVars?: unknown
  }
}

export declare function validateCoreTargetAgnosticPurity(
  context: SourceInspectionContext,
): string[]
export declare function validateCoreTargetAgnosticPurity(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateCoreManifestPurity(
  item: Record<string, unknown>,
  relManifest: string,
): string[]

export declare function validateCrossTargetIsolation(
  manifestEntries: readonly CoreIsolationManifestEntry[],
  options?: RegistrySources,
): string[]
