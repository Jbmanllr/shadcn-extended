import type ts from "typescript"
import type { StylesheetRuleIndex } from "./css-syntax.mjs"
import type { ModuleReference } from "./registry-scan.mjs"

export interface RscSourceEntry {
  readonly relPath: string
  readonly source: string
  readonly parsedSourceFile?: ts.SourceFile | undefined
}

export declare function hasUseClientDirective(
  sourceFile: ts.SourceFile,
): boolean

export declare function validateRscBoundaryPurity(
  entries: readonly RscSourceEntry[],
  options?: {
    readonly stockClientAliases?: ReadonlySet<string> | undefined
  },
): string[]

export declare function validateDateTimePurity(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export interface ManifestItemEntry {
  readonly relPath: string
  readonly item: {
    readonly name?: string | undefined
    readonly css?: Record<string, unknown> | undefined
    readonly dependencies?: readonly unknown[] | undefined
    readonly devDependencies?: readonly unknown[] | undefined
  }
}

export declare function validateStockFirstZeroRestyle(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateManifestCssMirrorSync(
  manifestEntries: readonly ManifestItemEntry[],
  indexCssSource: string | StylesheetRuleIndex,
  options?: {
    readonly indexCssPath?: string | undefined
  },
): string[]

export declare function validateTemporalImports(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
  sites?: readonly ModuleReference[],
): string[]

export declare function validateManifestDepSpecifierConsistency(
  manifestEntries: readonly ManifestItemEntry[],
): string[]

export declare function validateNoStaticJsxInspection(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoDirectMatchMedia(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoAsNever(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoTestId(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]
