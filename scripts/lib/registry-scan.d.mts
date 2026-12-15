import type ts from "typescript"

export declare const ROOT_DIR: string
export declare const REGISTRY_DIR: string
export declare const REGISTRY_CORE_DIR: string
export declare const REGISTRY_SHADCN_DIR: string
export declare const ROOT_REGISTRY_PATH: string
export declare const INTERNAL_GITHUB_PREFIX: string
export declare const ALLOWED_REACT_PACKAGES: readonly string[]
export declare const INTERNAL_UI_ITEMS: ReadonlySet<string>
export declare const VALID_SHADCN_TARGET_ALIASES: ReadonlySet<string>
export declare const BARREL_FILENAMES: ReadonlySet<string>
export declare const SOURCE_EXTENSIONS_RE: RegExp
export declare const FORBIDDEN_PACKAGES: readonly string[]

export declare function isPackageMatch(
  specifier: string,
  packagePattern: string,
): boolean

export declare function getNpmPackageName(specifier: string): string

export declare function normalizeRegistryDependencyName(dep: unknown): string

export declare function toPosixPath(filePath: string): string

export declare function stripSourceExtension(specifier: string): string

export declare function getRegistryLayerRoot(filePath: string): string | null
export declare function isRegistryPath(filePath: string): boolean
export declare function isRegistryUiPath(filePath: string): boolean
export declare function isRegistryExamplePath(filePath: string): boolean

export declare function registryUiEntryName(itemName: string): string
export declare function registryPathToConsumerAlias(
  fileRelPath: string,
): string | null

export declare function walkFiles(dir: string): string[]

export declare function parseSourceFile(
  source: string,
  fileName?: string,
  setParentNodes?: boolean,
): ts.SourceFile

export declare function unwrapTypeExpressions(
  expr: ts.Expression | undefined,
): ts.Expression | undefined
export declare function getStaticPropertyName(
  name: ts.PropertyName,
): string | null

export interface ModuleReference {
  readonly specifier: string
  readonly node: ts.StringLiteralLike
  readonly isTypeOnly: boolean
  readonly isDynamicImport: boolean
}
export declare function moduleReference(node: ts.Node): ModuleReference | null
export declare function collectModuleSpecifierSites(
  sourceFile: ts.SourceFile,
  onGlob?: (args: ts.NodeArray<ts.Expression>) => void,
): ModuleReference[]
export declare function extractImportSpecifiers(
  sourceOrFile: string | ts.SourceFile,
  fileName?: string,
): string[]

export interface RegistrySources {
  readonly rootDir?: string | undefined
  readonly parsedSourceByRelPath?:
    ReadonlyMap<string, ts.SourceFile> | undefined
  readonly specifiersByRelPath?:
    ReadonlyMap<string, readonly string[]> | undefined
}

export declare function readRegistryFileSpecifiers(
  file: {
    readonly path?: string | undefined
    readonly content?: string | undefined
  },
  sources: RegistrySources,
): readonly string[]

export declare function detectDependencyCycles(
  graph: ReadonlyMap<string, Iterable<string>>,
  label: string,
): string[]

export interface LexicalBinding {
  readonly decl: ts.VariableDeclaration
  readonly initializer: ts.Expression
  readonly bindingKind: "const" | "let" | "var"
  readonly propertyPath: readonly string[]
}

export declare function parseWithParents(
  source: string,
  relPosix: string,
): ts.SourceFile
export declare function getLineNumber(
  sourceFile: ts.SourceFile,
  node: ts.Node,
): number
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

export declare function collectSpreadObjects(
  rawExpr: ts.Expression | undefined,
  visited?: ReadonlySet<ts.Node>,
): ts.ObjectLiteralExpression[]
export declare function isStringChunkNode(node: ts.Node): boolean
export declare function stringChunkContext(
  node: ts.Node,
): "declaration" | "dynamic-import" | "value"
