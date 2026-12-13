import { cn } from "cn"
import { useStaticSearch } from "fumadocs-core/search/client"
import { useSearchContext } from "fumadocs-ui/contexts/search"
import {
  BookOpenIcon,
  ComponentIcon,
  FileTextIcon,
  HashIcon,
  LayersIcon,
  LayoutGridIcon,
  SearchIcon,
  SparklesIcon,
} from "lucide-react"
import {
  createContext,
  type ReactNode,
  type RefObject,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { useInRouterContext, useNavigate } from "react-router"

import { Adaptive } from "@/components/ui/adaptive"
import {
  CommandPanel,
  CommandPanelEmpty,
  CommandPanelFooter,
  CommandPanelGroup,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
  CommandPanelSeparator,
} from "@/components/ui/command-panel"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { DrawerKeyboardShell } from "@/components/ui/drawer-keyboard-shell"
import { Kbd } from "@/components/ui/kbd"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useCommandShortcut } from "@/lib/keyboard-shortcut-store"

import {
  CATALOG_COMPONENTS,
  type CatalogComponentEntry,
} from "../.generated/catalog"
import { FAMILY_META, FAMILY_ORDER, isFamilySlug } from "../families/taxonomy"
import {
  ALL_FAMILY_SUMMARIES,
  buildCatalogSearchText,
  matchesSearchTokens,
  tokenizeSearchQuery,
  UNIFIED_COMPONENTS,
  UNIFIED_COUNTS,
  type UnifiedCatalogItem,
} from "../families/unified-catalog"

import {
  recipeHref,
  recipes,
  recipeCount,
  recipeSearchText,
} from "../lib/catalog/recipes"

export interface SearchDestinationItem {
  readonly id: string
  readonly title: string
  readonly subtitle: string
  readonly url: string
  readonly kind:
    "home" | "components" | "recipes" | "families" | "docs" | "playgrounds"
}

export const SITE_SEARCH_DESCRIPTION = `Search docs headings, prose, props, ${recipeCount}, ${FAMILY_ORDER.length} families, and all ${UNIFIED_COUNTS.total} components (${UNIFIED_COUNTS.extended} extended + ${UNIFIED_COUNTS.stock} stock).`

export const DEFAULT_SEARCH_DESTINATIONS: readonly SearchDestinationItem[] = [
  {
    id: "dest-home",
    title: "Showcase",
    subtitle: "Landing & live Resolution Cascade simulator",
    url: "/",
    kind: "home",
  },
  {
    id: "dest-components",
    title: "Components",
    subtitle: `${UNIFIED_COUNTS.total} Base UI components (${UNIFIED_COUNTS.extended} extended + ${UNIFIED_COUNTS.stock} stock) across ${FAMILY_ORDER.length} families`,
    url: "/components",
    kind: "components",
  },
  {
    id: "dest-recipes",
    title: "Recipes",
    subtitle: recipeCount + " grouped by Native Surface",
    url: "/recipes",
    kind: "recipes",
  },
  {
    id: "dest-families",
    title: "Families",
    subtitle: `${FAMILY_ORDER.length} unified families covering all ${UNIFIED_COUNTS.total} extended & stock Base UI components`,
    url: "/families",
    kind: "families",
  },
  {
    id: "dest-docs",
    title: "Documentation",
    subtitle: "Guides, API references, and @systheme/time",
    url: "/docs",
    kind: "docs",
  },
  {
    id: "dest-playgrounds",
    title: "Playgrounds",
    subtitle: "Interactive Adaptive Studio, Navbar, Time, Facet & Cascade labs",
    url: "/playgrounds",
    kind: "playgrounds",
  },
] as const

export const FAMILY_SEARCH_DESTINATIONS: readonly SearchDestinationItem[] =
  ALL_FAMILY_SUMMARIES.map((summary) => ({
    id: `dest-family-${summary.meta.slug}`,
    title: summary.meta.label,
    subtitle:
      summary.extendedCount > 0
        ? `${summary.total} components (${summary.extendedCount} extended + ${summary.stockCount} stock)`
        : `${summary.stockCount} stock Base UI components`,
    url: `/families/${summary.meta.slug}`,
    kind: "families",
  }))

