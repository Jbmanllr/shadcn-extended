export interface AuditStaticBuildOptions {
  readonly clientDir?: string | undefined
  readonly env?: Readonly<Record<string, string | undefined>> | undefined
  readonly expectedRoutes?: readonly string[] | undefined
  readonly expectedPreviewRoutes?: readonly string[] | undefined
  readonly expectedRegistryItems?: readonly string[] | undefined
}

export interface AuditStaticBuildStats {
  readonly totalFiles: number
  readonly maxFileBytes: number
  readonly ogCount: number
  readonly totalOgBytes: number
  readonly sitemapUrls: number
  readonly publicHtmlRoutes: number
  readonly familyRoutes: number
  readonly markdownFiles: number
  readonly registryItems: number
}

export interface AuditStaticBuildResult {
  readonly ok: boolean
  readonly errors: readonly string[]
  readonly stats: AuditStaticBuildStats
}

export function auditStaticBuild(
  options?: AuditStaticBuildOptions,
): AuditStaticBuildResult
