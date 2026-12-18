export function findUnexpandedCustomTags(markdown: string): readonly string[]

export function assertNoUnexpandedCustomTags(
  markdown: string,
  contextLabel: string,
): void