const FEATURED_COMPONENT_SLUGS: readonly string[] = [
  "adaptive",
  "navbar",
  "menu-list",
  "nav-list",
  "drilldown",
  "command-panel",
]

export interface StaticSearchRecordLike {
  readonly id: string
  readonly type: "page" | "heading" | "text"
  readonly url: string
  readonly content: string
  readonly breadcrumbs?: readonly string[] | undefined
}

export interface StaticSearchTableLike {
  readonly type: "table"
  readonly id: string
  readonly rows: readonly StaticSearchRecordLike[]
}

export type StaticSearchItemLike =
  StaticSearchRecordLike | StaticSearchTableLike

export interface FlattenedSearchHit {
  readonly id: string
  readonly kind: "page" | "heading" | "text"
  readonly url: string
  readonly title: string
  readonly breadcrumbs: readonly string[]
}

export function flattenStaticSearchResults(
  items: readonly StaticSearchItemLike[] | undefined,
  limit = 20,
): readonly FlattenedSearchHit[] {
  if (!items || items.length === 0) {
    return []
  }
  const seenUrls = new Set<string>()
  const hits: FlattenedSearchHit[] = []

  const pushRecord = (record: StaticSearchRecordLike) => {
    if (hits.length >= limit) {
      return
    }
    const url = record.url.trim()
    const title = record.content.trim()
    if (url.length === 0 || title.length === 0 || seenUrls.has(url)) {
      return
    }
    seenUrls.add(url)
    hits.push({
      id: record.id,
      kind: record.type,
      url,
      title,
      breadcrumbs: record.breadcrumbs ?? [],
    })
  }

  for (const item of items) {
    if (hits.length >= limit) {
      break
    }
    if (item.type === "table") {
      for (const row of item.rows) {
        pushRecord(row)
      }
    } else {
      pushRecord(item)
    }
  }

  return hits
}

export function selectFreshStaticSearchHits(options: {
  readonly search: string
  readonly data:
    | {
        readonly query: string
        readonly items: readonly StaticSearchItemLike[]
      }
    | undefined
  readonly error: unknown
  readonly limit?: number | undefined
}): readonly FlattenedSearchHit[] {
  if (
    options.search.trim().length === 0 ||
    Boolean(options.error) ||
    !options.data ||
    options.data.query !== options.search
  ) {
    return []
  }
  return flattenStaticSearchResults(options.data.items, options.limit ?? 16)
}

interface NavigatorPlatformLike {
  readonly platform?: string | undefined
  readonly userAgent?: string | undefined
  readonly userAgentData?:
    { readonly platform?: string | undefined } | undefined
}

const APPLE_PLATFORM_RE = /mac|iphone|ipad|ipod/i

export function isApplePlatform(
  nav: NavigatorPlatformLike | undefined = typeof navigator !== "undefined"
    ? (navigator as NavigatorPlatformLike)
    : undefined,
): boolean {
  if (!nav) {
    return true
  }
  const raw = nav.userAgentData?.platform || nav.platform || nav.userAgent || ""
  if (raw.length === 0) {
    return true
  }
  return APPLE_PLATFORM_RE.test(raw)
}

export function formatModShortcutLabel(
  key: string,
  apple: boolean | null,
): string {
  const upperKey = key.toUpperCase()
  return apple === false ? `Ctrl ${upperKey}` : `⌘${upperKey}`
}

const subscribeNoop = () => () => {}
const getServerAppleSnapshot = (): boolean | null => null
const getClientAppleSnapshot = (): boolean | null => isApplePlatform()

export function useModShortcutLabel(key = "K"): string {
  const apple = useSyncExternalStore(
    subscribeNoop,
    getClientAppleSnapshot,
    getServerAppleSnapshot,
  )
  return formatModShortcutLabel(key, apple)
}

export function getCatalogMatchHref(item: UnifiedCatalogItem): string {
  return item.source === "extended" ? item.docsHref : item.familyHref
}

function hasWordPrefixMatch(text: string, query: string): boolean {
  return text
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .some((token) => token.length > 0 && token.startsWith(query))
}

