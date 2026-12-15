import type ts from "typescript"

export interface ClassTextNodeEntry {
  readonly text: string
  readonly chunkNode: ts.Node
}

export interface ClassBranchEntry {
  readonly text: string
  readonly sources: readonly ts.Node[]
}

export declare function collectLexicalClassTextNodes(
  rawExpr: ts.Expression | undefined,
  visited?: ReadonlySet<ts.Node>,
): ClassTextNodeEntry[]
export declare function collectLexicalClassBranches(
  rawExpr: ts.Expression | undefined,
  consumedConstDecls?: Set<ts.Node>,
  visited?: ReadonlySet<ts.Node>,
  options?: {
    readonly getSignature?: ((branch: ClassBranchEntry) => string) | undefined
  },
): ClassBranchEntry[]
export declare function hasAnyAncestorInSet(
  node: ts.Node | undefined,
  nodeSet: Pick<ReadonlySet<ts.Node>, "has">,
): boolean
export declare function collectStringChunks(root: ts.Node): ts.Node[]
export declare function getPaddingAxisSignature(classText: string): string
export declare function hasHorizontalPadding(classText: string): boolean
export declare function hasVerticalPadding(classText: string): boolean
export declare function hasDocumentedOverflowReason(
  node: ts.Node,
  sourceFile: ts.SourceFile,
  lines: string[],
  commentRe: RegExp,
): boolean
export interface ForbiddenThemeSelectorHit {
  readonly token: string
  readonly selector: string
  readonly atRules: readonly string[]
}

export interface ForbiddenThemeTokenHit {
  readonly kind: "at-rule" | "token"
  readonly token: string
  readonly selector: string
  readonly atRules: readonly string[]
}

export declare function getEffectiveClassTextForChunk(chunk: ts.Node): string
export declare function findForbiddenThemeSelectorsInManifestCss(
  cssObj: unknown,
  atRules?: readonly string[],
): ForbiddenThemeSelectorHit[]
export declare function findForbiddenThemeTokensInManifestCss(
  cssObj: unknown,
  atRules?: readonly string[],
  parentSelector?: string,
): ForbiddenThemeTokenHit[]
