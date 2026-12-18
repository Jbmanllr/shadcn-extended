export interface CssTokenAuditSnapshot {
  readonly files: readonly { readonly relPosix: string }[]
  readUtf8(relPosix: string): string | null
}

export function auditBuiltCssThemeTokens(
  snapshot: CssTokenAuditSnapshot,
  linkedCssRelPaths: Iterable<string>,
  errors: string[],
): void
