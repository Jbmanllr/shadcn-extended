import type ts from "typescript"

export type {
  ClassifiedRegistryDependency,
  RegistrySiteAddressing,
} from "./registry-addressing.mjs"
export {
  classifyRegistryDependency,
  INTERNAL_GITHUB_PREFIX,
  LEGACY_GITHUB_PREFIX,
  normalizeRegistryDependencyName,
  resolvePublishedRegistryDependencyName,
  sameRegistryDependencyName,
  toPosixPath,
} from "./registry-addressing.mjs"

export declare const ROOT_DIR: string
export declare const REGISTRY_DIR: string
export declare const REGISTRY_CORE_DIR: string
export declare const REGISTRY_SHADCN_DIR: string
export declare const ROOT_REGISTRY_PATH: string
export declare const SHADCN_REGISTRY_SCHEMA: string
export declare const ALLOWED_REACT_PACKAGES: readonly string[]
export declare const INTERNAL_UI_ITEMS: ReadonlySet<string>
export declare const EXTENDED_UI_ALIAS_PREFIX: string
export declare const VALID_MANIFEST_ITEM_TYPES: ReadonlySet<string>
export declare const REGISTRY_TIER_ORDER: readonly [1, 2, 3]
export declare const VALID_REGISTRY_TIERS: ReadonlySet<number>
export declare const DEFAULT_REGISTRY_TIER: 1
export declare const VALID_SHADCN_TARGET_ALIASES: ReadonlySet<string>
export declare const BARREL_FILENAMES: ReadonlySet<string>
export declare const SOURCE_EXTENSIONS_RE: RegExp
export declare const FORBIDDEN_PACKAGES: readonly string[]

export declare function isPackageMatch(
  specifier: string,
  packagePattern: string,
): boolean

export declare function getNpmPackageName(specifier: string): string

export interface RegistryItemLike {
  readonly name?: unknown
  readonly type?: unknown
  readonly dependencies?: readonly string[] | undefined
  readonly devDependencies?: readonly string[] | undefined
  readonly registryDependencies?: readonly string[] | undefined
  readonly files?:
    | readonly {
        readonly path?: string | undefined
        readonly type?: string | undefined
        readonly target?: string | undefined
        readonly content?: string | undefined
      }[]
    | undefined
  readonly css?: Readonly<Record<string, unknown>> | undefined
  readonly cssVars?: Readonly<Record<string, unknown>> | undefined
}

export type RegistryItemsInput<T extends RegistryItemLike = RegistryItemLike> =
  | ReadonlyMap<string, T>
  | readonly T[]
  | { readonly items?: readonly T[] | undefined }

export declare function toRegistryItemsMap<
  T extends RegistryItemLike = RegistryItemLike,
>(itemsOrMap: RegistryItemsInput<T> | null | undefined): ReadonlyMap<string, T>

export declare function stripSourceExtension(specifier: string): string

export declare function getRegistryLayerRoot(filePath: string): string | null
export declare function isRegistryPath(filePath: string): boolean
export declare function isRegistryUiPath(filePath: string): boolean
export declare function isRegistryExamplePath(filePath: string): boolean
export declare function isDocsPlaygroundOrRecipePath(filePath: string): boolean

export declare function registryUiEntryName(itemName: string): string
export declare function registryPathToConsumerAlias(
  fileRelPath: string,
): string | null

export type RegistryItemKind =
  "public-ui" | "internal-ui" | "hook" | "style" | "lib" | "demo"

export type RegistryTier = 1 | 2 | 3

export interface RegistryItemKindClassification {
  readonly kind: RegistryItemKind | null
  readonly error: string | null
}

export declare function classifyRegistryItemKind(
  item: RegistryItemLike,
): RegistryItemKindClassification

export interface RegistryFileOwnership {
  readonly owner: string
  readonly sourcePath: string
  readonly alias: string | null
  readonly destination: string | null
  readonly layer: string | null
  readonly type: string | null
}

export interface NonEntryUiAliasOwner {
  readonly owner: string
  readonly baseName: string
  readonly sourcePath: string
}

export interface NonEntryCoreAliasOwner {
  readonly owner: string
  readonly baseName: string
  readonly sourcePath: string
  readonly entryAlias: string | null
}

export interface RegistryCatalogEntry<
  T extends RegistryItemLike = RegistryItemLike,
