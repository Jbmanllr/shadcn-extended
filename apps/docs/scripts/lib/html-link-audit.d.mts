import type { HtmlDocumentInspection } from "../../src/build/html-document-inspector.mjs"

export interface HtmlLinkAuditSnapshot {
  hasFile(relPosix: string): boolean
}

export interface AuditBuiltHtmlLinksInput {
  readonly snapshot: HtmlLinkAuditSnapshot
  readonly inspectedPublicRoutes: ReadonlyMap<string, HtmlDocumentInspection>
  readonly inspectedPreviewRoutes: ReadonlyMap<string, HtmlDocumentInspection>
  readonly inspected404: HtmlDocumentInspection | null
  readonly errors: string[]
}

export function auditBuiltHtmlLinks(input: AuditBuiltHtmlLinksInput): void
