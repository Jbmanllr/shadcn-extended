export declare const ALLOWLISTED_CUSTOM_TAGS: readonly [
  "ComponentPreview",
  "InstallTabs",
  "ComponentSource",
  "auto-type-table",
  "RelatedComponents",
]

export function findUnexpandedCustomTags(markdown: string): readonly string[]

export function assertNoUnexpandedCustomTags(
  markdown: string,
  contextLabel: string,
): void
