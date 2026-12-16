"use client"

import { memo, useCallback, useState, type CSSProperties } from "react"
import { RefreshCwIcon, SparklesIcon } from "lucide-react"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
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
  FacetedFilterInline,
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
} from "@/components/ui/shadcn-extended/faceted-filter"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Toggle } from "@/components/ui/toggle"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import {
  useAsyncFacetItems,
  type AsyncFacetFetchParams,
  type AsyncFacetPage,
} from "@/hooks/use-async-facet-items"
import { useHasCoarsePointer } from "@/hooks/use-input-capability"
import { useStagedValue } from "@/hooks/use-staged-value"
import { useVirtualFacetList } from "@/hooks/use-virtual-facet-list"

import { FacetedFilterDemo } from "../../../../registry/shadcn/examples/pickers/faceted-filter-demo"
import { OptionGroup, type OptionGroupItem } from "./option-group"

type AsyncSourceMode = "live" | "local"
type VirtualDatasetMode = "flat" | "grouped"
type BoundsSurfaceMode = "immediate" | "staged"
type BoundsPreset = "exact-2" | "range-1-3" | "unbounded"

const ASYNC_SOURCE_OPTIONS: readonly OptionGroupItem<AsyncSourceMode>[] = [
  { value: "live", label: "Live API (dummyjson.com)" },
  { value: "local", label: "Local Simulated API" },
]

const ASYNC_PAGINATION_OPTIONS: readonly OptionGroupItem<FacetedFilterLoadMoreMode>[] =
  [
    { value: "load-more", label: "Load More" },
    { value: "infinite", label: "Infinite Scroll" },
  ]

const VIRTUAL_DATASET_OPTIONS: readonly OptionGroupItem<VirtualDatasetMode>[] =
  [
    { value: "flat", label: "Flat (1,200)" },
    { value: "grouped", label: "Grouped (1,000)" },
  ]

const BOUNDS_SURFACE_OPTIONS: readonly OptionGroupItem<BoundsSurfaceMode>[] = [
  { value: "immediate", label: "Immediate (FacetedFilter)" },
  { value: "staged", label: "Staged (useStagedValue)" },
]

const BOUNDS_PRESET_OPTIONS: readonly OptionGroupItem<BoundsPreset>[] = [
  { value: "exact-2", label: "Exact 2 (min=2, max=2)" },
  { value: "range-1-3", label: "Range 1–3" },
  { value: "unbounded", label: "Unbounded" },
]

const REFRESH_ICON = (
  <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
)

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

type VirtualTokenStyle = CSSProperties & {
  readonly "--virtual-total-size"?: string
  readonly "--virtual-row-size"?: string
  readonly "--virtual-row-start"?: string
}

function VirtualFacetBody() {
  const { meta } = useFacetedFilter()
  const filteredItems = useFacetedFilterFilteredItems()
  const isCoarse = useHasCoarsePointer()
  const itemHeight = isCoarse ? 44 : 32
  const virtual = useVirtualFacetList({
    items: filteredItems,
    getScrollElement: meta.getScrollElement,
    estimateItemHeight: itemHeight,
    estimateGroupHeight: 28,
    overscan: 6,
  })

  useFacetedFilterVirtualSync(virtual)

  const totalSizeStyle: VirtualTokenStyle = {
    "--virtual-total-size": `${virtual.totalSize}px`,
  }

  return (
    <FacetedFilterViewport className="h-64 max-h-64">
      <FacetedFilterList className="block">
        <div
          role="presentation"
          className="relative w-full h-(--virtual-total-size)"
          style={totalSizeStyle}
        >
          {virtual.virtualRows.map((entry) => {
            const rowStyle: VirtualTokenStyle = {
              "--virtual-row-size": `${entry.size}px`,
              "--virtual-row-start": `${entry.start}px`,
            }
            return entry.row.kind === "group" ? (
              <div
                key={entry.key}
                role="presentation"
                className="absolute inset-x-0 top-0 h-(--virtual-row-size) translate-y-(--virtual-row-start)"
                style={rowStyle}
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
                style={rowStyle}
              >
                <FacetedFilterItem
                  value={entry.row.item.value}
                  index={entry.row.leafIndex}
                  count={entry.row.item.count}
                >
                  {entry.row.item.label}
                </FacetedFilterItem>
              </div>
            )
          })}
        </div>
      </FacetedFilterList>
    </FacetedFilterViewport>
  )
}

