"use client"

import { useCallback, useState, type CSSProperties } from "react"
import { RefreshCwIcon, SparklesIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  FacetedFilter,
  FacetedFilterClear,
  FacetedFilterContent,
  FacetedFilterDescription,
  FacetedFilterEmpty,
  FacetedFilterError,
  FacetedFilterFooter,
  FacetedFilterGroupLabel,
  FacetedFilterHeader,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterLoading,
  FacetedFilterReset,
  FacetedFilterRetry,
  FacetedFilterStatus,
  FacetedFilterTitle,
  FacetedFilterTrigger,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  FacetedFilterViewport,
  createFacetItems,
  useFacetedFilter,
  useFacetedFilterFilteredItems,
  useFacetedFilterVirtualSync,
  type FacetGroup,
  type FacetOption,
  type FacetedFilterLoadMoreMode,
  type FacetedFilterSelectionLimitEvent,
} from "@/components/ui/faceted-filter"
import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterApply,
  ResponsiveFacetedFilterCancel,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterDescription,
  ResponsiveFacetedFilterEmpty,
  ResponsiveFacetedFilterFooter,
  ResponsiveFacetedFilterHeader,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterTitle,
  ResponsiveFacetedFilterTrigger,
} from "@/components/ui/responsive-faceted-filter"
import { Separator } from "@/components/ui/separator"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  useAsyncFacetItems,
  type AsyncFacetFetchParams,
  type AsyncFacetPage,
} from "@/hooks/use-async-facet-items"
import { useVirtualFacetList } from "@/hooks/use-virtual-facet-list"

import { FacetedFilterDemo } from "../registry/base/examples/pickers/faceted-filter-demo"

type AsyncSourceMode = "live" | "local"
type VirtualDatasetMode = "flat" | "grouped"
type BoundsSurfaceMode = "immediate" | "staged"
type BoundsPreset = "exact-2" | "range-1-3" | "unbounded"

const ASYNC_PAGE_SIZE = 10

const PRESEED_ASYNC_SELECTED_OPTIONS: readonly FacetOption<string>[] = [
  {
    value: "pinned-999",
    label: "Out-of-Window Saved Product (#999)",
    count: 1,
  },
]

const LOCAL_SIMULATED_PRODUCTS: readonly FacetOption<string>[] = Array.from(
  { length: 45 },
  (_, index) => {
    const id = index + 1
    const categories = [
      "Audio",
      "Wearables",
      "Laptops",
      "Accessories",
      "Displays",
    ] as const
    const category = categories[index % categories.length] ?? "Audio"
    return {
      value: `local-${id}`,
      label: `${category} Item ${String(id).padStart(2, "0")}`,
      count: (id * 7) % 35,
      keywords: [category.toLowerCase(), `sku-${id}`],
    }
  },
)

const VIRTUAL_FLAT_ITEMS = createFacetItems(
  Array.from({ length: 1200 }, (_, index) => ({
    value: `v-opt-${index}`,
    label: `Catalog Entry ${String(index + 1).padStart(4, "0")}`,
    count: index % 25,
  })),
)

const VIRTUAL_GROUPED_ITEMS = createFacetItems(
  Array.from(
    { length: 20 },
    (_, groupIndex): FacetGroup<FacetOption<string>> => ({
      value: `v-group-${groupIndex}`,
      label: `Region ${String(groupIndex + 1).padStart(2, "0")}`,
      items: Array.from({ length: 50 }, (_, itemIndex) => {
        const globalIndex = groupIndex * 50 + itemIndex
        return {
          value: `vg-${groupIndex}-opt-${globalIndex}`,
          label: `Node ${String(globalIndex + 1).padStart(4, "0")}`,
          count: globalIndex % 15,
        }
      }),
    }),
  ),
)

const BOUNDS_ITEMS = createFacetItems([
  { value: "us-east", label: "US East", count: 14 },
  { value: "us-west", label: "US West", count: 9 },
  { value: "eu-west", label: "EU West", count: 12 },
  { value: "eu-central", label: "EU Central", count: 7 },
  { value: "ap-south", label: "AP South", count: 4 },
  { value: "ap-northeast", label: "AP Northeast", count: 6 },
])

const BOUNDS_DEFAULT_VALUES: readonly string[] = ["us-east", "eu-west"]

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

