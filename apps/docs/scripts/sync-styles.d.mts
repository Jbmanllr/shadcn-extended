export const DOCS_DIR: string
export const ROOT_DIR: string
export const SUPPORTED_STYLES: readonly ["nova", "vega", "maia", "lyra", "mira"]

export interface SyncStylesOptions {
  readonly rootDir?: string | undefined
  readonly docsDir?: string | undefined
  readonly fetchText?: ((url: string) => Promise<string>) | undefined
}

export interface SyncManifest {
  readonly shadcnVersion: string
  readonly upstreamTag: string
  readonly styles: readonly string[]
  readonly primitives: readonly string[]
  readonly checksums: Readonly<Record<string, string>>
}

export interface VerifySyncedStylesResult {
  readonly ok: boolean
  readonly errors: readonly string[]
  readonly checkedFiles?: number | undefined
  readonly primitivesCount?: number | undefined
  readonly stylesCount?: number | undefined
  readonly shadcnVersion?: string | undefined
}

export function sha256(content: string): string
export function getPinnedShadcnVersion(rootDir?: string): string
export function getStockUiFilenames(rootDir?: string): string[]
export function collectUsedCnClasses(sources: Iterable<string>): Set<string>
export function transformUpstreamTsx(
  rawSource: string,
  options?: {
    readonly filename?: string | undefined
    readonly iconLibrary?: string | undefined
  },
): Promise<string>
export function transformUpstreamStyleCss(
  rawCss: string,
  options: {
    readonly styleName: string
    readonly usedCnClasses: ReadonlySet<string>
  },
): string
export function syncStyles(options?: SyncStylesOptions): Promise<SyncManifest>
export function verifySyncedStyles(options?: {
  readonly rootDir?: string | undefined
  readonly docsDir?: string | undefined
}): VerifySyncedStylesResult