interface AsyncShowcaseControlsProps {
  readonly source: AsyncSourceMode
  readonly onSourceChange: (next: AsyncSourceMode) => void
  readonly paginationMode: FacetedFilterLoadMoreMode
  readonly onPaginationModeChange: (next: FacetedFilterLoadMoreMode) => void
  readonly injectSearchError: boolean
  readonly onInjectSearchErrorChange: (next: boolean) => void
  readonly injectPageError: boolean
  readonly onInjectPageErrorChange: (next: boolean) => void
  readonly onClearCache: () => void
}

const AsyncShowcaseControls = memo(function AsyncShowcaseControls({
  source,
  onSourceChange,
  paginationMode,
  onPaginationModeChange,
  injectSearchError,
  onInjectSearchErrorChange,
  injectPageError,
  onInjectPageErrorChange,
  onClearCache,
}: AsyncShowcaseControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <OptionGroup
        ariaLabel="Async data source"
        value={source}
        wrap
        options={ASYNC_SOURCE_OPTIONS}
        onValueChange={onSourceChange}
      />

      <OptionGroup
        ariaLabel="Pagination mode"
        value={paginationMode}
        wrap
        options={ASYNC_PAGINATION_OPTIONS}
        onValueChange={onPaginationModeChange}
      />

      <Toggle
        variant="outline"
        size="sm"
        pressed={injectSearchError}
        onPressedChange={onInjectSearchErrorChange}
      >
        Simulate search error
      </Toggle>

      <Toggle
        variant="outline"
        size="sm"
        pressed={injectPageError}
        onPressedChange={onInjectPageErrorChange}
      >
        Simulate page-2 error
      </Toggle>

      <Button type="button" variant="outline" size="sm" onClick={onClearCache}>
        {REFRESH_ICON}
        Clear Cache
      </Button>
    </div>
  )
})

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
    cacheKey: source,
    debounceMs: 250,
    keepPreviousData: true,
    maxCacheEntries: 30,
    cacheTtlMs: 30_000,
  })

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-medium text-foreground">
            Live Async Remote Search &amp; Pagination
          </h4>
          <Badge variant="secondary">useAsyncFacetItems</Badge>
          <Badge variant="outline" className="min-w-40 justify-center">
            Status: {asyncFacet.status}
          </Badge>
          {asyncFacet.totalCount !== undefined ? (
            <Badge variant="outline" className="min-w-28 justify-center">
              <span className="tabular-nums">
                Loaded {asyncFacet.items.size} / {asyncFacet.totalCount}
              </span>
            </Badge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          Open the filter to search remote products from{" "}
          <code>dummyjson.com</code> (or switch to the local catalog) with
          debounced search, pagination, caching, and preserved labels for saved
          selections outside the current page.
        </p>
      </div>

      <AsyncShowcaseControls
        source={source}
        onSourceChange={setSource}
        paginationMode={paginationMode}
        onPaginationModeChange={setPaginationMode}
        injectSearchError={injectSearchError}
        onInjectSearchErrorChange={setInjectSearchError}
        injectPageError={injectPageError}
        onInjectPageErrorChange={setInjectPageError}
        onClearCache={asyncFacet.clearCache}
      />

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
            <FacetedFilterInput placeholder="Search products (e.g. phone, watch)…" />
            <FacetedFilterStatus>
              {asyncFacet.isRefetching
                ? "Refreshing results…"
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
            <FacetedFilterLoading>Loading products…</FacetedFilterLoading>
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
  const staged = useStagedValue<string[]>({
    value: responsiveSelected,
    onValueChange: setResponsiveSelected,
  })
  const overlay = staged.bindOverlay(
    useAdaptiveOverlay({
      nativeSurface: "popover",
      responsive: THREE_WAY_RESPONSIVE,
    }),
  )

  const activeItems =
    dataset === "flat" ? VIRTUAL_FLAT_ITEMS : VIRTUAL_GROUPED_ITEMS

  const responsiveTrigger = (
    <Button type="button" variant="outline" size="sm">
      Virtual (Responsive)
      {staged.committed.length > 0 ? (
        <Badge variant="secondary" className="ms-1.5">
          {staged.committed.length}
        </Badge>
      ) : null}
    </Button>
  )

  const responsiveBody = (
    <FacetedFilterInline
      key={`virtual-responsive-${dataset}`}
      title="Virtual (Responsive)"
      items={activeItems}
      value={staged.draft}
      onValueChange={staged.setDraft}
      virtualized
    >
      <FacetedFilterInput placeholder="Filter 1,000+ items…" />
      <VirtualFacetBody />
      <FacetedFilterEmpty>No matching items.</FacetedFilterEmpty>
    </FacetedFilterInline>
  )

  const stagedActions = (
    <div className="flex w-full items-center justify-end gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          staged.discard()
          overlay.close()
        }}
      >
        Cancel
      </Button>
      <Button
        type="button"
        size="sm"
        disabled={!staged.isDirty}
        onClick={() => {
          staged.commit()
          overlay.close()
        }}
      >
        Apply
      </Button>
    </div>
  )

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-medium text-foreground">
            Large-List Virtualization (1,000+ Items)
          </h4>
          <Badge variant="secondary">useVirtualFacetList</Badge>
          <Badge variant="outline">
            {dataset === "flat"
              ? "1,200 flat items"
              : "20 groups × 50 items (1,000)"}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          TanStack Virtual renders the visible rows and a few extra. Switch to
          grouped items and try <code>Home</code>, <code>End</code>,{" "}
          <code>PageUp</code> and <code>PageDown</code>. Keyboard navigation
          skips group headings in both the Popover and the responsive overlay.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <OptionGroup
          ariaLabel="Virtualized dataset shape"
          value={dataset}
          wrap
          options={VIRTUAL_DATASET_OPTIONS}
          onValueChange={(picked) => {
            setDataset(picked)
            setStandaloneSelected([])
            setResponsiveSelected([])
          }}
        />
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
            <FacetedFilterInput placeholder="Filter 1,000+ items…" />
            <VirtualFacetBody />
            <FacetedFilterEmpty>No matching items.</FacetedFilterEmpty>
            <FacetedFilterFooter />
          </FacetedFilterContent>
        </FacetedFilter>

        <Adaptive
          overlay={overlay}
          base={
            <Drawer
              {...overlay.root}
              swipeDirection={overlay.drawerSwipeDirection}
              showSwipeHandle
            >
              <DrawerTrigger {...overlay.trigger} render={responsiveTrigger} />
              <DrawerContent {...overlay.content}>
                <DrawerHeader>
                  <DrawerTitle>Responsive Virtualized List</DrawerTitle>
                  <DrawerDescription>
                    Composable Drawer hosting FacetedFilterInline with
                    useStagedValue.
                  </DrawerDescription>
                </DrawerHeader>
                <div className="px-4">{responsiveBody}</div>
                <DrawerFooter>{stagedActions}</DrawerFooter>
              </DrawerContent>
            </Drawer>
          }
          sm={
            <Sheet {...overlay.root}>
              <SheetTrigger {...overlay.trigger} render={responsiveTrigger} />
              <SheetContent {...overlay.content} side="right">
                <SheetHeader>
                  <SheetTitle>Responsive Virtualized List</SheetTitle>
                  <SheetDescription>
                    Composable Sheet hosting FacetedFilterInline with
                    useStagedValue.
                  </SheetDescription>
                </SheetHeader>
                <div className="px-4">{responsiveBody}</div>
                <SheetFooter>{stagedActions}</SheetFooter>
              </SheetContent>
            </Sheet>
          }
          lg={
            <Popover {...overlay.root}>
              <PopoverTrigger {...overlay.trigger} render={responsiveTrigger} />
              <PopoverContent {...overlay.content} className="w-72">
                {responsiveBody}
                <div className="border-t border-border pt-2">
                  {stagedActions}
                </div>
              </PopoverContent>
            </Popover>
          }
        />
      </div>
    </div>
  )
}