interface DummyJsonProduct {
  readonly id: number
  readonly title: string
  readonly stock?: number
}

interface DummyJsonSearchPayload {
  readonly products: readonly DummyJsonProduct[]
  readonly total: number
  readonly skip: number
  readonly limit: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function parseDummyJsonProducts(raw: unknown): DummyJsonSearchPayload {
  if (!isRecord(raw) || !Array.isArray(raw.products)) {
    throw new Error("Unexpected response payload from dummyjson.com")
  }
  const products: DummyJsonProduct[] = []
  for (const entry of raw.products) {
    if (
      isRecord(entry) &&
      typeof entry.id === "number" &&
      typeof entry.title === "string"
    ) {
      products.push({
        id: entry.id,
        title: entry.title,
        stock: typeof entry.stock === "number" ? entry.stock : undefined,
      })
    }
  }
  const total =
    typeof raw.total === "number" && Number.isFinite(raw.total)
      ? raw.total
      : products.length
  const skip =
    typeof raw.skip === "number" && Number.isFinite(raw.skip) ? raw.skip : 0
  const limit =
    typeof raw.limit === "number" && Number.isFinite(raw.limit)
      ? raw.limit
      : ASYNC_PAGE_SIZE

  return { products, total, skip, limit }
}

function waitAbortable(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"))
      return
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException("Aborted", "AbortError"))
    }
    signal.addEventListener("abort", onAbort, { once: true })
  })
}

async function fetchLocalSimulatedProducts(
  params: AsyncFacetFetchParams<number>,
): Promise<AsyncFacetPage<FacetOption<string>, number>> {
  await waitAbortable(160, params.signal)
  const q = params.query.toLowerCase()
  const matched =
    q.length === 0
      ? LOCAL_SIMULATED_PRODUCTS
      : LOCAL_SIMULATED_PRODUCTS.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            (item.keywords?.some((kw) => kw.includes(q)) ?? false),
        )
  const skip = params.cursor ?? 0
  const slice = matched.slice(skip, skip + ASYNC_PAGE_SIZE)
  const nextSkip = skip + slice.length
  return {
    items: slice,
    nextCursor: nextSkip < matched.length ? nextSkip : null,
    hasMore: nextSkip < matched.length,
    totalCount: matched.length,
  }
}

async function fetchLiveDummyJsonProducts(
  params: AsyncFacetFetchParams<number>,
): Promise<AsyncFacetPage<FacetOption<string>, number>> {
  const skip = params.cursor ?? 0
  const endpoint = `https://dummyjson.com/products/search?q=${encodeURIComponent(params.query)}&limit=${ASYNC_PAGE_SIZE}&skip=${skip}`
  const response = await fetch(endpoint, { signal: params.signal })
  if (!response.ok) {
    throw new Error(`dummyjson.com responded with HTTP ${response.status}`)
  }
  const payload = parseDummyJsonProducts(await response.json())
  const items: FacetOption<string>[] = payload.products.map((product) => ({
    value: `dummy-${product.id}`,
    label: product.title,
    count: product.stock,
  }))
  const nextSkip = payload.skip + items.length
  const hasMore = nextSkip < payload.total && items.length > 0
  return {
    items,
    nextCursor: hasMore ? nextSkip : null,
    hasMore,
    totalCount: payload.total,
  }
}

