import type ts from "typescript"

import type {
  SourceInspectionContext,
  SourceInspectionResult,
} from "./source-context.mjs"

export interface RscSourceEntry {
  readonly relPath: string
  readonly source: string
  readonly parsedSourceFile?: ts.SourceFile | undefined
}

export interface ManifestDepEntry {
  readonly relPath: string
  readonly item: {
    readonly name?: string | undefined
    readonly dependencies?: readonly unknown[] | undefined
    readonly devDependencies?: readonly unknown[] | undefined
  }
}

export declare function validateRscBoundaryPurity(
  entries: readonly (RscSourceEntry | SourceInspectionResult)[],
  options?: {
    readonly stockClientAliases?: ReadonlySet<string> | undefined
  },
): string[]

export declare function validateManifestDepSpecifierConsistency(
  manifestEntries: readonly ManifestDepEntry[],
): string[]

export declare function checkDateTimePurity(
  ctx: SourceInspectionContext,
): string[]

export declare function checkTemporalImports(
  ctx: SourceInspectionContext,
): string[]

export declare function checkStockFirstZeroRestyle(
  ctx: SourceInspectionContext,
): string[]

export declare function checkNoStaticJsxInspection(
  ctx: SourceInspectionContext,
): string[]

export declare function checkNoDirectMatchMedia(
  ctx: SourceInspectionContext,
): string[]

export declare function checkNoAsNever(ctx: SourceInspectionContext): string[]

export declare function checkNoTestId(ctx: SourceInspectionContext): string[]

export declare function checkNoRawUseLayoutEffect(
  ctx: SourceInspectionContext,
): string[]