const BOUNDS_PRESET_LIMITS: Record<
  BoundsPreset,
  { readonly min: number; readonly max: number | undefined }
> = {
  "exact-2": { min: 2, max: 2 },
  "range-1-3": { min: 1, max: 3 },
  unbounded: { min: 0, max: undefined },
}

function formatBoundsRange(min: number, max: number | undefined): string {
  return max !== undefined ? `min=${min}, max=${max}` : `min=${min}`
}

function ImmediateBoundsFilter({
  regions,
  onRegionsChange,
  minSelection,
  maxSelection,
  onSelectionLimit,
}: {
  readonly regions: string[]
  readonly onRegionsChange: (next: string[]) => void
  readonly minSelection: number
  readonly maxSelection: number | undefined
  readonly onSelectionLimit: (event: FacetedFilterSelectionLimitEvent) => void
}) {
  return (
    <FacetedFilter
      title="Regions"
      icon={<SparklesIcon aria-hidden="true" data-icon="inline-start" />}
      items={BOUNDS_ITEMS}
      value={regions}
      onValueChange={onRegionsChange}
      resetValue={BOUNDS_DEFAULT_VALUES}
      minSelection={minSelection}
      maxSelection={maxSelection}
      onSelectionLimit={onSelectionLimit}
    >
      <FacetedFilterTriggerGroup>
        <FacetedFilterTrigger maxBadges={2} />
        <FacetedFilterTriggerClear aria-label="Clear Regions" />
      </FacetedFilterTriggerGroup>
      <FacetedFilterContent className="w-72">
        <FacetedFilterHeader>
          <FacetedFilterTitle>Select Regions</FacetedFilterTitle>
          <FacetedFilterDescription>
            Immediate mode with {formatBoundsRange(minSelection, maxSelection)}.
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
  )
}

