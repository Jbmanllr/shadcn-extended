import { cn } from "cn"
import {
  ArrowRightIcon,
  BookmarkIcon,
  LayoutGridIcon,
  RotateCcwIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"
import {
  memo,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { Link, useLocation } from "react-router"

import { Adaptive } from "@/components/ui/adaptive"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import type { Route } from "./+types/components"
import type { AdaptationKind } from "../.generated/catalog"
import { ComponentCard } from "../components/component-card"
import { ShowcaseShell } from "../components/showcase-shell"
import {
  FAMILY_META,
  FAMILY_ORDER,
  type FamilySlug,
  isFamilySlug,
} from "../families/taxonomy"
import {
  buildCatalogSearchText,
  getFamilySummary,
  matchesSearchTokens,
  tokenizeSearchQuery,
  UNIFIED_COMPONENTS,
  UNIFIED_COUNTS,
  type UnifiedCatalogItem,
} from "../families/unified-catalog"
import { useBookmarks } from "../lib/bookmarks"
import { buildPageMeta } from "../lib/seo/seo"

export type CatalogSourceFilter = "all" | "extended" | "stock"
export type CatalogFamilyFilter = "all" | FamilySlug
export type CatalogTierFilter = "all" | 1 | 2 | 3
export type CatalogAdaptationFilter = "all" | AdaptationKind

export interface CatalogFilterState {
  readonly source: CatalogSourceFilter
  readonly family: CatalogFamilyFilter
  readonly tier: CatalogTierFilter
  readonly adaptation: CatalogAdaptationFilter
  readonly bookmarkedOnly: boolean
  readonly query: string
}

export const DEFAULT_CATALOG_FILTER: CatalogFilterState = {
  source: "all",
  family: "all",
  tier: "all",
  adaptation: "all",
  bookmarkedOnly: false,
  query: "",
}

export interface SourcePillMeta {
  readonly id: CatalogSourceFilter
  readonly label: string
  readonly count: number
}

export interface FamilyPillMeta {
  readonly id: CatalogFamilyFilter
  readonly label: string
  readonly count: number
}

const SOURCE_ORDER: readonly CatalogSourceFilter[] = [
  "all",
  "extended",
  "stock",
] as const

const SOURCE_LABELS: Readonly<Record<CatalogSourceFilter, string>> = {
  all: "All",
  extended: "Extended",
  stock: "Stock",
}

function isCatalogSourceFilter(value: unknown): value is CatalogSourceFilter {
  return value === "all" || value === "extended" || value === "stock"
}

function isCatalogFamilyFilter(value: unknown): value is CatalogFamilyFilter {
  return value === "all" || (typeof value === "string" && isFamilySlug(value))
}

function getFamilyPillLabel(family: FamilySlug): string {
  return family === "ai" ? FAMILY_META.ai.label : FAMILY_META[family].shortLabel
}

export function getSourceCounts(
  components: readonly UnifiedCatalogItem[] = UNIFIED_COMPONENTS,
): {
  readonly all: number
  readonly extended: number
  readonly stock: number
} {
  let extended = 0
  let stock = 0
  for (const component of components) {
    if (component.source === "extended") {
      extended += 1
    } else {
      stock += 1
    }
  }
  return {
    all: components.length,
    extended,
    stock,
  }
}

export function buildSourcePills(
  components: readonly UnifiedCatalogItem[] = UNIFIED_COMPONENTS,
): readonly SourcePillMeta[] {
  const counts = getSourceCounts(components)
  return SOURCE_ORDER.map((id) => ({
    id,
    label: SOURCE_LABELS[id],
    count: counts[id],
  }))
}

export function getFamilyCounts(
  components: readonly UnifiedCatalogItem[] = UNIFIED_COMPONENTS,
): Readonly<Record<FamilySlug, number>> & { readonly all: number } {
  const counts: Record<FamilySlug, number> = {
    overlays: 0,
    menus: 0,
    navigation: 0,
    layout: 0,
    pickers: 0,
    forms: 0,
    "data-display": 0,
    feedback: 0,
    ai: 0,
  }
  for (const component of components) {
    counts[component.family] += 1
  }
  return {
    all: components.length,
    ...counts,
  }
}

export function buildFamilyPills(
  components: readonly UnifiedCatalogItem[] = UNIFIED_COMPONENTS,
): readonly FamilyPillMeta[] {
  const counts = getFamilyCounts(components)
  return [
    { id: "all", label: "All", count: counts.all },
    ...FAMILY_ORDER.map((family) => ({
      id: family,
      label: getFamilyPillLabel(family),
      count: counts[family],
    })),
  ]
}

export function hasActiveCatalogFilters(filter: CatalogFilterState): boolean {
  return (
    filter.source !== "all" ||
    filter.family !== "all" ||
    filter.tier !== "all" ||
    filter.adaptation !== "all" ||
    filter.bookmarkedOnly ||
    filter.query.trim().length > 0
  )
}

export function applySourceFilterChange(
  prev: CatalogFilterState,
  nextSource: CatalogSourceFilter,
): CatalogFilterState {
  if (nextSource === "stock") {
    return {
      ...prev,
      source: nextSource,
      tier: "all",
      adaptation: "all",
    }
  }
  return {
    ...prev,
    source: nextSource,
  }
}

export function filterCatalogComponents(
  components: readonly UnifiedCatalogItem[],
  filter: CatalogFilterState,
  bookmarkSet: ReadonlySet<string>,
): readonly UnifiedCatalogItem[] {
  const queryTokens = tokenizeSearchQuery(filter.query)

  return components.filter((component) => {
    if (filter.source !== "all" && component.source !== filter.source) {
      return false
    }
    if (filter.family !== "all" && component.family !== filter.family) {
      return false
    }
    if (filter.tier !== "all") {
      if (
        component.source !== "extended" ||
        component.entry.tier !== filter.tier
      ) {
        return false
      }
    }
    if (filter.adaptation !== "all") {
      if (
        component.source !== "extended" ||
        component.entry.adaptation !== filter.adaptation
      ) {
        return false
      }
    }
    if (filter.bookmarkedOnly && !bookmarkSet.has(component.name)) {
      return false
    }
    if (queryTokens.length > 0) {
      if (
        !matchesSearchTokens(buildCatalogSearchText(component), queryTokens)
      ) {
        return false
      }
    }
    return true
  })
}

export function sortCatalogComponents(
  components: readonly UnifiedCatalogItem[],
): readonly UnifiedCatalogItem[] {
  const familyRank = new Map<FamilySlug, number>(
    FAMILY_ORDER.map((slug, idx) => [slug, idx]),
  )
  return [...components].sort((a, b) => {
    const famDiff =
      (familyRank.get(a.family) ?? 99) - (familyRank.get(b.family) ?? 99)
    if (famDiff !== 0) {
      return famDiff
    }
    if (a.source !== b.source) {
      return a.source === "extended" ? -1 : 1
    }
    if (a.source === "extended" && b.source === "extended") {
      if (a.entry.tier !== b.entry.tier) {
        return a.entry.tier - b.entry.tier
      }
    }
    return a.name.localeCompare(b.name, "en")
  })
}

const ORDERED_UNIFIED_COMPONENTS = sortCatalogComponents(UNIFIED_COMPONENTS)
const SOURCE_PILLS = buildSourcePills(ORDERED_UNIFIED_COMPONENTS)

export function meta({ loaderData: _loaderData }: Route.MetaArgs) {
  return buildPageMeta({
    title: "Components — Systheme",
    description: `Visual catalog of all ${UNIFIED_COUNTS.total} Base UI components (${UNIFIED_COUNTS.extended} extended + ${UNIFIED_COUNTS.stock} stock shadcn/ui) across ${FAMILY_ORDER.length} unified families.`,
    pathname: "/components",
    pageType: "components",
    numberOfItems: UNIFIED_COUNTS.total,
    breadcrumbs: [
      { name: "Home", pathname: "/" },
      { name: "Components", pathname: "/components" },
    ],
  })
}

export default function ComponentsCatalogPage() {
  const { key } = useLocation()
  return (
    <ShowcaseShell
      activeNav="components"
      className="bg-muted/40 dark:bg-background"
      mainClassName="px-3 py-5 sm:px-6 sm:py-7"
    >
      <Catalog key={key} entryKey={key} />
    </ShowcaseShell>
  )
}

interface CatalogVisit {
  readonly filter: CatalogFilterState
  readonly focus: { readonly card: string; readonly link: number } | null
}

// Keep searches local to this document. Browser history can discard entries
// without notifying the router, so retain only recent catalog visits.
const MAX_RECENT_VISITS = 50
const recentVisits = new Map<string, CatalogVisit>()

function focusedCardLink(section: HTMLElement): CatalogVisit["focus"] {
  const active = document.activeElement
  if (
    !(active instanceof HTMLAnchorElement) ||
    !active.matches(":focus-visible") ||
    !section.contains(active)
  ) {
    return null
  }
  const card = active.closest<HTMLElement>("[data-component-card]")
  const name = card?.dataset.componentCard
  if (!card || !name) return null
  return {
    card: name,
    link: Array.from(card.querySelectorAll("a")).indexOf(active),
  }
}

const CatalogCard = memo(ComponentCard)

function Catalog({ entryKey }: { readonly entryKey: string }) {
  const section = useRef<HTMLElement>(null)
  const [visit] = useState(() => recentVisits.get(entryKey))
  const [filter, setFilter] = useState(visit?.filter ?? DEFAULT_CATALOG_FILTER)
  const rememberVisit = useEffectEvent((root: HTMLElement) => {
    const focus = focusedCardLink(root)
    recentVisits.delete(entryKey)
    if (!hasActiveCatalogFilters(filter) && !focus) return
    recentVisits.set(entryKey, { filter, focus })
    if (recentVisits.size > MAX_RECENT_VISITS) {
      const oldest = recentVisits.keys().next()
      if (!oldest.done) recentVisits.delete(oldest.value)
    }
  })
  useLayoutEffect(() => {
    const root = section.current
    if (!root) return
    const focus = visit?.focus
    if (!focus) return () => rememberVisit(root)
    // Let ScrollRestoration paint the lazy cards first. Otherwise the focused
    // link becomes a scroll anchor while the browser replaces estimated sizes.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (document.activeElement !== document.body) return
        const card = root.querySelector(
          `[data-component-card="${CSS.escape(focus.card)}"]`,
        )
        card?.querySelectorAll("a")[focus.link]?.focus({ preventScroll: true })
      })
    })
    return () => {
      cancelAnimationFrame(frame)
      rememberVisit(root)
    }
  }, [visit])

  const {
    bookmarkSet,
    count: savedCount,
    toggle: toggleBookmark,
  } = useBookmarks()

  const sourceScopedComponents = useMemo(() => {
    if (filter.source === "all") {
      return ORDERED_UNIFIED_COMPONENTS
    }
    return ORDERED_UNIFIED_COMPONENTS.filter(
      (item) => item.source === filter.source,
    )
  }, [filter.source])

  const familyPills = useMemo(
    () => buildFamilyPills(sourceScopedComponents),
    [sourceScopedComponents],
  )

  const filteredComponents = useMemo(
    () =>
      filterCatalogComponents(ORDERED_UNIFIED_COMPONENTS, filter, bookmarkSet),
    [filter, bookmarkSet],
  )

  const filtersActive = hasActiveCatalogFilters(filter)
  const showClearSearch = filter.query.length > 0
  const isStockOnly = filter.source === "stock"
  const activeFamilySummary =
    filter.family !== "all" ? getFamilySummary(filter.family) : null

  const selectFamily = (value: string = "all") => {
    if (isCatalogFamilyFilter(value)) {
      setFilter((prev) => ({ ...prev, family: value }))
    }
  }

  const handleResetFilters = () => {
    setFilter(DEFAULT_CATALOG_FILTER)
  }

  return (
    <section
      ref={section}
      aria-labelledby="catalog-heading"
      className="mx-auto max-w-[1280px] rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
            Unified Base UI Catalog
          </p>
          <h1
            id="catalog-heading"
            className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            Components
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {UNIFIED_COUNTS.total} Base UI components—
            {UNIFIED_COUNTS.extended} adaptive{" "}
            <code className="font-mono text-xs text-foreground">
              shadcn-systheme
            </code>{" "}
            components and {UNIFIED_COUNTS.stock} stock{" "}
            <code className="font-mono text-xs text-foreground">shadcn/ui</code>{" "}
            primitives—organized across {FAMILY_ORDER.length} unified families
            (with{" "}
            <Link
              to="/docs/packages/time"
              className="font-mono text-xs text-foreground underline underline-offset-4 hover:text-primary"
            >
              @systheme/time
            </Link>
            ).
          </p>
        </div>

        <Link
          to="/families"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground shadow-2xs transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <LayoutGridIcon aria-hidden="true" className="size-3.5" />
          <span>Browse all {FAMILY_ORDER.length} families</span>
          <ArrowRightIcon aria-hidden="true" className="size-3.5" />
        </Link>
      </div>

      <div
        data-docs-host-chrome="true"
        className="flex flex-col gap-3 border-b border-border py-4"
      >
        {/* Row 1: Source filter (All / Extended / Stock) + Search + Saved */}
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
          <ToggleGroup
            aria-label="Filter by source"
            variant="outline"
            size="sm"
            spacing={0}
            value={[filter.source]}
            onValueChange={(values) => {
              const next = values[0]
              if (isCatalogSourceFilter(next)) {
                setFilter((prev) => applySourceFilterChange(prev, next))
              }
            }}
          >
            {SOURCE_PILLS.map((pill) => {
              const isActive = filter.source === pill.id
              return (
                <ToggleGroupItem
                  key={pill.id}
                  value={pill.id}
                  className="data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground"
                >
                  <span>{pill.label}</span>
                  <span
                    className={cn(
                      "rounded-sm px-1 py-0.5 font-mono text-[10px] leading-none",
                      isActive
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-muted text-foreground/80",
                    )}
                  >
                    {pill.count}
                  </span>
                </ToggleGroupItem>
              )
            })}
          </ToggleGroup>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <InputGroup className="flex-1 sm:w-64 sm:flex-initial">
              <InputGroupAddon align="inline-start">
                <SearchIcon aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                className={cn(
                  showClearSearch && "[&::-webkit-search-cancel-button]:hidden",
                )}
                value={filter.query}
                onChange={(event) =>
                  setFilter((prev) => ({
                    ...prev,
                    query: event.target.value,
                  }))
                }
                placeholder={`Search ${UNIFIED_COUNTS.total} components…`}
                aria-label="Search components"
              />
              {showClearSearch && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Clear search"
                    onClick={() =>
                      setFilter((prev) => ({ ...prev, query: "" }))
                    }
                  >
                    <XIcon aria-hidden="true" />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>

            <Toggle
              variant="outline"
              size="sm"
              pressed={filter.bookmarkedOnly}
              onPressedChange={(pressed) =>
                setFilter((prev) => ({
                  ...prev,
                  bookmarkedOnly: pressed,
                }))
              }
              className="shrink-0 data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground"
            >
              <BookmarkIcon
                aria-hidden="true"
                className={cn(filter.bookmarkedOnly && "fill-current")}
              />
              <span>Saved ({savedCount})</span>
            </Toggle>
          </div>
        </div>

        <Adaptive
          base={
            <NativeSelect
              aria-label="Filter by family"
              value={filter.family}
              className="min-h-11"
              onChange={(event) => selectFamily(event.target.value)}
            >
              {familyPills.map(({ id, label, count }) => (
                <NativeSelectOption key={id} value={id}>
                  {id === "all" ? "All families" : label} ({count})
                </NativeSelectOption>
              ))}
            </NativeSelect>
          }
          md={
            <div className="flex min-h-8 flex-wrap items-center gap-1.5">
              <ToggleGroup
                aria-label="Filter by family"
                variant="outline"
                size="sm"
                spacing={1.5}
                value={[filter.family]}
                onValueChange={(values) => selectFamily(values[0])}
                className="flex-wrap"
              >
                {familyPills.map((pill) => {
                  const isActive = filter.family === pill.id
                  return (
                    <ToggleGroupItem
                      key={pill.id}
                      value={pill.id}
                      className="data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground"
                    >
                      <span>{pill.label}</span>
                      <span
                        className={cn(
                          "rounded-sm px-1 py-0.5 font-mono text-[10px] leading-none",
                          isActive
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-foreground/80",
                        )}
                      >
                        {pill.count}
                      </span>
                    </ToggleGroupItem>
                  )
                })}
              </ToggleGroup>
            </div>
          }
        />

        {/* Row 3: Extended-only Tier & Adaptation filters + Reset + live count */}
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect
              size="sm"
              className="max-md:min-h-11"
              aria-label="Filter by tier"
              disabled={isStockOnly}
              title={
                isStockOnly
                  ? "Tier filtering applies to Extended components"
                  : "Filter Extended components by tier"
              }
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
            >
              <NativeSelectOption value="all">All Tiers</NativeSelectOption>
              <NativeSelectOption value="1">Tier 1 Core</NativeSelectOption>
              <NativeSelectOption value="2">Tier 2 Pickers</NativeSelectOption>
              <NativeSelectOption value="3">Tier 3 Adaptive</NativeSelectOption>
            </NativeSelect>

            <NativeSelect
              size="sm"
              className="max-md:min-h-11"
              aria-label="Filter by adaptation"
              disabled={isStockOnly}
              title={
                isStockOnly
                  ? "Adaptation filtering applies to Extended components"
                  : "Filter Extended components by adaptation"
              }
              value={filter.adaptation}
              onChange={(event) => {
                const value = event.target.value as CatalogAdaptationFilter
                setFilter((prev) => ({
                  ...prev,
                  adaptation: value,
                }))
              }}
            >
              <NativeSelectOption value="all">
                All Adaptations
              </NativeSelectOption>
              <NativeSelectOption value="breakpoint">
                Breakpoint-Adaptive
              </NativeSelectOption>
              <NativeSelectOption value="hybrid">
                Hybrid Component
              </NativeSelectOption>
              <NativeSelectOption value="standalone">
                Standalone
              </NativeSelectOption>
            </NativeSelect>

            {isStockOnly && (
              <span className="text-[11px] text-muted-foreground">
                Extended-only filters
              </span>
            )}

            {filtersActive && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
              >
                <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
                <span>Reset filters</span>
              </Button>
            )}
          </div>

          <div
            data-slot="catalog-status-readout"
            aria-live="polite"
            className="text-right text-xs text-muted-foreground tabular-nums"
          >
            Showing{" "}
            <strong className="font-semibold text-foreground">
              {filteredComponents.length}
            </strong>{" "}
            of {ORDERED_UNIFIED_COMPONENTS.length}
          </div>
        </div>
      </div>

      {/* Active family showcase callout banner */}
      {activeFamilySummary && (
        <div
          data-slot="family-showcase-banner"
          data-family={activeFamilySummary.meta.slug}
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">
                {activeFamilySummary.meta.label}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {activeFamilySummary.extendedCount > 0
                  ? `${activeFamilySummary.extendedCount} Extended · ${activeFamilySummary.stockCount} Stock`
                  : `${activeFamilySummary.stockCount} Stock`}
              </span>
            </div>
            <span className="text-muted-foreground">
              {activeFamilySummary.meta.description}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeFamilySummary.meta.slug === "pickers" && (
              <Link
                to="/docs/packages/time"
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2.5 font-medium text-foreground shadow-2xs transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                <span>@systheme/time docs</span>
                <ArrowRightIcon aria-hidden="true" className="size-3" />
              </Link>
            )}
            <Link
              to={`/families/${activeFamilySummary.meta.slug}`}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 font-medium text-primary-foreground shadow-2xs transition-colors outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <span>
                Open {activeFamilySummary.meta.shortLabel} live showcase
              </span>
              <ArrowRightIcon aria-hidden="true" className="size-3" />
            </Link>
          </div>
        </div>
      )}

      {/* 3 / 2 / 1-column responsive grid */}
      {filteredComponents.length > 0 ? (
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredComponents.map((component, index) => (
            <CatalogCard
              key={component.name}
              component={component}
              headingLevel="h2"
              eagerVignette={index < 6}
              isBookmarked={bookmarkSet.has(component.name)}
              onToggleBookmark={toggleBookmark}
            />
          ))}
        </div>
      ) : (
        <Empty className="mt-8 border border-dashed border-border bg-muted/20">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>No components match the current filters.</EmptyTitle>
            <EmptyDescription>
              Try clearing your search query or switching source, family, tier,
              or adaptation filters.
            </EmptyDescription>
          </EmptyHeader>
          {filtersActive && (
            <EmptyContent>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {filter.source === "extended" &&
                  activeFamilySummary &&
                  activeFamilySummary.extendedCount === 0 && (
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      onClick={() =>
                        setFilter((prev) =>
                          applySourceFilterChange(prev, "stock"),
                        )
                      }
                    >
                      <span>
                        Show {activeFamilySummary.stockCount} Stock in{" "}
                        {activeFamilySummary.meta.shortLabel}
                      </span>
                    </Button>
                  )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
                  <span>Reset filters</span>
                </Button>
              </div>
            </EmptyContent>
          )}
        </Empty>
      )}
    </section>
  )
}
