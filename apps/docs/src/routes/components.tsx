import { cn } from "cn"
import { BookmarkIcon, RotateCcwIcon, SearchIcon, XIcon } from "lucide-react"
import { useMemo, useState, useSyncExternalStore } from "react"
import { Link } from "react-router"

import {
  type AdaptationKind,
  CATALOG_COMPONENTS,
  CATALOG_STATS,
  type CatalogComponentEntry,
  type PrimaryCategory,
} from "../.generated/catalog"
import { ComponentCard } from "../components/component-card"
import { StyleSwitcher } from "../components/style-switcher"
import { ThemeToggle } from "../components/theme-toggle"
import { useBookmarks } from "../lib/bookmarks"
import {
  getActiveStyleSnapshot,
  getServerStyleSnapshot,
  STYLE_PRESETS,
  subscribeStylePreference,
} from "../lib/style-preference"

export type CatalogCategoryFilter = "all" | PrimaryCategory
export type CatalogTierFilter = "all" | 1 | 2 | 3
export type CatalogAdaptationFilter = "all" | AdaptationKind

export interface CatalogFilterState {
  readonly category: CatalogCategoryFilter
  readonly tier: CatalogTierFilter
  readonly adaptation: CatalogAdaptationFilter
  readonly bookmarkedOnly: boolean
  readonly query: string
}

export const DEFAULT_CATALOG_FILTER: CatalogFilterState = {
  category: "all",
  tier: "all",
  adaptation: "all",
  bookmarkedOnly: false,
  query: "",
}

export interface CategoryPillMeta {
  readonly id: CatalogCategoryFilter
  readonly label: string
  readonly count: number
}

const CATEGORY_ORDER: readonly PrimaryCategory[] = [
  "overlays",
  "menus",
  "navigation",
  "pickers",
]

const CATEGORY_LABELS: Readonly<Record<PrimaryCategory, string>> = {
  overlays: "Overlays",
  menus: "Menus",
  navigation: "Navigation",
  pickers: "Pickers",
}

export function getCategoryCounts(
  components: readonly CatalogComponentEntry[] = CATALOG_COMPONENTS,
): Readonly<Record<PrimaryCategory, number>> & { readonly all: number } {
  const counts: Record<PrimaryCategory, number> = {
    overlays: 0,
    menus: 0,
    navigation: 0,
    pickers: 0,
  }
  for (const component of components) {
    counts[component.primaryCategory] += 1
  }
  return {
    all: components.length,
    ...counts,
  }
}

export function buildCategoryPills(
  components: readonly CatalogComponentEntry[] = CATALOG_COMPONENTS,
): readonly CategoryPillMeta[] {
  const counts = getCategoryCounts(components)
  return [
    { id: "all", label: "All", count: counts.all },
    ...CATEGORY_ORDER.map((category) => ({
      id: category,
      label: CATEGORY_LABELS[category],
      count: counts[category],
    })),
  ]
}

export function hasActiveCatalogFilters(filter: CatalogFilterState): boolean {
  return (
    filter.category !== "all" ||
    filter.tier !== "all" ||
    filter.adaptation !== "all" ||
    filter.bookmarkedOnly ||
    filter.query.trim().length > 0
  )
}

export function filterCatalogComponents(
  components: readonly CatalogComponentEntry[],
  filter: CatalogFilterState,
  bookmarkSet: ReadonlySet<string>,
): readonly CatalogComponentEntry[] {
  const query = filter.query.trim().toLowerCase()

  return components.filter((component) => {
    if (
      filter.category !== "all" &&
      component.primaryCategory !== filter.category
    ) {
      return false
    }
    if (filter.tier !== "all" && component.tier !== filter.tier) {
      return false
    }
    if (
      filter.adaptation !== "all" &&
      component.adaptation !== filter.adaptation
    ) {
      return false
    }
    if (filter.bookmarkedOnly && !bookmarkSet.has(component.name)) {
      return false
    }
    if (query.length > 0) {
      const searchable = [
        component.title,
        component.name,
        component.description,
        component.primaryCategory,
        component.adaptation,
        ...component.categories,
      ]
        .join(" ")
        .toLowerCase()
      if (!searchable.includes(query)) {
        return false
      }
    }
    return true
  })
}