function StagedBoundsAdaptiveFilter({
  regions,
  onRegionsChange,
  minSelection,
  maxSelection,
  onSelectionLimit,
}: {
  readonly regions: string[]
  readonly onRegionsChange: (next: string[]) => void
  readonly minSelection: number
  readonly maxSelection: number | undefined
  readonly onSelectionLimit: (event: FacetedFilterSelectionLimitEvent) => void
}) {
  const staged = useStagedValue<string[]>({
    value: regions,
    onValueChange: onRegionsChange,
  })
  const overlay = staged.bindOverlay(
    useAdaptiveOverlay({
      nativeSurface: "popover",
      responsive: THREE_WAY_RESPONSIVE,
    }),
  )
  const isDraftValid =
    staged.draft.length >= minSelection &&
    (maxSelection === undefined || staged.draft.length <= maxSelection)
  const boundsLabel = formatBoundsRange(minSelection, maxSelection)

  const stagedTrigger = (
    <Button type="button" variant="outline" size="sm">
      <SparklesIcon aria-hidden="true" data-icon="inline-start" />
      Regions (Staged)
      {staged.committed.length > 0 ? (
        <Badge variant="secondary" className="ms-1.5">
          {staged.committed.length}
        </Badge>
      ) : null}
    </Button>
  )

  const stagedBody = (
    <FacetedFilterInline
      title="Regions (Staged)"
      items={BOUNDS_ITEMS}
      value={staged.draft}
      onValueChange={staged.setDraft}
      resetValue={BOUNDS_DEFAULT_VALUES}
      minSelection={minSelection}
      maxSelection={maxSelection}
      onSelectionLimit={onSelectionLimit}
    >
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
    </FacetedFilterInline>
  )

  const stagedBoundsFooter = (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => staged.setDraft([])}
        >
          Clear
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => staged.setDraft([...BOUNDS_DEFAULT_VALUES])}
        >
          Reset
        </Button>
      </div>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            staged.discard()
            overlay.close()
          }}
        >
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!staged.isDirty || !isDraftValid}
          onClick={() => {
            staged.commit()
            overlay.close()
          }}
        >
          Apply
        </Button>
      </div>
    </div>
  )

  return (
    <Adaptive
      overlay={overlay}
      base={
        <Drawer
          {...overlay.root}
          swipeDirection={overlay.drawerSwipeDirection}
          showSwipeHandle
        >
          <DrawerTrigger {...overlay.trigger} render={stagedTrigger} />
          <DrawerContent {...overlay.content}>
            <DrawerHeader>
              <DrawerTitle>Select Regions (Staged)</DrawerTitle>
              <DrawerDescription>
                Staged Draft gates Apply until {boundsLabel}.
              </DrawerDescription>
            </DrawerHeader>
            <div className="px-4">{stagedBody}</div>
            <DrawerFooter>{stagedBoundsFooter}</DrawerFooter>
          </DrawerContent>
        </Drawer>
      }
      sm={
        <Sheet {...overlay.root}>
          <SheetTrigger {...overlay.trigger} render={stagedTrigger} />
          <SheetContent {...overlay.content} side="right">
            <SheetHeader>
              <SheetTitle>Select Regions (Staged)</SheetTitle>
              <SheetDescription>
                Staged Draft gates Apply until {boundsLabel}.
              </SheetDescription>
            </SheetHeader>
            <div className="px-4">{stagedBody}</div>
            <SheetFooter>{stagedBoundsFooter}</SheetFooter>
          </SheetContent>
        </Sheet>
      }
      lg={
        <Popover {...overlay.root}>
          <PopoverTrigger {...overlay.trigger} render={stagedTrigger} />
          <PopoverContent {...overlay.content} className="w-72">
            {stagedBody}
            <div className="border-t border-border pt-2">
              {stagedBoundsFooter}
            </div>
          </PopoverContent>
        </Popover>
      }
    />
  )
}

