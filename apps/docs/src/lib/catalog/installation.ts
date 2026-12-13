import type { CatalogItemSummary } from "../../.generated/catalog.ts"
import type { RegistryItemSource } from "../../.generated/sources.ts"

export interface HighlightedSourceFilePayload {
  readonly path: string
  readonly target?: string | undefined
  readonly code: string
  readonly highlightedHtml: string
}

export interface ManualCssBlockPayload {
  readonly name: string
  readonly css: string
}

export function getOwnRecordValue<T>(
  record: Readonly<Record<string, T>>,
  key: string,
): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined
}

function isPlainRecord(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function formatRegistryCssTree(css: unknown, indent = ""): string {
  if (!isPlainRecord(css)) {
    return ""
  }
  const blocks: string[] = []
  for (const [key, value] of Object.entries(css)) {
    if (typeof value === "string") {
      blocks.push(`${indent}${key}: ${value};`)
    } else if (isPlainRecord(value)) {
      const inner = formatRegistryCssTree(value, `${indent}  `)
      if (inner.length > 0) {
        blocks.push(`${indent}${key} {\n${inner}\n${indent}}`)
      }
    }
  }
  return blocks.join("\n")
}

export function manualCssBlocks(
  itemName: string,
  internalDependencies: readonly string[],
  items: Readonly<Record<string, CatalogItemSummary>>,
  sources?: Readonly<Record<string, RegistryItemSource>>,
): ManualCssBlockPayload[] {
  const blocks: ManualCssBlockPayload[] = []
  for (const name of [...internalDependencies, itemName]) {
    const source = sources && getOwnRecordValue(sources, name)
    const css = formatRegistryCssTree(
      source?.css ?? getOwnRecordValue(items, name)?.css,
    )
    if (css) blocks.push({ name, css })
  }
  return blocks
}
