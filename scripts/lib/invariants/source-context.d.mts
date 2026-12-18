import type ts from "typescript"

import type { ModuleReference } from "../registry-scan.mjs"
import type { FileImportBinding, JsxPropEntry } from "./ast-inspector.mjs"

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

export declare function attachSourceContext<T extends object>(
  handle: T,
  ctx: SourceInspectionContext,
): T

export declare function getAttachedSourceContext(
  value: unknown,
): SourceInspectionContext | undefined

export declare function hasUseClientDirective(
  sourceFile: ts.SourceFile,
): boolean

export interface SourceInspectionResult {
  readonly errors: string[]
  readonly specifiers: readonly string[]
}

export declare function createSourceInspectionContext(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): SourceInspectionContext
