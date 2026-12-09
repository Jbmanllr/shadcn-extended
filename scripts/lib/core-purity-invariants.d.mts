import type ts from "typescript"

export declare const CORE_STYLE_HELPER_PACKAGES: readonly string[]
export declare const CORE_FORBIDDEN_STYLE_ALIASES: readonly string[]
export declare const CORE_ALWAYS_FORBIDDEN_PACKAGES: readonly string[]
export declare const CORE_FORBIDDEN_ROOT_BARRELS: ReadonlySet<string>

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
  options?: {
    readonly rootDir?: string | undefined
    readonly parsedSourceByRelPath?:
      ReadonlyMap<string, ts.SourceFile> | undefined
    readonly specifiersByRelPath?:
      ReadonlyMap<string, readonly string[]> | undefined
  },
): string[]
