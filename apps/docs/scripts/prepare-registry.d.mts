import type {
  BuiltRegistryItem,
  RunRegistryBuildOptions,
} from "../../../scripts/build-registry.mjs"
import type {
  CatalogComponentEntry,
  CatalogHookEntry,
  CatalogItemSummary,
  CatalogStats,
} from "../src/.generated/catalog"
import type { SiteConfig, SiteConfigEnvInput } from "../src/lib/site-config"

export const DOCS_DIR: string

export interface PreviewTierOverrides {
  readonly topAligned?: Iterable<string> | undefined
  readonly smallHeight?: Iterable<string> | undefined
  readonly largeHeight?: Iterable<string> | undefined
}

export interface PrepareRegistryOptions {
  readonly rootDir?: string | undefined
  readonly docsDir?: string | undefined
  readonly env?: SiteConfigEnvInput | undefined
  readonly componentDocsDir?: string | undefined
  readonly publicDir?: string | undefined
  readonly generatedDir?: string | undefined
  readonly previewTiers?: PreviewTierOverrides | undefined
  readonly assembleRegistry?:
    | ((options?: { readonly homepage?: string | undefined }) => {
        readonly $schema: string
        readonly name: string
        readonly homepage: string
        readonly items: readonly Record<string, unknown>[]
      })
    | undefined
  readonly serialize?: ((registryObj: unknown) => string) | undefined
  readonly runBuild?: ((options: RunRegistryBuildOptions) => number) | undefined
  readonly rewriteOutput?:
    | ((outputDir: string, prefix: string) => Map<string, BuiltRegistryItem>)
    | undefined
  readonly readFile?:
    ((filePath: string, encoding: BufferEncoding) => string) | undefined
  readonly writeFile?:
    | ((filePath: string, content: string, encoding: BufferEncoding) => void)
    | undefined
  readonly copyFile?: ((src: string, dest: string) => void) | undefined
}

export interface PrepareRegistryResult {
  readonly config: SiteConfig
  readonly stats: CatalogStats
  readonly catalogComponents: readonly CatalogComponentEntry[]
  readonly catalogHooks: readonly CatalogHookEntry[]
  readonly catalogItems: readonly CatalogItemSummary[]
}

export function assertValidPreviewTiers(
  publicComponentNames: ReadonlySet<string>,
  previewTiers?: PreviewTierOverrides,
): void

export function extractDemoExportName(source: string, fileName: string): string

export function prepareRegistry(
  options?: PrepareRegistryOptions,
): PrepareRegistryResult