export function sortCatalogComponents(
  components: readonly CatalogComponentEntry[],
): readonly CatalogComponentEntry[] {
  const rank = new Map<PrimaryCategory, number>(
    CATEGORY_ORDER.map((cat, idx) => [cat, idx]),
  )
  return [...components].sort((a, b) => {
    const catDiff =
      (rank.get(a.primaryCategory) ?? 99) - (rank.get(b.primaryCategory) ?? 99)
    if (catDiff !== 0) {
      return catDiff
    }
    if (a.tier !== b.tier) {
      return a.tier - b.tier
    }
    return a.name.localeCompare(b.name)
  })
}

const ORDERED_CATALOG_COMPONENTS = sortCatalogComponents(CATALOG_COMPONENTS)
const CATEGORY_PILLS = buildCategoryPills(ORDERED_CATALOG_COMPONENTS)

export function meta() {
  return [
    { title: "Components — shadcn-extended" },
    {
      name: "description",
      content: `Visual catalog of all ${CATALOG_STATS.publicComponents} adaptive and standalone Base UI components across Overlays, Menus, Navigation, and Pickers.`,
    },
  ]
}

export default function ComponentsCatalogPage() {
  const [filter, setFilter] = useState<CatalogFilterState>(
    DEFAULT_CATALOG_FILTER,
  )
  const {
    bookmarkSet,
    count: savedCount,
    toggle: toggleBookmark,
  } = useBookmarks()

  const activeStyle = useSyncExternalStore(
    subscribeStylePreference,
    getActiveStyleSnapshot,
    getServerStyleSnapshot,
  )

  const filteredComponents = useMemo(
    () =>
      filterCatalogComponents(ORDERED_CATALOG_COMPONENTS, filter, bookmarkSet),
    [filter, bookmarkSet],
  )

  const filtersActive = hasActiveCatalogFilters(filter)
  const activeStyleLabel = STYLE_PRESETS[activeStyle].label

  const handleResetFilters = () => {
    setFilter(DEFAULT_CATALOG_FILTER)
  }

  return (
    <div className="min-h-screen bg-muted/40 text-foreground dark:bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-5">
            <Link
              to="/"
              className="flex shrink-0 items-center gap-2 text-sm font-semibold tracking-tight text-foreground"
            >
              <span
                aria-hidden="true"
                className="inline-flex size-5 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground"
              >
                se
              </span>
              <span>shadcn-extended</span>
            </Link>

            <nav aria-label="Primary" className="flex items-center gap-1">
              <Link
                to="/components"
                aria-current="page"
                className="rounded-md bg-accent px-2.5 py-1.5 text-xs font-medium text-accent-foreground"
              >
                Components
              </Link>
              <Link
                to="/docs"
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
              >
                Docs
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <StyleSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="px-3 py-5 sm:px-6 sm:py-7">
        <section
          aria-labelledby="catalog-heading"
          className="mx-auto max-w-[1280px] rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6"
        >
          <div className="border-b border-border pb-5">
            <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Visual Registry Catalog
            </p>
            <h1
              id="catalog-heading"
              className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Components
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              {CATALOG_STATS.publicComponents} Base UI components partitioned
              across Overlays, Menus, Navigation, and Pickers. Switch styles or
              themes above to inspect live token rendering.
            </p>
          </div>

          {/* Two-tier filter bar */}
          <div className="flex flex-col gap-3 border-b border-border py-4">
            {/* Row 1: Category pills + instant search + Saved (N) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Filter by category"
                className="flex flex-wrap items-center gap-1.5"
              >
                {CATEGORY_PILLS.map((pill) => {
                  const isActive = filter.category === pill.id
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() =>
                        setFilter((prev) => ({ ...prev, category: pill.id }))
                      }
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-[transform,background-color,color,border-color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none",
                        isActive
                          ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                          : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
                      )}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={cn(
                          "rounded-sm px-1 py-0.5 font-mono text-[10px] leading-none",
                          isActive
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {pill.count}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="flex w-full items-center gap-2 sm:w-auto">
                <div className="relative flex-1 sm:w-56 sm:flex-initial">
                  <SearchIcon
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                  />
                  <input
                    type="search"
                    value={filter.query}
                    onChange={(event) =>
                      setFilter((prev) => ({
                        ...prev,
                        query: event.target.value,
                      }))
                    }
                    placeholder="Search components…"
                    aria-label="Search components"
                    className="h-8 w-full rounded-lg border border-input bg-background pr-7 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
                  />
                  {filter.query.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setFilter((prev) => ({ ...prev, query: "" }))
                      }
                      aria-label="Clear search"
                      className="absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <XIcon aria-hidden="true" className="size-3" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  aria-pressed={filter.bookmarkedOnly}
                  onClick={() =>
                    setFilter((prev) => ({
                      ...prev,
                      bookmarkedOnly: !prev.bookmarkedOnly,
                    }))
                  }
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-[transform,background-color,color,border-color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none",
                    filter.bookmarkedOnly
                      ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                      : "border-border bg-background text-foreground hover:bg-accent",
                  )}
                >
                  <BookmarkIcon
                    aria-hidden="true"
                    className={cn(
                      "size-3.5",
                      filter.bookmarkedOnly && "fill-current",
                    )}
                  />
                  <span>Saved ({savedCount})</span>
                </button>
              </div>
            </div>

            {/* Row 2: Tier filter + Adaptation filter + Reset filters + live count & active style readout */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by tier"
                  value={String(filter.tier)}
                  onChange={(event) => {
                    const value = event.target.value
                    setFilter((prev) => ({
                      ...prev,
                      tier:
                        value === "1"
                          ? 1
                          : value === "2"
                            ? 2
                            : value === "3"
                              ? 3
                              : "all",
                    }))
                  }}
                  className="h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <option value="all">All Tiers</option>
                  <option value="1">Tier 1 Core</option>
                  <option value="2">Tier 2 Pickers</option>
                  <option value="3">Tier 3 Adaptive</option>
                </select>

                <select
                  aria-label="Filter by adaptation"
                  value={filter.adaptation}
                  onChange={(event) => {
                    const value = event.target.value as CatalogAdaptationFilter
                    setFilter((prev) => ({
                      ...prev,
                      adaptation: value,
                    }))
                  }}
                  className="h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <option value="all">All Adaptations</option>
                  <option value="breakpoint">Breakpoint-Adaptive</option>
                  <option value="hybrid">Hybrid Component</option>
                  <option value="standalone">Standalone</option>
                </select>

                {filtersActive && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                  >
                    <RotateCcwIcon aria-hidden="true" className="size-3" />
                    <span>Reset filters</span>
                  </button>
                )}
              </div>

              <div aria-live="polite" className="text-xs text-muted-foreground">
                Showing{" "}
                <strong className="font-semibold text-foreground">
                  {filteredComponents.length}
                </strong>{" "}
                of {ORDERED_CATALOG_COMPONENTS.length} · Style:{" "}
                <strong className="font-semibold text-foreground">
                  {activeStyleLabel}
                </strong>
              </div>
            </div>
          </div>

          {/* 3 / 2 / 1-column responsive grid */}
          {filteredComponents.length > 0 ? (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredComponents.map((component) => (
                <ComponentCard
                  key={component.name}
                  component={component}
                  headingLevel="h2"
                  isBookmarked={bookmarkSet.has(component.name)}
                  onToggleBookmark={toggleBookmark}
                />
              ))}
            </div>
          ) : (
            <div className="mt-8 flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-6 py-12 text-center">
              <p className="text-sm font-medium text-foreground">
                No components match the current filters.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try clearing your search query or switching category, tier, or
                adaptation filters.
              </p>
              {filtersActive && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground shadow-2xs transition-colors hover:bg-accent"
                >
                  <RotateCcwIcon aria-hidden="true" className="size-3.5" />
                  <span>Reset filters</span>
                </button>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