> {
  readonly name: string
  readonly type: string
  readonly kind: RegistryItemKind | null
  readonly tier: RegistryTier | null
  readonly effectiveTier: RegistryTier
  readonly isInternal: boolean
  readonly entryFilePath: string | null
  readonly entryFileError: string | null
  readonly importPath: string | null
  readonly layer: string | null
  readonly files: readonly RegistryFileOwnership[]
  readonly item: T
}

export interface RegistryCatalog<
  T extends RegistryItemLike = RegistryItemLike,
> {
  readonly entries: readonly RegistryCatalogEntry<T>[]
  readonly entriesByName: ReadonlyMap<string, RegistryCatalogEntry<T>>
  readonly itemsByName: ReadonlyMap<string, T>
  readonly byKind: Readonly<
    Record<RegistryItemKind, readonly RegistryCatalogEntry<T>[]>
  >
  readonly aliasToOwner: ReadonlyMap<string, RegistryFileOwnership>
  readonly destinationToOwner: ReadonlyMap<string, RegistryFileOwnership>
  readonly ownerLayersByAlias: ReadonlyMap<string, ReadonlySet<string>>
  readonly ownerLayerByItemName: ReadonlyMap<string, string>
  readonly nonEntryUiAliases: ReadonlyMap<string, NonEntryUiAliasOwner>
  readonly nonEntryCoreAliases: ReadonlyMap<string, NonEntryCoreAliasOwner>
  readonly ownershipErrors: readonly string[]
  readonly validationErrors: readonly string[]
}

export interface BuildRegistryCatalogOptions {
  readonly manifestRelPathByName?: ReadonlyMap<string, string> | undefined
}

export declare function buildRegistryCatalog<
  T extends RegistryItemLike = RegistryItemLike,
>(
  itemsOrMap: RegistryItemsInput<T> | null | undefined,
  options?: BuildRegistryCatalogOptions,
): RegistryCatalog<T>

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

export declare function expandExecutableGlobImports(
  files: readonly string[],
  importer: string,
  args: readonly ts.Expression[],
): string[]

export declare function collectExecutableGlobImports(
  sourceFile: ts.SourceFile,
  importer: string,
  files: readonly string[],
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

export declare function parseWithParents(
  source: string,
  relPosix: string,
): ts.SourceFile

export interface DisallowedUrlRegistryDependency {
  readonly owner: string
  readonly dep: string
}

export interface ResolveTransitiveRegistryGraphOptions extends RegistrySources {
  readonly specifierCache?:
    Map<RegistryItemLike, ReadonlySet<string>> | undefined
  readonly includeSourceSpecifiers?: boolean | undefined
  readonly allowedRegistryDepUrlPrefix?: string | null | undefined
  readonly excludeNames?: ReadonlySet<string> | undefined
  readonly publishedSite?: RegistrySiteAddressing | undefined
}

export interface TransitiveRegistryGraph {
  readonly found: boolean
  readonly visitedInternal: ReadonlySet<string>
  readonly orderedInternal: readonly string[]
  readonly internalDependencies: readonly string[]
  readonly hostDependencies: readonly string[]
  readonly npmDependencies: readonly string[]
  readonly registryDependencies: ReadonlySet<string>
  readonly directDependencies: ReadonlySet<string>
  readonly transitiveDependencies: ReadonlySet<string>
  readonly disallowedUrlRegistryDeps: readonly DisallowedUrlRegistryDependency[]
}

export declare function resolveTransitiveRegistryGraph(
  roots: string | Iterable<string>,
  itemsOrMap: RegistryItemsInput,
  rootDirOrOptions?: string | ResolveTransitiveRegistryGraphOptions,
): TransitiveRegistryGraph

export interface LoadedBuiltRegistryFile {
  readonly fileName: string
  readonly filePath: string
  readonly parsed: Record<string, unknown>
}

export interface LoadedBuiltRegistryDirectory<
  T extends RegistryItemLike = RegistryItemLike,
> {
  readonly itemsByName: Map<string, T>
  readonly registryIndex: Record<string, unknown> | null
  readonly files: readonly LoadedBuiltRegistryFile[]
}

export declare function isShadcnRegistrySchema(parsed: unknown): boolean

export declare function loadBuiltRegistryDirectory<
  T extends RegistryItemLike = RegistryItemLike,
>(
  builtDir: string,
  options?: {
    readonly ignoreInvalidJson?: boolean | undefined
    readonly requireSchema?: boolean | undefined
  },
): LoadedBuiltRegistryDirectory<T>

export declare function loadBuiltRegistryItemsMap<
  T extends RegistryItemLike = RegistryItemLike,
>(builtDir: string): Map<string, T>