export function filterFamilyQuickMatches(
  query: string,
  families: readonly SearchDestinationItem[] = FAMILY_SEARCH_DESTINATIONS,
): readonly SearchDestinationItem[] {
  const queryTokens = tokenizeSearchQuery(query)
  if (queryTokens.length === 0) {
    return []
  }
  const normalized = queryTokens.join(" ")

  const primary: SearchDestinationItem[] = []
  const secondary: SearchDestinationItem[] = []

  for (const family of families) {
    const slug = family.url.slice("/families/".length)
    const meta = isFamilySlug(slug) ? FAMILY_META[slug] : undefined
    const labelText = [family.title, meta?.shortLabel ?? "", slug]
      .join(" ")
      .toLowerCase()

    const matchesPrimary =
      queryTokens.length === 1
        ? slug === normalized ||
          hasWordPrefixMatch(labelText, normalized) ||
          (normalized.length >= 3 && labelText.includes(normalized))
        : queryTokens.every(
            (token) =>
              hasWordPrefixMatch(labelText, token) ||
              (token.length >= 3 && labelText.includes(token)),
          )

    if (matchesPrimary) {
      primary.push(family)
      continue
    }

    if (meta) {
      const descriptionText = `${labelText} ${meta.description.toLowerCase()}`
      const matchesSecondary =
        queryTokens.length === 1
          ? hasWordPrefixMatch(meta.description, normalized)
          : queryTokens.every((token) =>
              hasWordPrefixMatch(descriptionText, token),
            )
      if (matchesSecondary) {
        secondary.push(family)
      }
    }
  }

  return [...primary, ...secondary]
}

export function filterCatalogQuickMatches(
  query: string,
  components: readonly UnifiedCatalogItem[] = UNIFIED_COMPONENTS,
  limit = 8,
): readonly UnifiedCatalogItem[] {
  const queryTokens = tokenizeSearchQuery(query)
  if (queryTokens.length === 0) {
    return []
  }
  const normalized = queryTokens.join(" ")

  const exactMatches: UnifiedCatalogItem[] = []
  const prefixMatches: UnifiedCatalogItem[] = []
  const titleOrNameSubstring: UnifiedCatalogItem[] = []
  const metadataMatches: Array<{
    readonly item: UnifiedCatalogItem
    readonly nameTokenHits: number
    readonly titleLength: number
  }> = []

  for (const component of components) {
    const lowerName = component.name.toLowerCase()
    const spacedName = lowerName.replace(/-/g, " ")
    const lowerTitle = component.title.toLowerCase()

    if (
      lowerName === normalized ||
      spacedName === normalized ||
      lowerTitle === normalized
    ) {
      exactMatches.push(component)
      continue
    }

    if (
      lowerName.startsWith(normalized) ||
      spacedName.startsWith(normalized) ||
      lowerTitle.startsWith(normalized)
    ) {
      prefixMatches.push(component)
      continue
    }

    if (
      lowerName.includes(normalized) ||
      spacedName.includes(normalized) ||
      lowerTitle.includes(normalized) ||
      (queryTokens.length > 1 &&
        matchesSearchTokens(
          `${lowerName} ${spacedName} ${lowerTitle}`,
          queryTokens,
        ))
    ) {
      titleOrNameSubstring.push(component)
      continue
    }

    if (matchesSearchTokens(buildCatalogSearchText(component), queryTokens)) {
      const nameAndTitle = `${lowerName} ${spacedName} ${lowerTitle}`
      let nameTokenHits = 0
      for (const token of queryTokens) {
        if (nameAndTitle.includes(token)) {
          nameTokenHits += 1
        }
      }
      metadataMatches.push({
        item: component,
        nameTokenHits,
        titleLength: lowerTitle.length,
      })
    }
  }

  metadataMatches.sort(
    (a, b) =>
      b.nameTokenHits - a.nameTokenHits || a.titleLength - b.titleLength,
  )

  return [
    ...exactMatches,
    ...prefixMatches,
    ...titleOrNameSubstring,
    ...metadataMatches.map((entry) => entry.item),
  ].slice(0, limit)
}

interface SiteSearchContextValue {
  readonly open: boolean
  readonly setOpen: (open: boolean) => void
}

const SiteSearchContext = createContext<SiteSearchContextValue | null>(null)

