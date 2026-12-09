export type ComponentDocExtension = ".md" | ".mdx"

export interface GlossaryTermEntry {
  readonly term: string
  readonly summary: string
}

export interface AdrCatalogEntry {
  readonly fileName: string
  readonly title: string
}

export interface RegistryCatalogItemLike {
  readonly name: string
  readonly type: string
  readonly title?: string | undefined
  readonly description?: string | undefined
  readonly meta?: { readonly tier?: number | undefined } | undefined
}

export interface RegistryCatalogLike {
  readonly items: readonly (RegistryCatalogItemLike | Record<string, unknown>)[]
}

export interface LlmsCatalogAppendixOptions {
  readonly registry: RegistryCatalogLike
  readonly glossaryTerms?: readonly GlossaryTermEntry[] | undefined
  readonly adrs?: readonly AdrCatalogEntry[] | undefined
  readonly repoBlobBaseUrl?: string | undefined
  readonly siteUrl?: string | null | undefined
}

export interface RootLlmsTxtOptions extends LlmsCatalogAppendixOptions {
  readonly componentDocExtensions?:
    | ReadonlyMap<string, ComponentDocExtension>
    | Readonly<Record<string, ComponentDocExtension>>
    | undefined
}

export interface SyncRootLlmsTxtOptions {
  readonly rootDir?: string | undefined
  readonly outputPath?: string | undefined
  readonly siteUrl?: string | null | undefined
  readonly repoBlobBaseUrl?: string | undefined
}

export interface SyncRootLlmsTxtResult {
  readonly outputPath: string
  readonly content: string
  readonly changed: boolean
}

export declare const DEFAULT_REPO_BLOB_BASE_URL: string
export declare const ROOT_LLMS_PATH: string

export declare function parseGlossaryTerms(
  glossaryContent: string,
): readonly GlossaryTermEntry[]

export declare function extractAdrTitle(
  adrContent: string,
  fileName: string,
): string

export declare function resolveComponentDocRelPath(
  slug: string,
  componentDocExtensions?:
    | ReadonlyMap<string, ComponentDocExtension>
    | Readonly<Record<string, ComponentDocExtension>>
    | undefined,
): string

export declare function discoverComponentDocExtensions(
  docsComponentsDir?: string,
): Map<string, ComponentDocExtension>

export declare function collectLlmsCatalogInputs(options: {
  readonly rootDir?: string | undefined
  readonly registry: RegistryCatalogLike
}): {
  readonly registry: RegistryCatalogLike
  readonly componentDocExtensions: Map<string, ComponentDocExtension>
  readonly glossaryTerms: readonly GlossaryTermEntry[]
  readonly adrs: readonly AdrCatalogEntry[]
}

export declare function renderLlmsCatalogAppendix(
  options: LlmsCatalogAppendixOptions,
): string

export declare function renderRootLlmsTxt(options: RootLlmsTxtOptions): string

export declare function syncRootLlmsTxt(
  registry: RegistryCatalogLike,
  options?: SyncRootLlmsTxtOptions,
): SyncRootLlmsTxtResult
