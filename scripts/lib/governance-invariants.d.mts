import type ts from "typescript"
import type { FileImportBinding, JsxPropEntry } from "./ast-inspector.mjs"
import type { StylesheetRuleIndex } from "./css-syntax.mjs"
import type { ModuleReference } from "./registry-scan.mjs"

export type SourceStringChunkNode =
  | ts.StringLiteral
  | ts.NoSubstitutionTemplateLiteral
  | ts.TemplateHead
  | ts.TemplateMiddle
  | ts.TemplateTail

export interface SourceInspectionContext {
  readonly source: string
  readonly relPath: string
  readonly relPosix: string
  readonly sourceFile: ts.SourceFile
  readonly hasUseClient: boolean
  readonly imports: ReadonlyMap<string, FileImportBinding>
  readonly lines: readonly string[]
  readonly sites: readonly ModuleReference[]
  readonly moduleLiterals: ReadonlySet<ts.Node>
  readonly jsxElements: readonly (
    ts.JsxOpeningElement | ts.JsxSelfClosingElement
  )[]
  readonly stringChunks: readonly SourceStringChunkNode[]
  readonly calls: readonly ts.CallExpression[]
  readonly objectDestructuringDecls: readonly ts.VariableDeclaration[]
  readonly identifierVarDecls: readonly ts.VariableDeclaration[]
  readonly memberAccesses: readonly (
    ts.PropertyAccessExpression | ts.ElementAccessExpression
  )[]
  readonly typeAssertions: readonly (
    ts.AsExpression | ts.TypeAssertionExpression
  )[]
  readonly propertyNodes: readonly (
    ts.JsxAttribute | ts.PropertyAssignment | ts.ShorthandPropertyAssignment
  )[]
  readonly assignments: readonly ts.BinaryExpression[]
  getJsxProps(
    jsxElement: ts.JsxOpeningElement | ts.JsxSelfClosingElement,
  ): readonly JsxPropEntry[]
}

export declare function createSourceInspectionContext(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): SourceInspectionContext

export declare function isSourceInspectionContext(
  value: unknown,
): value is SourceInspectionContext

export declare function getContextRelPosix(
  sourceOrContext: string | SourceInspectionContext,
  relPath?: string,
): string

export declare function resolveSourceInspectionContext(
  sourceOrContext: string | SourceInspectionContext,
  relPath?: string,
  parsedSourceFile?: ts.SourceFile,
): SourceInspectionContext

export interface RscSourceEntry {
  readonly relPath: string
  readonly source: string
  readonly parsedSourceFile?: ts.SourceFile | undefined
}

export declare function hasUseClientDirective(
  sourceFile: ts.SourceFile,
): boolean

export declare function validateRscBoundaryPurity(
  entries: readonly (RscSourceEntry | SourceInspectionContext)[],
  options?: {
    readonly stockClientAliases?: ReadonlySet<string> | undefined
  },
): string[]

export declare function validateDateTimePurity(
  context: SourceInspectionContext,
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
  context: SourceInspectionContext,
): string[]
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

export declare function readOverlayManifests<T>(read: (relPath: string) => T): {
  readonly adaptiveOverlayCssManifest: T
  readonly drawerKeyboardShellManifest: T
  readonly alertDrawerOverlayManifest: T
}

export declare function validateSplitSurfaceCssGovernance(options?: {
  readonly adaptiveOverlayCssManifest?: Record<string, unknown> | undefined
  readonly drawerKeyboardShellManifest?: Record<string, unknown> | undefined
  readonly alertDrawerOverlayManifest?: Record<string, unknown> | undefined
  readonly indexCssSource?: string | StylesheetRuleIndex | undefined
  readonly adaptiveOverlayCssManifestPath?: string | undefined
  readonly drawerKeyboardShellManifestPath?: string | undefined
  readonly alertDrawerOverlayManifestPath?: string | undefined
  readonly indexCssPath?: string | undefined
}): string[]

export declare function validateTemporalImports(
  context: SourceInspectionContext,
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
  context: SourceInspectionContext,
): string[]
export declare function validateNoStaticJsxInspection(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoDirectMatchMedia(
  context: SourceInspectionContext,
): string[]
export declare function validateNoDirectMatchMedia(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoAsNever(
  context: SourceInspectionContext,
): string[]
export declare function validateNoAsNever(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoTestId(
  context: SourceInspectionContext,
): string[]
export declare function validateNoTestId(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]