function RouterNavigationBridge({
  navigateRef,
}: {
  readonly navigateRef: RefObject<((to: string) => void) | null>
}) {
  const navigate = useNavigate()
  useEffect(() => {
    navigateRef.current = (to: string) => {
      void navigate(to)
    }
    return () => {
      navigateRef.current = null
    }
  }, [navigate, navigateRef])
  return null
}

export interface SiteSearchDialogProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly links?: readonly (readonly [string, string])[] | undefined
}

const KIND_LABELS: Readonly<Record<FlattenedSearchHit["kind"], string>> = {
  page: "Page",
  heading: "Heading",
  text: "Prose",
}

function getDestinationIcon(kind: SearchDestinationItem["kind"]) {
  switch (kind) {
    case "home":
      return SparklesIcon
    case "components":
      return LayersIcon
    case "recipes":
      return FileTextIcon
    case "families":
      return LayoutGridIcon
    case "docs":
      return BookOpenIcon
    case "playgrounds":
      return ComponentIcon
  }
}

export function SiteSearchDialog({
  open,
  onOpenChange,
  links,
}: SiteSearchDialogProps) {
  const inRouter = useInRouterContext()
  const inputRef = useRef<HTMLInputElement>(null)
  const navigateRef = useRef<((to: string) => void) | null>(null)
  const { search, onSearchChange, isLoading, data, error } = useStaticSearch({
    from: "/api/search.json",
    delayMs: 80,
  })

  const overlay = useAdaptiveOverlay({
    open,
    onOpenChange,
  })

  useCommandShortcut("mod+k", () => {
    onOpenChange(!open)
  })

  const navigateTo = useCallback(
    (url: string) => {
      onOpenChange(false)
      if (
        url.startsWith("http://") ||
        url.startsWith("https://") ||
        url.startsWith("//")
      ) {
        if (typeof window !== "undefined") {
          window.location.assign(url)
        }
        return
      }

      if (navigateRef.current) {
        navigateRef.current(url)
        return
      }

      if (typeof window !== "undefined") {
        window.location.assign(url)
      }
    },
    [onOpenChange],
  )

  const hasQuery = search.trim().length > 0
  const hasSearchIndexError = Boolean(error)

  const queryTokens = tokenizeSearchQuery(search)
  const recipeHits = hasQuery
    ? recipes.filter((recipe) =>
        matchesSearchTokens(recipeSearchText(recipe), queryTokens),
      )
    : []
  const demoHits = queryTokens.includes("demo")
    ? CATALOG_COMPONENTS.filter((item) =>
        matchesSearchTokens(item.demoName.replaceAll("-", " "), queryTokens),
      )
    : []

  const familyHits = useMemo(
    () => (hasQuery ? filterFamilyQuickMatches(search) : []),
    [hasQuery, search],
  )

  const catalogHits = useMemo(() => filterCatalogQuickMatches(search), [search])

  // Append asynchronous docs after stable local results so a highlighted
  // component keeps its position when the static index finishes loading.
  const docHits = useMemo(
    () =>
      selectFreshStaticSearchHits({
        search,
        data: data as
          | {
              readonly query: string
              readonly items: readonly StaticSearchItemLike[]
            }
          | undefined,
        error,
        limit: 16,
      }).filter(
        (hit) =>
          !hit.url.startsWith("/recipes/") &&
          !catalogHits.some((item) => getCatalogMatchHref(item) === hit.url),
      ),
    [data, error, search, catalogHits],
  )

  const featuredComponents = useMemo(
    () =>
      FEATURED_COMPONENT_SLUGS.map((slug) =>
        CATALOG_COMPONENTS.find((entry) => entry.name === slug),
      ).filter((entry): entry is CatalogComponentEntry => entry !== undefined),
    [],
  )

  const destinationItems = useMemo<readonly SearchDestinationItem[]>(() => {
    if (!links || links.length === 0) {
      return DEFAULT_SEARCH_DESTINATIONS
    }
    const existing = new Set(DEFAULT_SEARCH_DESTINATIONS.map((d) => d.url))
    const extra: SearchDestinationItem[] = links
      .filter(([, href]) => !existing.has(href))
      .map(([name, href]) => ({
        id: `link-${href}`,
        title: name,
        subtitle: href,
        url: href,
        kind: "docs",
      }))
    return [...DEFAULT_SEARCH_DESTINATIONS, ...extra]
  }, [links])

  const matchingDestinations = useMemo(() => {
    const queryTokens = tokenizeSearchQuery(search)
    if (queryTokens.length === 0) {
      return destinationItems
    }
    return destinationItems.filter((item) =>
      matchesSearchTokens(
        `${item.title} ${item.subtitle}`.toLowerCase(),
        queryTokens,
      ),
    )
  }, [destinationItems, search])

  const commandPanel = (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-1">
      <CommandPanelInput
        ref={inputRef}
        data-adaptive-focus="search"
        placeholder="Search recipes, components, docs…"
      />
      <CommandPanelList
        data-adaptive-scroll="results"
        aria-label="Site search results"
      >
        {!hasQuery ? (
          <>
            <CommandPanelGroup heading="Destinations">
              {destinationItems.map((dest) => {
                const Icon = getDestinationIcon(dest.kind)
                return (
                  <CommandPanelItem
                    key={dest.id}
                    value={dest.url}
                    onSelect={() => navigateTo(dest.url)}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{dest.title}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {dest.subtitle}
                      </span>
                    </span>
                  </CommandPanelItem>
                )
              })}
            </CommandPanelGroup>
            <CommandPanelSeparator />
            <CommandPanelGroup heading="Families">
              {FAMILY_SEARCH_DESTINATIONS.map((family) => (
                <CommandPanelItem
                  key={family.id}
                  value={family.url}
                  onSelect={() => navigateTo(family.url)}
                >
                  <LayoutGridIcon aria-hidden="true" className="size-4" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{family.title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {family.subtitle}
                    </span>
                  </span>
                </CommandPanelItem>
              ))}
            </CommandPanelGroup>
            <CommandPanelSeparator />
            <CommandPanelGroup heading="Featured Components">
              {featuredComponents.map((component) => (
                <CommandPanelItem
                  key={component.name}
                  value={`/docs/components/${component.name}`}
                  onSelect={() =>
                    navigateTo(`/docs/components/${component.name}`)
                  }
                >
                  <ComponentIcon aria-hidden="true" className="size-4" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">
                      {component.title}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {component.primaryCategory} · {component.adaptation}
                    </span>
                  </span>
                </CommandPanelItem>
              ))}
            </CommandPanelGroup>
          </>
        ) : (
          <>
            {hasSearchIndexError && (
              <div
                role="status"
                data-slot="site-search-index-error"
                className="mx-2 my-1.5 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-foreground"
              >
                Full-text docs search index failed to load. Showing local
                recipe, family, component, and page matches.
              </div>
            )}

            {recipeHits.length > 0 && (
              <CommandPanelGroup heading="Recipes">
                {recipeHits.map((recipe) => (
                  <CommandPanelItem
                    key={recipe.slug}
                    value={recipeHref(recipe)}
                    onSelect={() => navigateTo(recipeHref(recipe))}
                  >
                    <FileTextIcon aria-hidden="true" className="size-4" />
                    <span className="truncate font-medium">{recipe.title}</span>
                    <span className="ms-auto text-xs text-muted-foreground">
                      Recipe · {recipe.surface}
                    </span>
                  </CommandPanelItem>
                ))}
              </CommandPanelGroup>
            )}
            {demoHits.length > 0 && (
              <CommandPanelGroup heading="Runnable demos">
                {demoHits.map(({ name, demoName, title }) => {
                  const href = "/docs/components/" + name + "#installation"
                  return (
                    <CommandPanelItem
                      key={demoName}
                      value={href}
                      onSelect={() => navigateTo(href)}
                    >
                      <ComponentIcon aria-hidden="true" className="size-4" />
                      <span>{title}</span>
                      <span className="ms-auto text-xs text-muted-foreground">
                        Installable demo
                      </span>
                    </CommandPanelItem>
                  )
                })}
              </CommandPanelGroup>
            )}
            {familyHits.length > 0 && (
              <CommandPanelGroup heading="Families">
                {familyHits.map((family) => (
                  <CommandPanelItem
                    key={family.id}
                    value={family.url}
                    onSelect={() => navigateTo(family.url)}
                  >
                    <LayoutGridIcon aria-hidden="true" className="size-4" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">
                        {family.title}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {family.subtitle}
                      </span>
                    </span>
                  </CommandPanelItem>
                ))}
              </CommandPanelGroup>
            )}

            {catalogHits.length > 0 && (
              <CommandPanelGroup heading="Components">
                {catalogHits.map((component) => {
                  const href = getCatalogMatchHref(component)
                  const subtitle =
                    component.source === "extended"
                      ? `${FAMILY_META[component.family].shortLabel} · Systheme component`
                      : `${FAMILY_META[component.family].shortLabel} · Stock showcase`
                  return (
                    <CommandPanelItem
                      key={component.name}
                      value={href}
                      onSelect={() => navigateTo(href)}
                    >
                      <ComponentIcon aria-hidden="true" className="size-4" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">
                          {component.title}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {subtitle}
                        </span>
                      </span>
                    </CommandPanelItem>
                  )
                })}
              </CommandPanelGroup>
            )}

            {matchingDestinations.length > 0 && (
              <CommandPanelGroup heading="Pages">
                {matchingDestinations.map((dest) => {
                  const Icon = getDestinationIcon(dest.kind)
                  return (
                    <CommandPanelItem
                      key={dest.id}
                      value={dest.url}
                      onSelect={() => navigateTo(dest.url)}
                    >
                      <Icon aria-hidden="true" className="size-4" />
                      <span className="truncate font-medium">{dest.title}</span>
                    </CommandPanelItem>
                  )
                })}
              </CommandPanelGroup>
            )}
            {docHits.length > 0 && (
              <CommandPanelGroup heading="Documentation">
                {docHits.map((hit) => (
                  <CommandPanelItem
                    key={`${hit.id}:${hit.url}`}
                    value={hit.url}
                    onSelect={() => navigateTo(hit.url)}
                  >
                    {hit.kind === "heading" ? (
                      <HashIcon aria-hidden="true" className="size-4" />
                    ) : (
                      <FileTextIcon aria-hidden="true" className="size-4" />
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{hit.title}</span>
                      {hit.breadcrumbs.length > 0 && (
                        <span className="truncate text-xs text-muted-foreground">
                          {hit.breadcrumbs.join(" › ")}
                        </span>
                      )}
                    </span>
                    <span className="ms-auto shrink-0 rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground/80">
                      {hit.kind === "page" &&
                      hit.url.startsWith("/docs/components/")
                        ? "Systheme component"
                        : KIND_LABELS[hit.kind]}
                    </span>
                  </CommandPanelItem>
                ))}
              </CommandPanelGroup>
            )}
          </>
        )}
      </CommandPanelList>
      <CommandPanelEmpty>
        {hasSearchIndexError
          ? "Full-text documentation search index failed to load."
          : isLoading
            ? "Searching static index…"
            : "No recipes, documentation or components matched."}
      </CommandPanelEmpty>
      <CommandPanelFooter>
        <span>↑↓ Navigate</span>
        <span>↵ Open · Esc Close</span>
      </CommandPanelFooter>
    </div>
  )

  return (
    <>
      {inRouter ? <RouterNavigationBridge navigateRef={navigateRef} /> : null}
      <CommandPanel
        className="contents"
        shouldFilter={false}
        value={search}
        onValueChange={onSearchChange}
      >
        <Adaptive
          overlay={overlay}
          base={
            <Drawer {...overlay.root} swipeDirection="down" showSwipeHandle>
              {/* Results scroll within a stable content box. Keyboard padding stays outside it. */}
              <DrawerKeyboardShell
                {...overlay.content}
                initialFocus={inputRef}
                edge="bottom"
                innerClassName="box-content h-84 flex-auto"
                data-site-search-dialog=""
                className="max-h-[calc(100dvh-env(safe-area-inset-top,0px))] overflow-hidden p-0 animate-none transition-none duration-0 data-open:animate-none data-closed:animate-none"
              >
                <DrawerHeader className="sr-only">
                  <DrawerTitle>Search documentation and components</DrawerTitle>
                  <DrawerDescription>
                    {SITE_SEARCH_DESCRIPTION}
                  </DrawerDescription>
                </DrawerHeader>
                {commandPanel}
              </DrawerKeyboardShell>
            </Drawer>
          }
          sm={
            <Sheet {...overlay.root}>
              <SheetContent
                {...overlay.content}
                initialFocus={inputRef}
                side="right"
                showCloseButton={false}
                data-site-search-dialog=""
                className="overflow-hidden p-0 animate-none transition-none duration-0 data-open:animate-none data-closed:animate-none"
              >
                <SheetHeader className="sr-only">
                  <SheetTitle>Search documentation and components</SheetTitle>
                  <SheetDescription>{SITE_SEARCH_DESCRIPTION}</SheetDescription>
                </SheetHeader>
                {commandPanel}
              </SheetContent>
            </Sheet>
          }
          md={
            <Dialog {...overlay.root}>
              <DialogContent
                {...overlay.content}
                initialFocus={inputRef}
                showCloseButton={false}
                data-site-search-dialog=""
                className="overflow-hidden p-0 sm:max-w-xl animate-none transition-none duration-0 data-open:animate-none data-closed:animate-none"
              >
                <DialogHeader className="sr-only">
                  <DialogTitle>Search documentation and components</DialogTitle>
                  <DialogDescription>
                    {SITE_SEARCH_DESCRIPTION}
                  </DialogDescription>
                </DialogHeader>
                {commandPanel}
              </DialogContent>
            </Dialog>
          }
        />
      </CommandPanel>
    </>
  )
}

export function SiteSearchProvider({
  children,
}: {
  readonly children: ReactNode
}) {
  const fumadocsCtx = useSearchContext()
  // The static 404 hydrates a subtree, so mount the panel with its client IDs.
  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  )
  const [open, setOpen] = useState(false)
  const value = useMemo<SiteSearchContextValue>(
    () => ({ open, setOpen }),
    [open],
  )

  if (fumadocsCtx.enabled) {
    return <>{children}</>
  }

  return (
    <SiteSearchContext value={value}>
      {hydrated && <SiteSearchDialog open={open} onOpenChange={setOpen} />}
      {children}
    </SiteSearchContext>
  )
}

function useSiteSearch(): {
  readonly enabled: boolean
  readonly open: boolean
  readonly setOpen: (open: boolean) => void
} {
  const localCtx = use(SiteSearchContext)
  const fumadocsCtx = useSearchContext()

  if (localCtx !== null) {
    return {
      enabled: true,
      open: localCtx.open,
      setOpen: localCtx.setOpen,
    }
  }

  return {
    enabled: fumadocsCtx.enabled,
    open: fumadocsCtx.open,
    setOpen: fumadocsCtx.setOpenSearch,
  }
}

export interface SiteSearchTriggerProps {
  readonly compact?: boolean | undefined
  readonly label?: string | undefined
  readonly className?: string | undefined
}

export function SiteSearchTrigger({
  compact = false,
  label = "Search…",
  className,
}: SiteSearchTriggerProps) {
  const { setOpen } = useSiteSearch()
  const shortcutLabel = useModShortcutLabel("K")

  return (
    <button
      type="button"
      data-slot="site-search-trigger"
      onClick={() => setOpen(true)}
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-background/80 text-xs font-medium text-muted-foreground shadow-2xs transition-[transform,background-color,color,border-color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-accent [@media(hover:hover)_and_(pointer:fine)]:hover:text-foreground",
        compact ? "px-2 sm:px-2.5" : "min-w-44 justify-between px-2.5",
        className,
      )}
    >
      <span className="inline-flex items-center gap-1.5">
        <SearchIcon aria-hidden="true" className="size-3.5 shrink-0" />
        {compact ? (
          <span className="sr-only">Search documentation </span>
        ) : (
          <span>{label}</span>
        )}
      </span>
      <Kbd
        dir="ltr"
        className={cn(
          "border border-border/80 bg-muted/80 px-1.5 py-0 font-mono text-[10px] text-foreground/80 [unicode-bidi:isolate]",
          compact && "hidden sm:inline-flex",
        )}
      >
        {shortcutLabel}
      </Kbd>
    </button>
  )
}
