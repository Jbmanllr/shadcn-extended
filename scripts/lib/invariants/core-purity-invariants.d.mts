import type { RegistryCatalog, RegistrySources } from "../registry-scan.mjs"
import type { SourceInspectionContext } from "./source-context.mjs"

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

export declare function checkCoreTargetAgnosticPurity(
  ctx: SourceInspectionContext,
): string[]

export declare function validateCoreManifestPurity(
  item: Record<string, unknown>,
  relManifest: string,
): string[]

export declare function validateCrossTargetIsolation(
  manifestEntries: readonly CoreIsolationManifestEntry[],
  options?: RegistrySources & {
    readonly catalog?: RegistryCatalog | undefined
  },
): string[]
