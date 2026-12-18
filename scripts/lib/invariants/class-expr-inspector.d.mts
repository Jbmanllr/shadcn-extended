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
