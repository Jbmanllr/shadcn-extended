import type ts from "typescript"

export declare const NON_ZERO_SPACE_VALUE: string
export declare function parseWithParents(
  source: string,
  relPosix: string,
): ts.SourceFile
export declare function getLineNumber(
  sourceFile: ts.SourceFile,
  node: ts.Node,
): number
export declare function unwrapParens(
  node: ts.Node | undefined,
): ts.Node | undefined
export declare function unwrapTypeExpressions(
  expr: ts.Expression | undefined,
): ts.Expression | undefined
export declare function extractStaticTemplateText(
  expr: ts.Node | undefined,
): string | null
export declare function collectStringChunks(root: ts.Node): ts.Node[]
export declare function collectReturnExpressions(
  block: ts.Block,
): ts.Expression[]
export declare function getStaticPropertyName(
  nameNode: ts.PropertyName,
): string | null
export declare function bindingPatternContainsIdentifier(
  bindingName: ts.BindingName,
  identifierName: string,
): boolean
export declare function hasHorizontalPadding(classText: string): boolean
export declare function hasVerticalPadding(classText: string): boolean
export declare function hasDocumentedOverflowReason(
  node: ts.Node,
  sourceFile: ts.SourceFile,
  lines: string[],
  commentRe: RegExp,
): boolean
export declare function getEffectiveClassTextForChunk(chunk: ts.Node): string
