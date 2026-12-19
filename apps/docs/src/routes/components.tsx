import { cn } from "cn"
import { BookmarkIcon, RotateCcwIcon, SearchIcon, XIcon } from "lucide-react"
import {
  memo,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { useLocation } from "react-router"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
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
import {
  CATALOG_COMPONENTS,
  CATALOG_STATS,
  type CatalogComponentEntry,
  type PrimaryCategory,
  type AdaptationKind,
} from "../.generated/catalog"
import { ComponentCard } from "../components/component-card"
import { ShowcaseShell } from "../components/showcase-shell"
import {
  buildCatalogSearchText,
  matchesSearchTokens,
  tokenizeSearchQuery,
} from "../shared/catalog-search"
import {
  ADAPTATION_LABELS,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
} from "../shared/catalog"
import { useBookmarks } from "../lib/preferences"
import { buildPageMeta } from "../lib/seo/seo"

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

const categoryPills = [
  { id: "all", label: "All", count: CATALOG_COMPONENTS.length },
  ...CATEGORY_ORDER.map((id) => ({
    id,
    label: CATEGORY_LABELS[id],
    count: CATALOG_STATS.categories[id],
  })),
]

function isCatalogCategoryFilter(
  value: string,
): value is CatalogCategoryFilter {
  return value === "all" || Object.hasOwn(CATEGORY_LABELS, value)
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
  const queryTokens = tokenizeSearchQuery(filter.query)

  return components.filter((component) => {
    if (
      filter.category !== "all" &&
      component.primaryCategory !== filter.category
    ) {
      return false
    }
    if (filter.tier !== "all" && component.tier !== filter.tier) return false
    if (
      filter.adaptation !== "all" &&
      component.adaptation !== filter.adaptation
    )
      return false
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
  components: readonly CatalogComponentEntry[],
): readonly CatalogComponentEntry[] {
  return [...components].sort(
    (a, b) =>
      CATEGORY_ORDER.indexOf(a.primaryCategory) -
        CATEGORY_ORDER.indexOf(b.primaryCategory) ||
      a.tier - b.tier ||
      a.name.localeCompare(b.name, "en"),
  )
}

const ORDERED_COMPONENTS = sortCatalogComponents(CATALOG_COMPONENTS)

export function meta({ loaderData: _loaderData }: Route.MetaArgs) {
  return buildPageMeta({
    title: "Components — shadcn-extended",
    description: `Explore ${CATALOG_COMPONENTS.length} shadcn-extended components for shadcn/ui and Base UI.`,
    pathname: "/components",
    pageType: "components",
    numberOfItems: CATALOG_COMPONENTS.length,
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
      mainClassName="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 sm:py-12"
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

  const { bookmarkSet, toggle: toggleBookmark } = useBookmarks()

  const savedCount = CATALOG_COMPONENTS.filter((item) =>
    bookmarkSet.has(item.name),
  ).length
  const filteredComponents = useMemo(
    () => filterCatalogComponents(ORDERED_COMPONENTS, filter, bookmarkSet),
    [filter, bookmarkSet],
  )

  const filtersActive = hasActiveCatalogFilters(filter)
  const showClearSearch = filter.query.length > 0
  const selectCategory = (value: string = "all") => {
    if (isCatalogCategoryFilter(value)) {
      setFilter((prev) => ({ ...prev, category: value }))
    }
  }

  const handleResetFilters = () => {
    setFilter(DEFAULT_CATALOG_FILTER)
  }

  return (
    <section ref={section} aria-labelledby="catalog-heading">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1
            id="catalog-heading"
            className="text-3xl font-semibold tracking-tight text-foreground"
          >
            Components
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {CATALOG_COMPONENTS.length} shadcn-extended components for shadcn/ui
            and Base UI.
          </p>
        </div>
      </div>

      <div
        data-docs-host-chrome="true"
        className="flex flex-col gap-3 border-b border-border py-4"
      >
        <div className="flex w-full items-center gap-2">
          <InputGroup className="flex-1 sm:max-w-sm">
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
              placeholder={`Search ${CATALOG_COMPONENTS.length} components…`}
              aria-label="Search components"
            />
            {showClearSearch && (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="icon-xs"
                  aria-label="Clear search"
                  onClick={() => setFilter((prev) => ({ ...prev, query: "" }))}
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

        <Adaptive
          base={
            <NativeSelect
              aria-label="Filter by category"
              value={filter.category}
              className="min-h-11"
              onChange={(event) => selectCategory(event.target.value)}
            >
              {categoryPills.map(({ id, label, count }) => (
                <NativeSelectOption key={id} value={id}>
                  {id === "all" ? "All categories" : label} ({count})
                </NativeSelectOption>
              ))}
            </NativeSelect>
          }
          md={
            <div className="flex min-h-8 flex-wrap items-center gap-1.5">
              <ToggleGroup
                aria-label="Filter by category"
                variant="outline"
                size="sm"
                spacing={1.5}
                value={[filter.category]}
                onValueChange={(values) => selectCategory(values[0])}
                className="flex-wrap"
              >
                {categoryPills.map((pill) => {
                  const isActive = filter.category === pill.id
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

        <div className="flex min-h-8 flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect
              size="sm"
              className="max-md:min-h-11"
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
              value={filter.adaptation}
              onChange={(event) => {
                const { value } = event.target
                setFilter((prev) => ({
                  ...prev,
                  adaptation:
                    value === "breakpoint" ||
                    value === "hybrid" ||
                    value === "standalone"
                      ? value
                      : "all",
                }))
              }}
            >
              <NativeSelectOption value="all">
                All Adaptations
              </NativeSelectOption>
              <NativeSelectOption value="breakpoint">
                {ADAPTATION_LABELS.breakpoint}
              </NativeSelectOption>
              <NativeSelectOption value="hybrid">
                {ADAPTATION_LABELS.hybrid}
              </NativeSelectOption>
              <NativeSelectOption value="standalone">
                {ADAPTATION_LABELS.standalone}
              </NativeSelectOption>
            </NativeSelect>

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
            of {ORDERED_COMPONENTS.length}
          </div>
        </div>
      </div>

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
              Try clearing your search or changing the category, tier or
              adaptation.
            </EmptyDescription>
          </EmptyHeader>
          {filtersActive && (
            <EmptyContent>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
              >
                <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
                <span>Reset filters</span>
              </Button>
            </EmptyContent>
          )}
        </Empty>
      )}
    </section>
  )
}