function SelectionBoundsShowcase() {
  const [surfaceMode, setSurfaceMode] = useState<BoundsSurfaceMode>("immediate")
  const [preset, setPreset] = useState<BoundsPreset>("exact-2")
  const [regions, setRegions] = useState<string[]>([...BOUNDS_DEFAULT_VALUES])
  const [lastLimitNote, setLastLimitNote] = useState<string | null>(null)
  const { min: minSelection, max: maxSelection } = BOUNDS_PRESET_LIMITS[preset]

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
          <h4 className="text-sm font-medium text-foreground">
            Exact-Count Bounds (<code>min === max</code>) &amp; Clear / Reset /
            Cancel
          </h4>
          <Badge variant="outline">
            Active: {regions.length === 0 ? "none" : regions.join(", ")}
          </Badge>
          {lastLimitNote !== null ? (
            <Badge variant="secondary">{lastLimitNote}</Badge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          Compare immediate editing against <strong>Staged Draft</strong>{" "}
          validation via <code>useStagedValue</code>, plus{" "}
          <strong>Clear</strong>, <strong>Reset</strong> to the default regions,
          and <strong>Cancel</strong>.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <OptionGroup
          ariaLabel="Selection commit mode"
          value={surfaceMode}
          wrap
          options={BOUNDS_SURFACE_OPTIONS}
          onValueChange={setSurfaceMode}
        />

        <OptionGroup
          ariaLabel="Selection bounds preset"
          value={preset}
          wrap
          options={BOUNDS_PRESET_OPTIONS}
          onValueChange={(picked) => {
            setPreset(picked)
            setLastLimitNote(null)
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {surfaceMode === "immediate" ? (
          <ImmediateBoundsFilter
            regions={regions}
            onRegionsChange={setRegions}
            minSelection={minSelection}
            maxSelection={maxSelection}
            onSelectionLimit={handleLimit}
          />
        ) : (
          <StagedBoundsAdaptiveFilter
            regions={regions}
            onRegionsChange={setRegions}
            minSelection={minSelection}
            maxSelection={maxSelection}
            onSelectionLimit={handleLimit}
          />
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