function VirtualFacetBody({
  inResponsive = false,
}: {
  readonly inResponsive?: boolean
}) {
  const { meta } = useFacetedFilter()
  const filteredItems = useFacetedFilterFilteredItems()
  const virtual = useVirtualFacetList({
    items: filteredItems,
    getScrollElement: meta.getScrollElement,
    estimateItemHeight: 32,
    estimateGroupHeight: 28,
    overscan: 6,
  })

  useFacetedFilterVirtualSync({
    ...virtual,
    estimateItemHeight: 32,
  })

  return (
    <FacetedFilterViewport className={inResponsive ? undefined : "h-64"}>
      <FacetedFilterList className="block">
        <div
          role="presentation"
          className="relative w-full h-(--virtual-total-size)"
          style={
            {
              "--virtual-total-size": `${virtual.totalSize}px`,
            } as CSSProperties
          }
        >
          {virtual.virtualRows.map((entry) =>
            entry.row.kind === "group" ? (
              <div
                key={entry.key}
                role="presentation"
                className="absolute inset-x-0 top-0 h-(--virtual-row-size) translate-y-(--virtual-row-start)"
                style={
                  {
                    "--virtual-row-size": `${entry.size}px`,
                    "--virtual-row-start": `${entry.start}px`,
                  } as CSSProperties
                }
              >
                <FacetedFilterGroupLabel>
                  {entry.row.label}
                </FacetedFilterGroupLabel>
              </div>
            ) : (
              <div
                key={entry.key}
                role="presentation"
                className="absolute inset-x-0 top-0 h-(--virtual-row-size) translate-y-(--virtual-row-start) px-1"
                style={
                  {
                    "--virtual-row-size": `${entry.size}px`,
                    "--virtual-row-start": `${entry.start}px`,
                  } as CSSProperties
                }
              >
                <FacetedFilterItem
                  value={entry.row.item.value}
                  index={entry.row.leafIndex}
                  count={entry.row.item.count}
                >
                  {entry.row.item.label}
                </FacetedFilterItem>
              </div>
            ),
          )}
        </div>
      </FacetedFilterList>
    </FacetedFilterViewport>
  )
}

