import type {
  CatalogComponentEntry,
  PrimaryCategory,
} from "../.generated/catalog.ts"

export const CATEGORY_ORDER: readonly PrimaryCategory[] = [
  "overlays",
  "menus",
  "navigation",
  "layout",
  "pickers",
  "controls",
] as const

export const CATEGORY_LABELS: Readonly<Record<PrimaryCategory, string>> = {
  overlays: "Overlays",
  menus: "Menus",
  navigation: "Navigation",
  layout: "Layout",
  pickers: "Pickers",
  controls: "Controls",
}

export function buildCatalogSearchText(
  component: CatalogComponentEntry,
): string {
  return [
    component.title,
    component.name,
    component.description,
    CATEGORY_LABELS[component.primaryCategory],
    component.adaptation,
    ...component.categories,
  ]
    .join(" ")
    .toLowerCase()
}

export function componentHref(component: CatalogComponentEntry): string {
  return "/docs/components/" + component.name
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
