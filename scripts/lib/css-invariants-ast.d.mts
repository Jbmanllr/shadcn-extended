import type ts from "typescript"

export interface LexicalBinding {
  readonly decl: ts.VariableDeclaration
  readonly initializer: ts.Expression
  readonly bindingKind: "const" | "let" | "var"
  readonly propertyPath: readonly string[]
}

export interface ClassTextNodeEntry {
  readonly text: string
  readonly chunkNode: ts.Node
}

export interface ClassBranchEntry {
  readonly text: string
  readonly sources: readonly ts.Node[]
}

export declare function parseWithParents(
  source: string,
  relPosix: string,
): ts.SourceFile
export declare function getLineNumber(
  sourceFile: ts.SourceFile,
  node: ts.Node,
): number
export declare function unwrapTypeExpressions(
  expr: ts.Expression | undefined,
): ts.Expression | undefined
export declare function isStatementScope(node: ts.Node): boolean
export declare function isIdentifierShadowed(
  identifierName: string,
  fromNode: ts.Node | undefined,
  options?: {
    readonly ignoreImports?: boolean | undefined
  },
): boolean
export declare function resolveLexicalBindings(
  identifierName: string,
  fromNode: ts.Node | undefined,
  options?: {
    readonly constOnly?: boolean | undefined
    readonly includeDestructured?: boolean | undefined
  },
): LexicalBinding[]
export declare function resolveStaticKeyExpr(
  rawExpr: ts.Expression | undefined,
  visited?: ReadonlySet<ts.Node>,
): string | null
export declare function resolveLexicalPropertyName(
  nameNode: ts.PropertyName,
): string | null
export declare function findObjectBindingPath(
  bindingName: ts.BindingName,
  targetName: string,
): string[] | null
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
  nodeSet: ReadonlySet<ts.Node>,
): boolean
export declare function collectSpreadObjects(
  rawExpr: ts.Expression | undefined,
  visited?: ReadonlySet<ts.Node>,
): ts.ObjectLiteralExpression[]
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
export declare function getPaddingAxisSignature(classText: string): string
export declare function hasHorizontalPadding(classText: string): boolean
export declare function hasVerticalPadding(classText: string): boolean
export declare function hasDocumentedOverflowReason(
  node: ts.Node,
  sourceFile: ts.SourceFile,
  lines: string[],
  commentRe: RegExp,
): boolean
export interface CssRuleBlock {
  readonly prelude: string
  readonly directDecls: string
  readonly atRules: readonly string[]
}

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
export declare function stripCssComments(cssSource: string): string
export declare function normalizeCssFragment(fragment: string): string
export declare function normalizeCssDeclarationValue(value: unknown): string
export declare function parseCssDeclarationMap(
  directDecls: string,
): Map<string, string>
export declare function splitTopLevelCssSelectors(
  selectorList: string,
): string[]
export declare function extractCssRuleBlocks(
  strippedCss: string,
  atRules?: readonly string[],
): CssRuleBlock[]
export declare function findForbiddenThemeSelectorsInManifestCss(
  cssObj: unknown,
  atRules?: readonly string[],
): ForbiddenThemeSelectorHit[]
export declare function findForbiddenThemeTokensInManifestCss(
  cssObj: unknown,
  atRules?: readonly string[],
  parentSelector?: string,
): ForbiddenThemeTokenHit[]