function AsyncRemoteSearchShowcase() {
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState<AsyncSourceMode>("live")
  const [paginationMode, setPaginationMode] =
    useState<FacetedFilterLoadMoreMode>("load-more")
  const [injectSearchError, setInjectSearchError] = useState(false)
  const [injectPageError, setInjectPageError] = useState(false)
  const [selected, setSelected] = useState<string[]>(["pinned-999"])

  const fetcher = useCallback(
    async (params: AsyncFacetFetchParams<number>) => {
      if (params.page === 0 && injectSearchError) {
        await waitAbortable(120, params.signal)
        throw new Error("Simulated primary search error (click Retry).")
      }
      if (params.page > 0 && injectPageError) {
        await waitAbortable(120, params.signal)
        throw new Error("Simulated page-2 load error (loaded items preserved).")
      }
      if (source === "live") {
        return fetchLiveDummyJsonProducts(params)
      }
      return fetchLocalSimulatedProducts(params)
    },
    [injectPageError, injectSearchError, source],
  )

  const asyncFacet = useAsyncFacetItems<FacetOption<string>, number>({
    fetcher,
    enabled: open,
    cacheKey: `${source}:${injectSearchError ? "err0" : "ok0"}:${injectPageError ? "err1" : "ok1"}`,
    debounceMs: 250,
    keepPreviousData: true,
    maxCacheEntries: 30,
    cacheTtlMs: 30_000,
  })

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-medium text-foreground">
            Live Async Remote Search &amp; Pagination
          </h3>
          <Badge variant="secondary">useAsyncFacetItems</Badge>
          <Badge variant="outline">Status: {asyncFacet.status}</Badge>
          {asyncFacet.totalCount !== undefined ? (
            <Badge variant="outline">
              Loaded {asyncFacet.items.size} / {asyncFacet.totalCount}
            </Badge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          Lazy-loaded on open via real HTTP fetch to{" "}
          <code>dummyjson.com/products/search</code> with{" "}
          <code>AbortController</code>, debounce, SWR, per-instance LRU cache,
          out-of-window label persistence, and{" "}
          <code>selectedOrder=&quot;pinned-unmatched&quot;</code>.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Async data source"
          value={[source]}
          onValueChange={(next) => {
            const picked = next[0]
            if (picked === "live" || picked === "local") {
              setSource(picked)
            }
          }}
        >
          <ToggleGroupItem value="live">
            Live API (dummyjson.com)
          </ToggleGroupItem>
          <ToggleGroupItem value="local">Local Simulated API</ToggleGroupItem>
        </ToggleGroup>

        <ToggleGroup
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Pagination mode"
          value={[paginationMode]}
          onValueChange={(next) => {
            const picked = next[0]
            if (picked === "load-more" || picked === "infinite") {
              setPaginationMode(picked)
            }
          }}
        >
          <ToggleGroupItem value="load-more">Load More</ToggleGroupItem>
          <ToggleGroupItem value="infinite">Infinite Scroll</ToggleGroupItem>
        </ToggleGroup>

        <Toggle
          variant="outline"
          size="sm"
          pressed={injectSearchError}
          onPressedChange={setInjectSearchError}
        >
          Simulate search error
        </Toggle>

        <Toggle
          variant="outline"
          size="sm"
          pressed={injectPageError}
          onPressedChange={setInjectPageError}
        >
          Simulate page-2 error
        </Toggle>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={asyncFacet.clearCache}
        >
          <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
          Clear Cache
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FacetedFilter
          title="Products"
          open={open}
          onOpenChange={setOpen}
          value={selected}
          onValueChange={setSelected}
          selectedOptions={PRESEED_ASYNC_SELECTED_OPTIONS}
          selectedOrder="pinned-unmatched"
          {...asyncFacet.filterProps}
        >
          <FacetedFilterTriggerGroup>
            <FacetedFilterTrigger maxBadges={2} />
            <FacetedFilterTriggerClear aria-label="Clear Products" />
          </FacetedFilterTriggerGroup>
          <FacetedFilterContent className="w-80">
            <FacetedFilterHeader>
              <FacetedFilterTitle>Remote Product Search</FacetedFilterTitle>
              <FacetedFilterDescription>
                {source === "live"
                  ? "Live HTTP requests to dummyjson.com (check DevTools Network tab)."
                  : "Deterministic local simulated catalog (45 items)."}
              </FacetedFilterDescription>
            </FacetedFilterHeader>
            <FacetedFilterInput placeholder="Search products (e.g. phone, watch)..." />
            <FacetedFilterStatus>
              {asyncFacet.isRefetching
                ? "Refreshing results..."
                : asyncFacet.totalCount !== undefined
                  ? `Showing ${asyncFacet.items.size} of ${asyncFacet.totalCount} results`
                  : null}
            </FacetedFilterStatus>
            <FacetedFilterError>
              {(err) => (
                <div className="flex items-center justify-between gap-2">
                  <span>
                    {err instanceof Error
                      ? err.message
                      : "Failed to load products."}
                  </span>
                  <FacetedFilterRetry />
                </div>
              )}
            </FacetedFilterError>
            <FacetedFilterLoading>Loading products...</FacetedFilterLoading>
            <FacetedFilterViewport className="max-h-64">
              <FacetedFilterList>
                {(item, index) => (
                  <FacetedFilterItem
                    key={item.value}
                    value={item.value}
                    index={index}
                    count={item.count}
                  >
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
              <FacetedFilterLoadMore mode={paginationMode} />
            </FacetedFilterViewport>
            <FacetedFilterEmpty>
              {({ inputValue, isEmptyQuery }) =>
                isEmptyQuery
                  ? "Open or type to load products."
                  : `No products matching "${inputValue}".`
              }
            </FacetedFilterEmpty>
            <FacetedFilterFooter />
          </FacetedFilterContent>
        </FacetedFilter>
      </div>
    </div>
  )
}

function VirtualizationShowcase() {
  const [dataset, setDataset] = useState<VirtualDatasetMode>("flat")
  const [standaloneSelected, setStandaloneSelected] = useState<string[]>([
    "v-opt-0",
  ])
  const [responsiveSelected, setResponsiveSelected] = useState<string[]>([
    "v-opt-10",
  ])

  const activeItems =
    dataset === "flat" ? VIRTUAL_FLAT_ITEMS : VIRTUAL_GROUPED_ITEMS

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-medium text-foreground">
            Large-List Virtualization (1,000+ Items)
          </h3>
          <Badge variant="secondary">useVirtualFacetList</Badge>
          <Badge variant="outline">
            {dataset === "flat"
              ? "1,200 flat items"
              : "20 groups × 50 items (1,000)"}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          Zero-dependency prefix-sum virtualization with{" "}
          <code>useFacetedFilterVirtualSync</code> (keyboard <code>Home</code>/
          <code>End</code>/<code>PageUp</code>/<code>PageDown</code>) in both
          standalone <code>FacetedFilter</code> and responsive mobile{" "}
          <strong>Drawer</strong> via <code>ResponsiveFacetedFilter</code>.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Virtualized dataset shape"
          value={[dataset]}
          onValueChange={(next) => {
            const picked = next[0]
            if (picked === "flat" || picked === "grouped") {
              setDataset(picked)
              setStandaloneSelected([])
              setResponsiveSelected([])
            }
          }}
        >
          <ToggleGroupItem value="flat">Flat (1,200)</ToggleGroupItem>
          <ToggleGroupItem value="grouped">Grouped (1,000)</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FacetedFilter
          key={`virtual-standalone-${dataset}`}
          title="Virtual (Popover)"
          items={activeItems}
          value={standaloneSelected}
          onValueChange={setStandaloneSelected}
          virtualized
        >
          <FacetedFilterTriggerGroup>
            <FacetedFilterTrigger maxBadges={2} />
            <FacetedFilterTriggerClear aria-label="Clear Virtual (Popover)" />
          </FacetedFilterTriggerGroup>
          <FacetedFilterContent className="w-72">
            <FacetedFilterHeader>
              <FacetedFilterTitle>
                Standalone Virtualized List
              </FacetedFilterTitle>
            </FacetedFilterHeader>
            <FacetedFilterInput placeholder="Filter 1,000+ items..." />
            <VirtualFacetBody />
            <FacetedFilterEmpty>No matching items.</FacetedFilterEmpty>
            <FacetedFilterFooter />
          </FacetedFilterContent>
        </FacetedFilter>

        <ResponsiveFacetedFilter
          key={`virtual-responsive-${dataset}`}
          title="Virtual (Responsive)"
          items={activeItems}
          value={responsiveSelected}
          onValueChange={setResponsiveSelected}
          virtualized
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveFacetedFilterTrigger maxBadges={2} />
          <ResponsiveFacetedFilterContent className="lg:w-72">
            <ResponsiveFacetedFilterHeader>
              <ResponsiveFacetedFilterTitle>
                Responsive Virtualized List
              </ResponsiveFacetedFilterTitle>
              <ResponsiveFacetedFilterDescription>
                Single-scroll Drawer body with sticky SelectionCommitFooter.
              </ResponsiveFacetedFilterDescription>
            </ResponsiveFacetedFilterHeader>
            <ResponsiveFacetedFilterInput placeholder="Filter 1,000+ items..." />
            <VirtualFacetBody inResponsive />
            <ResponsiveFacetedFilterEmpty>
              No matching items.
            </ResponsiveFacetedFilterEmpty>
            <ResponsiveFacetedFilterFooter />
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </div>
    </div>
  )
}

function SelectionBoundsShowcase() {
  const [surfaceMode, setSurfaceMode] = useState<BoundsSurfaceMode>("immediate")
  const [preset, setPreset] = useState<BoundsPreset>("exact-2")
  const [regions, setRegions] = useState<string[]>([...BOUNDS_DEFAULT_VALUES])
  const [lastLimitNote, setLastLimitNote] = useState<string | null>(null)

  const minSelection = preset === "exact-2" ? 2 : preset === "range-1-3" ? 1 : 0
  const maxSelection =
    preset === "exact-2" ? 2 : preset === "range-1-3" ? 3 : undefined

  const handleLimit = useCallback((event: FacetedFilterSelectionLimitEvent) => {
    switch (event.reason) {
      case "max-reached":
      case "max-blocked":
        setLastLimitNote(`Max limit (${event.limit}) reached`)
        break
      case "min-reached":
      case "min-blocked":
        setLastLimitNote(`Min limit (${event.limit}) enforced`)
        break
    }
  }, [])

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-medium text-foreground">
            Exact-Count Bounds (<code>min === max</code>) &amp; Clear / Reset /
            Cancel
          </h3>
          <Badge variant="outline">
            Active: {regions.length === 0 ? "none" : regions.join(", ")}
          </Badge>
          {lastLimitNote !== null ? (
            <Badge variant="secondary">{lastLimitNote}</Badge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          Compare immediate transient exact-count editing against{" "}
          <strong>Staged Draft</strong> commit gating, plus{" "}
          <strong>Clear</strong> vs <strong>Reset</strong> (
          <code>resetValue=[&quot;us-east&quot;, &quot;eu-west&quot;]</code>) vs{" "}
          <strong>Cancel</strong>.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Selection commit mode"
          value={[surfaceMode]}
          onValueChange={(next) => {
            const picked = next[0]
            if (picked === "immediate" || picked === "staged") {
              setSurfaceMode(picked)
            }
          }}
        >
          <ToggleGroupItem value="immediate">
            Immediate (FacetedFilter)
          </ToggleGroupItem>
          <ToggleGroupItem value="staged">
            Staged (ResponsiveFacetedFilter)
          </ToggleGroupItem>
        </ToggleGroup>

        <ToggleGroup
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Selection bounds preset"
          value={[preset]}
          onValueChange={(next) => {
            const picked = next[0]
            if (
              picked === "exact-2" ||
              picked === "range-1-3" ||
              picked === "unbounded"
            ) {
              setPreset(picked)
              setLastLimitNote(null)
            }
          }}
        >
          <ToggleGroupItem value="exact-2">
            Exact 2 (min=2, max=2)
          </ToggleGroupItem>
          <ToggleGroupItem value="range-1-3">Range 1–3</ToggleGroupItem>
          <ToggleGroupItem value="unbounded">Unbounded</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {surfaceMode === "immediate" ? (
          <FacetedFilter
            title="Regions"
            icon={<SparklesIcon aria-hidden="true" data-icon="inline-start" />}
            items={BOUNDS_ITEMS}
            value={regions}
            onValueChange={setRegions}
            resetValue={BOUNDS_DEFAULT_VALUES}
            minSelection={minSelection}
            maxSelection={maxSelection}
            onSelectionLimit={handleLimit}
          >
            <FacetedFilterTriggerGroup>
              <FacetedFilterTrigger maxBadges={2} />
              <FacetedFilterTriggerClear aria-label="Clear Regions" />
            </FacetedFilterTriggerGroup>
            <FacetedFilterContent className="w-72">
              <FacetedFilterHeader>
                <FacetedFilterTitle>Select Regions</FacetedFilterTitle>
                <FacetedFilterDescription>
                  Immediate mode with min={minSelection}
                  {maxSelection !== undefined ? `, max=${maxSelection}` : ""}.
                </FacetedFilterDescription>
              </FacetedFilterHeader>
              <FacetedFilterList>
                {(item) => (
                  <FacetedFilterItem
                    key={item.value}
                    value={item.value}
                    count={item.count}
                  >
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
              <FacetedFilterFooter>
                <FacetedFilterClear />
                <FacetedFilterReset>Reset</FacetedFilterReset>
              </FacetedFilterFooter>
            </FacetedFilterContent>
          </FacetedFilter>
        ) : (
          <ResponsiveFacetedFilter
            title="Regions (Staged)"
            icon={<SparklesIcon aria-hidden="true" data-icon="inline-start" />}
            items={BOUNDS_ITEMS}
            value={regions}
            onValueChange={setRegions}
            resetValue={BOUNDS_DEFAULT_VALUES}
            minSelection={minSelection}
            maxSelection={maxSelection}
            commitMode="staged"
            onSelectionLimit={handleLimit}
            responsive={THREE_WAY_RESPONSIVE}
          >
            <ResponsiveFacetedFilterTrigger maxBadges={2} />
            <ResponsiveFacetedFilterContent className="lg:w-72">
              <ResponsiveFacetedFilterHeader>
                <ResponsiveFacetedFilterTitle>
                  Select Regions (Staged)
                </ResponsiveFacetedFilterTitle>
                <ResponsiveFacetedFilterDescription>
                  Staged Draft gates Apply until min={minSelection}
                  {maxSelection !== undefined ? `, max=${maxSelection}` : ""}.
                </ResponsiveFacetedFilterDescription>
              </ResponsiveFacetedFilterHeader>
              <FacetedFilterList>
                {(item) => (
                  <FacetedFilterItem
                    key={item.value}
                    value={item.value}
                    count={item.count}
                  >
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
              <ResponsiveFacetedFilterFooter>
                <FacetedFilterClear />
                <FacetedFilterReset>Reset</FacetedFilterReset>
                <ResponsiveFacetedFilterCancel />
                <ResponsiveFacetedFilterApply />
              </ResponsiveFacetedFilterFooter>
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
        )}
      </div>
    </div>
  )
}

export function FacetedFilterShowcase() {
  return (
    <div className="flex flex-col gap-5">
      <FacetedFilterDemo />
      <Separator />
      <AsyncRemoteSearchShowcase />
      <VirtualizationShowcase />
      <SelectionBoundsShowcase />
    </div>
  )
}
