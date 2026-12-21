export function htmlRelPathToRoutePath(relPosix: string): string | null

export interface HtmlDocumentHeadMetadata {
  readonly title: string | null
  readonly description: string | null
  readonly robots: string | null
  readonly canonical: string | null
  readonly markdownAlternate: string | null
  readonly og: Readonly<Record<string, string>>
  readonly metaTags: readonly Readonly<Record<string, string>>[]
  readonly linkTags: readonly Readonly<Record<string, string>>[]
}

export interface HtmlAntiFoucStatus {
  readonly present: boolean
  readonly beforeStylesheets: boolean
}

export interface HtmlDocumentInspection {
  readonly htmlAttrs: Readonly<Record<string, string>>
  readonly head: HtmlDocumentHeadMetadata
  readonly jsonLdTypes: ReadonlySet<string>
  readonly linkedAssetStylesheets: ReadonlySet<string>
  readonly eagerAssetScripts: readonly string[]
  readonly antiFouc: HtmlAntiFoucStatus
  readonly internalLinks: readonly string[]
  readonly elementIds: ReadonlySet<string>
}

export function inspectHtmlDocument(html: string): HtmlDocumentInspection
