import {
  CATALOG_ITEMS_BY_NAME,
  type CatalogItemSummary,
} from "../../.generated/catalog.ts"
import type { RegistryItemSource } from "../../.generated/sources.ts"

import {
  formatShadcnAddCommand,
  type PackageManager,
} from "../../shared/package-manager.ts"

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

// The catalog already holds the transitive closure. Only explicit roots go
// on the command line, in the order the author first requested them.
export function planInstallation(
  requested: Iterable<string>,
  formatTarget: (name: string) => string,
  pm?: PackageManager,
) {
  const names = new Set(requested)
  const included = new Set<string>()
  let requiresTimePackage = false
  for (const name of names) {
    const item = getOwnRecordValue(CATALOG_ITEMS_BY_NAME, name)
    if (!item) continue
    for (const dep of item.internalDependencies) included.add(dep)
    for (const dep of item.hostDependencies) included.add(dep)
    requiresTimePackage ||= item.npmDependencies.some(
      (dep) =>
        dep === "@shadcn-extended/time" ||
        dep.startsWith("@shadcn-extended/time@"),
    )
  }
  const targets = [...names]
    .filter((name) => !included.has(name))
    .map((name) =>
      Object.hasOwn(CATALOG_ITEMS_BY_NAME, name) ? formatTarget(name) : name,
    )
  return {
    installCommand: formatShadcnAddCommand(targets, pm),
    requiresTimePackage,
    includesOverlayCss:
      names.has("adaptive-overlay-css") || included.has("adaptive-overlay-css"),
  }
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
