import type ts from "typescript"

export interface LexicalBinding {
  readonly decl: ts.VariableDeclaration
  readonly initializer: ts.Expression
  readonly bindingKind: "const" | "let" | "var"
  readonly propertyPath: readonly string[]
}

export interface DestructuredPathEntry {
  readonly path: readonly string[]
  readonly node: ts.BindingElement
}

export type FileImportBinding =
  | {
      readonly kind: "import-namespace"
      readonly module: string
      readonly localName: string
      readonly node: ts.NamespaceImport
    }
  | {
      readonly kind: "import-default"
      readonly module: string
      readonly localName: string
      readonly node: ts.Identifier
    }
  | {
      readonly kind: "import-equals"
      readonly module: string
      readonly localName: string
      readonly node: ts.ImportEqualsDeclaration
    }
  | {
      readonly kind: "import-named"
      readonly module: string
      readonly importedName: string
      readonly localName: string
      readonly node: ts.ImportSpecifier
    }

export type LexicalReferenceRoot =
  | FileImportBinding
  | {
      readonly kind: "global"
      readonly name: string
      readonly node: ts.Identifier
    }
  | {
      readonly kind: "local"
      readonly name: string
      readonly node: ts.Identifier
    }
  | {
      readonly kind: "expression"
      readonly node: ts.Expression
    }

export interface LexicalReferenceStep {
  readonly decl: ts.VariableDeclaration
  readonly propertyPath: readonly string[]
}

export interface LexicalReference {
  readonly root: LexicalReferenceRoot
  readonly path: readonly string[]
  readonly steps: readonly LexicalReferenceStep[]
}

export interface JsxPropEntry {
  readonly name: string
  readonly value: ts.Expression | null
  readonly attrNode: ts.JsxAttributeLike
  readonly propNode:
    ts.JsxAttribute | ts.PropertyAssignment | ts.ShorthandPropertyAssignment
  readonly isSpread: boolean
}

export interface ClassTextNodeEntry {
  readonly text: string
  readonly chunkNode: ts.Node
}

export interface ClassBranchEntry {
  readonly text: string
  readonly sources: readonly ts.Node[]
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

export declare function getLineNumber(
  sourceFile: ts.SourceFile,
  node: ts.Node,
): number
export declare function unwrapEnclosingTypeWrappers(node: ts.Node): ts.Node
export declare function hasAnyAncestorInSet(
  node: ts.Node | undefined,
  nodeSet: Pick<ReadonlySet<ts.Node>, "has">,
): boolean
export declare function isStringChunkNode(node: ts.Node): boolean
export declare function stringChunkContext(
  node: ts.Node,
): "declaration" | "dynamic-import" | "value"
export declare function collectStringChunks(root: ts.Node): ts.Node[]

export declare function collectDestructuredPaths(
  bindingName: ts.BindingName,
  prefix?: readonly string[],
): DestructuredPathEntry[]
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
export declare function getMemberKey(
  expr: ts.Expression,
  visited?: ReadonlySet<ts.Node>,
): string | null

export declare function collectFileImports(
  sourceFile: ts.SourceFile,
): ReadonlyMap<string, FileImportBinding>
export declare function resolveLexicalReference(
  rawExpr: ts.Expression | undefined,
  imports?: ReadonlyMap<string, FileImportBinding>,
  visited?: ReadonlySet<ts.Node>,
): LexicalReference | null
export declare function collectJsxProps(
  jsxElement: ts.JsxOpeningElement | ts.JsxSelfClosingElement,
  sourceFile: ts.SourceFile,
): JsxPropEntry[]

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
export declare function findForbiddenThemeSelectorsInManifestCss(
  cssObj: unknown,
  atRules?: readonly string[],
): ForbiddenThemeSelectorHit[]
export declare function findForbiddenThemeTokensInManifestCss(
  cssObj: unknown,
  atRules?: readonly string[],
  parentSelector?: string,
): ForbiddenThemeTokenHit[]
