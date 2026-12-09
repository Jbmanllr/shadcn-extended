import {
  CATALOG_COMPONENTS,
  type CatalogComponentEntry,
} from "../.generated/catalog.ts"
import { STOCK_COMPONENTS, type StockComponentEntry } from "./stock-catalog.ts"
import {
  FAMILY_META,
  FAMILY_ORDER,
  type FamilyMeta,
  type FamilySlug,
} from "./taxonomy.ts"

export interface ExtendedUnifiedItem {
  readonly source: "extended"
  readonly name: string
  readonly title: string
  readonly description: string
  readonly family: FamilySlug
  readonly familyHref: string
  readonly docsHref: string
  readonly entry: CatalogComponentEntry
}

export interface StockUnifiedItem {
  readonly source: "stock"
  readonly name: string
  readonly title: string
  readonly description: string
  readonly family: FamilySlug
  readonly familyHref: string
  readonly docsUrl: string
  readonly entry: StockComponentEntry
}

export type UnifiedCatalogItem = ExtendedUnifiedItem | StockUnifiedItem

export interface FamilySummary {
  readonly meta: FamilyMeta
  readonly total: number
  readonly extendedCount: number
  readonly stockCount: number
  readonly extended: readonly ExtendedUnifiedItem[]
  readonly stock: readonly StockUnifiedItem[]
  readonly items: readonly UnifiedCatalogItem[]
}

export interface UnifiedCatalogCounts {
  readonly total: number
  readonly extended: number
  readonly stock: number
}

const EXTENDED_UNIFIED_ITEMS: readonly ExtendedUnifiedItem[] = Object.freeze(
  CATALOG_COMPONENTS.map((entry) => {
    const family: FamilySlug = entry.primaryCategory
    return Object.freeze({
      source: "extended" as const,
      name: entry.name,
      title: entry.title,
      description: entry.description,
      family,
      familyHref: `/families/${family}#${entry.name}`,
      docsHref: `/docs/components/${entry.name}`,
      entry,
    })
  }),
)

const STOCK_UNIFIED_ITEMS: readonly StockUnifiedItem[] = Object.freeze(
  STOCK_COMPONENTS.map((entry) =>
    Object.freeze({
      source: "stock" as const,
      name: entry.name,
      title: entry.title,
      description: entry.description,
      family: entry.family,
      familyHref: entry.familyHref,
      docsUrl: entry.docsUrl,
      entry,
    }),
  ),
)

function buildFamilySummary(slug: FamilySlug): FamilySummary {
  const extended = EXTENDED_UNIFIED_ITEMS.filter(
    (item) => item.family === slug,
  ).sort((a, b) => a.title.localeCompare(b.title, "en"))
  const stock = STOCK_UNIFIED_ITEMS.filter((item) => item.family === slug).sort(
    (a, b) => a.title.localeCompare(b.title, "en"),
  )
  const items: readonly UnifiedCatalogItem[] = Object.freeze([
    ...extended,
    ...stock,
  ])

  return Object.freeze({
    meta: FAMILY_META[slug],
    total: items.length,
    extendedCount: extended.length,
    stockCount: stock.length,
    extended: Object.freeze(extended),
    stock: Object.freeze(stock),
    items,
  })
}

const FAMILY_SUMMARY_BY_SLUG: Readonly<Record<FamilySlug, FamilySummary>> =
  Object.freeze({
    overlays: buildFamilySummary("overlays"),
    menus: buildFamilySummary("menus"),
    navigation: buildFamilySummary("navigation"),
    layout: buildFamilySummary("layout"),
    pickers: buildFamilySummary("pickers"),
    forms: buildFamilySummary("forms"),
    "data-display": buildFamilySummary("data-display"),
    feedback: buildFamilySummary("feedback"),
    ai: buildFamilySummary("ai"),
  })

export const ALL_FAMILY_SUMMARIES: readonly FamilySummary[] = Object.freeze(
  FAMILY_ORDER.map((slug) => FAMILY_SUMMARY_BY_SLUG[slug]),
)

export const UNIFIED_COMPONENTS: readonly UnifiedCatalogItem[] = Object.freeze(
  ALL_FAMILY_SUMMARIES.flatMap((summary) => summary.items),
)

export const UNIFIED_COMPONENT_MAP: ReadonlyMap<string, UnifiedCatalogItem> =
  new Map(UNIFIED_COMPONENTS.map((item) => [item.name, item] as const))

export const UNIFIED_COUNTS: UnifiedCatalogCounts = Object.freeze({
  total: UNIFIED_COMPONENTS.length,
  extended: EXTENDED_UNIFIED_ITEMS.length,
  stock: STOCK_UNIFIED_ITEMS.length,
})

export function getFamilySummary(slug: FamilySlug): FamilySummary {
  return FAMILY_SUMMARY_BY_SLUG[slug]
}

export function getFamilyItems(
  slug: FamilySlug,
): readonly UnifiedCatalogItem[] {
  return getFamilySummary(slug).items
}

export function tokenizeSearchQuery(query: string): readonly string[] {
  const normalized = query.trim().toLowerCase()
  return normalized.length === 0 ? [] : normalized.split(/\s+/)
}

export function matchesSearchTokens(
  haystack: string,
  tokens: readonly string[],
): boolean {
  for (const token of tokens) {
    if (!haystack.includes(token)) {
      return false
    }
  }
  return true
}

export function buildCatalogSearchText(component: UnifiedCatalogItem): string {
  const familyMeta = FAMILY_META[component.family]
  const extraTokens =
    component.source === "extended"
      ? [
          component.entry.primaryCategory,
          component.entry.adaptation,
          ...component.entry.categories,
        ]
      : ["shadcn"]
  return [
    component.title,
    component.name,
    component.description,
    component.family,
    familyMeta.label,
    familyMeta.shortLabel,
    component.source,
    ...extraTokens,
  ]
    .join(" ")
    .toLowerCase()
}
