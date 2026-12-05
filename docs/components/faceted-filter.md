# FacetedFilter & FacetedFilterInline

Standalone, 100% state-agnostic non-responsive faceted filter built directly on `@base-ui/react/combobox` (`<Combobox.Root multiple inline open>`) and unmodified host `shadcn/ui` **Base UI** primitives. Provides both `<FacetedFilter>` (wrapping unmodified host `Popover`) and `<FacetedFilterInline>` (always-visible embedded panel with zero overlay wrapper).

## 1. Prerequisites & Installation

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitive files (`badge`, `button`, `input-group`, `popover`, `separator`) are resolved from your project's configured `base-*` style and never overwritten.
- Strictly capability-isolated: installing `faceted-filter` never pulls in responsive engines, **Drawer**, **Sheet**, `ResponsivePopover`, `SelectionCommit`, `ResponsiveFilters`, opt-in async/virtual hooks, or third-party data/virtualization libraries (`@tanstack/*`, `swr`).

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/faceted-filter
```

Runnable standalone demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/faceted-filter-demo
```

Optional zero-dependency hooks (install only when needed):

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/use-async-facet-items
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/use-virtual-facet-list
```

## 2. Architecture, Composable Parts & API Reference

`FacetedFilter` and `FacetedFilterInline` share one unified `FacetedFilterCore` engine (`<Combobox.Root multiple inline open>`) and `facet-items` pure data foundation:

### Root Props (`FacetedFilter` & `FacetedFilterInline`)

| Prop                                                                                            | Type                                                                          | Default                    | Notes                                                                                                                           |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `selectionMode`                                                                                 | `"multiple" \| "single"`                                                      | `"multiple"`               | Discriminated union controlling `value` (`string[]` vs `string \| null`), `minSelection`, `maxSelection`, and `closeOnSelect`.  |
| `items`                                                                                         | `FacetItemCollection \| FacetOption[] \| FacetGroup[]`                        | —                          | Pre-indexed via `createFacetItems(...)` for `O(1)` badge and label lookups.                                                     |
| `value` / `defaultValue`                                                                        | `string[]` (`multiple`) or `string \| null` (`single`)                        | `[]` / `null`              | Controlled or uncontrolled selection value.                                                                                     |
| `resetValue`                                                                                    | Same as `value`                                                               | `defaultValue ?? empty`    | Baseline restored by **Reset** without closing. Never captures initial controlled `value` in a ref.                             |
| `onValueChange`                                                                                 | `(value) => void`                                                             | —                          | Invoked on user selection, **Clear**, and **Reset** (never spontaneously on out-of-bounds initial values).                      |
| `minSelection` / `maxSelection`                                                                 | `number` (`0 \| 1` min & `never` max in `single`)                             | `0` / unlimited            | Declarative bounds enforced at interaction time with keyboard-navigable `aria-disabled="true"` and polite `aria-live` feedback. |
| `onSelectionLimit` / `formatSelectionLimit`                                                     | `(event: FacetedFilterSelectionLimitEvent) => void \| string`                 | Built-in English text      | Callback and localizable screen-reader message for `"min-reached" \| "min-blocked" \| "max-reached" \| "max-blocked"`.          |
| `closeOnSelect`                                                                                 | `boolean` (`FacetedFilter` `single` only)                                     | `true`                     | Disallowed at compile time on `multiple` and `FacetedFilterInline`.                                                             |
| `selectedOrder` / `selectedGroupLabel`                                                          | `"natural" \| "pinned-on-open" \| "pinned-unmatched"` / `ReactNode`           | `"natural"` / `"Selected"` | Pins selected options on open (snapshot without click-time jumping) or prefixes unmatched selections when query is empty.       |
| `filter`                                                                                        | `null \| ((item, query) => boolean)`                                          | Base UI collator           | Pass `filter={null}` for controlled remote async filtering.                                                                     |
| `inputValue` / `defaultInputValue` / `onInputValueChange`                                       | `string` / `(val, details: FacetInputChangeDetails) => void`                  | —                          | Controlled or uncontrolled search query with reason metadata (`"input-change"`, `"clear-button"`, `"close-reset"`, etc.).       |
| `resetInputOnClose`                                                                             | `boolean` (`FacetedFilter` only)                                              | `true`                     | Clears query on overlay close (`reason: "close-reset"`).                                                                        |
| `isLoading` / `error` / `onRetry`                                                               | `boolean` / `unknown` / `() => void`                                          | `false` / `null`           | Drives `FacetedFilterLoading`, `FacetedFilterError`, `FacetedFilterRetry`, and guarded `FacetedFilterEmpty`.                    |
| `selectedOptions` / `resolveOption` / `formatSelectedLabel`                                     | `FacetOption[]` / `(value) => FacetOption \| undefined` / `(value) => string` | —                          | 5-step `O(1)` out-of-window label persistence chain alongside internal React-state cache.                                       |
| `virtualized` / `onItemHighlighted`                                                             | `boolean` / `(value, details: FacetHighlightDetails) => void`                 | `false`                    | Disables `content-visibility: auto` on items and exposes highlight details for virtualizers.                                    |
| `hasMore` / `isLoadingMore` / `loadMoreError` / `onLoadMore` / `onRetryLoadMore` / `totalCount` | Pagination state & callbacks                                                  | —                          | State-agnostic pagination contract consumed by `FacetedFilterViewport` and `FacetedFilterLoadMore`.                             |

### Exports & Canonical `data-slot` Convention

- **Roots & Overlay Shell**: `FacetedFilter`, `FacetedFilterInline` (`data-slot="faceted-filter-inline"`), `FacetedFilterContent`, `FacetedFilterHeader`, `FacetedFilterTitle` (defaults to `<h2>`, supports Base UI `render` to match surrounding heading outlines in both Popover and `FacetedFilterInline`), `FacetedFilterDescription` (defaults to `<p>`, supports Base UI `render`), `FacetedFilterClose` (returns `null` inside `FacetedFilterInline`).
- **Triggers & Badges**: `FacetedFilterTrigger` (preserves host `data-slot="popover-trigger"`, stamps `data-faceted-filter-part="trigger"`), `FacetedFilterTriggerGroup` (`faceted-filter-trigger-group`), `FacetedFilterTriggerClear` (`faceted-filter-trigger-clear`), `FacetedFilterTriggerBadges` (`faceted-filter-trigger-badges`, mobile count preserves host `data-slot="badge"` + `data-faceted-filter-part="count-mobile"`).
- **Body, Groups & Pagination**: `FacetedFilterInput` (`faceted-filter-input-wrapper`; preserves host `data-slot="input-group-control"` + `data-faceted-filter-part="input"`), `FacetedFilterSelectAll` (`faceted-filter-select-all`, wrapped in `faceted-filter-select-all-wrapper`, emitting Base UI `data-checked`, `data-indeterminate`, and `data-unchecked` presence attributes), `FacetedFilterViewport` (`faceted-filter-viewport`), `FacetedFilterList` (`faceted-filter-list`), `FacetedFilterItem` (`faceted-filter-item`), `FacetedFilterGroup` (`faceted-filter-group`), `FacetedFilterGroupLabel` (`faceted-filter-group-label`), `FacetedFilterCollection` (`faceted-filter-collection`), `FacetedFilterSeparator` (`faceted-filter-separator`, `role="presentation"`), `FacetedFilterLoadMore` (`faceted-filter-load-more`, emitting `data-status="error" | "loading" | "idle"` alongside `data-loading` / `data-error` presence attributes and `faceted-filter-load-more-button`, `faceted-filter-load-more-error`, `faceted-filter-load-more-retry`, and `faceted-filter-load-more-sentinel` slots).
- **Status & Actions**: `FacetedFilterEmpty` (`faceted-filter-empty`), `FacetedFilterLoading` (`faceted-filter-loading`), `FacetedFilterStatus` (`faceted-filter-status`), `FacetedFilterError` (`faceted-filter-error`), `FacetedFilterRetry` (`faceted-filter-retry`), `FacetedFilterFooter` (`faceted-filter-footer`), `FacetedFilterClear` (`faceted-filter-clear`), `FacetedFilterReset` (`faceted-filter-reset`), plus the internal assertive/polite announcement region (`faceted-filter-live-region`).
- **Hooks & Pure `facet-items` Helpers**: `useFacetedFilter`, `useFacetedFilterFilteredItems`, `useFacetedFilterVirtualSync`, `createFacetItems`, `groupFacetOptions`, `isFacetItemCollection`, `isGroupedFacetItems`, `mergeFacetPages`, `flattenFacetVirtualRows`.

## 3. Copy-Paste Recipes

### Recipe 1: Synchronous Multi-Select, Split-Button Clear, Custom Trigger & Searchless Single-Select

```tsx
"use client"

import { useState } from "react"
import { TagIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

import {
  FacetedFilter,
  FacetedFilterContent,
  FacetedFilterEmpty,
  FacetedFilterFooter,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterSelectAll,
  FacetedFilterTrigger,
  FacetedFilterTriggerBadges,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  createFacetItems,
  useFacetedFilter,
} from "@/components/ui/faceted-filter"

const STATUS_ITEMS = createFacetItems([
  { value: "backlog", label: "Backlog", count: 0 },
  { value: "todo", label: "Todo", count: 8 },
  { value: "in-progress", label: "In Progress", count: 5 },
  { value: "done", label: "Done", count: 21 },
])

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low", count: 11 },
  { value: "medium", label: "Medium", count: 18 },
  { value: "high", label: "High", count: 7 },
])

function CustomStatusTrigger() {
  const { state } = useFacetedFilter()
  return (
    <FacetedFilterTrigger render={<Button variant="outline" size="sm" />}>
      <TagIcon aria-hidden="true" data-icon="inline-start" />
      <span>{state.title}</span>
      <FacetedFilterTriggerBadges maxBadges={1} />
    </FacetedFilterTrigger>
  )
}

export function SyncFacetToolbar() {
  const [statuses, setStatuses] = useState<string[]>(["todo"])
  const [priority, setPriority] = useState<string | null>("medium")

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Multi-select with sibling split-button clear (zero nested-interactive) */}
      <FacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        value={statuses}
        onValueChange={setStatuses}
      >
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger maxBadges={2} />
          <FacetedFilterTriggerClear aria-label="Clear Status" />
        </FacetedFilterTriggerGroup>
        <FacetedFilterContent className="w-64">
          <FacetedFilterInput placeholder="Filter status..." />
          <FacetedFilterSelectAll />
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
          <FacetedFilterEmpty>No matching statuses.</FacetedFilterEmpty>
          <FacetedFilterFooter />
        </FacetedFilterContent>
      </FacetedFilter>

      {/* Custom render trigger using useFacetedFilter + FacetedFilterTriggerBadges */}
      <FacetedFilter
        title="Custom Status"
        items={STATUS_ITEMS}
        value={statuses}
        onValueChange={setStatuses}
      >
        <CustomStatusTrigger />
        <FacetedFilterContent className="w-64">
          <FacetedFilterInput placeholder="Filter..." />
          <FacetedFilterList>
            {(item) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterContent>
      </FacetedFilter>

      {/* Searchless single-select (focuses listbox directly with 500ms typeahead) */}
      <FacetedFilter
        title="Priority"
        selectionMode="single"
        items={PRIORITY_ITEMS}
        value={priority}
        onValueChange={setPriority}
      >
        <FacetedFilterTrigger />
        <FacetedFilterContent className="w-56">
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
          <FacetedFilterFooter />
        </FacetedFilterContent>
      </FacetedFilter>
    </div>
  )
}
```

### Recipe 2: Embedded `FacetedFilterInline`

Mount the exact same engine permanently inside a sidebar, card, or filter rail with zero `Popover` wrapper. Overlay-only props (`open`, `closeOnSelect`, `resetInputOnClose`) are rejected at compile time, and `FacetedFilterClose` returns `null`.

```tsx
"use client"

import { useState } from "react"

import {
  FacetedFilterClear,
  FacetedFilterDescription,
  FacetedFilterEmpty,
  FacetedFilterFooter,
  FacetedFilterHeader,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterReset,
  FacetedFilterSelectAll,
  FacetedFilterTitle,
  createFacetItems,
} from "@/components/ui/faceted-filter"

const ENVIRONMENT_ITEMS = createFacetItems([
  { value: "production", label: "Production", count: 16 },
  { value: "staging", label: "Staging", count: 5 },
  { value: "preview", label: "Preview", count: 0 },
])

export function SidebarEnvironmentFilter() {
  const [environments, setEnvironments] = useState<string[]>(["production"])

  return (
    <FacetedFilterInline
      title="Environment"
      items={ENVIRONMENT_ITEMS}
      value={environments}
      onValueChange={setEnvironments}
      resetValue={["production"]}
      className="w-72"
    >
      <FacetedFilterHeader>
        <FacetedFilterTitle render={<h3 />}>Environment</FacetedFilterTitle>
        <FacetedFilterDescription>
          Filter deployments by target environment.
        </FacetedFilterDescription>
      </FacetedFilterHeader>
      <FacetedFilterInput placeholder="Filter environment..." />
      <FacetedFilterSelectAll />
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
      <FacetedFilterEmpty>No matching environments.</FacetedFilterEmpty>
      <FacetedFilterFooter>
        <FacetedFilterClear />
        <FacetedFilterReset>Reset</FacetedFilterReset>
      </FacetedFilterFooter>
    </FacetedFilterInline>
  )
}
```

### Recipe 3: Grouped Collections, Auto-Hiding Empty Groups & `selectedOrder`

Use `groupFacetOptions` to build explicit `FacetGroup[]` collections from flat arrays, or construct `FacetGroup[]` directly. Empty groups automatically hide while filtering, and `FacetedFilterSeparator` emits `role="presentation"` for valid ARIA listbox children. Set `selectedOrder="pinned-on-open"` to pin active items at the top on open without mid-click row jumping, or `"pinned-unmatched"` for remote/paginated lists.

```tsx
"use client"

import { Fragment, useState } from "react"

import {
  FacetedFilter,
  FacetedFilterCollection,
  FacetedFilterContent,
  FacetedFilterEmpty,
  FacetedFilterGroup,
  FacetedFilterGroupLabel,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterSeparator,
  FacetedFilterTrigger,
  createFacetItems,
  groupFacetOptions,
  type FacetGroup,
  type FacetOption,
} from "@/components/ui/faceted-filter"

const GROUPED_ITEMS = createFacetItems(
  groupFacetOptions([
    { value: "todo", label: "Todo", group: "Active", count: 9 },
    { value: "in-progress", label: "In Progress", group: "Active", count: 6 },
    { value: "done", label: "Done", group: "Closed", count: 23 },
    { value: "canceled", label: "Canceled", group: "Closed", count: 0 },
  ]),
)

export function GroupedStatusFilter() {
  const [statuses, setStatuses] = useState<string[]>(["done"])

  return (
    <FacetedFilter
      title="Status"
      items={GROUPED_ITEMS}
      value={statuses}
      onValueChange={setStatuses}
      selectedOrder="pinned-on-open"
      selectedGroupLabel="Currently selected"
    >
      <FacetedFilterTrigger />
      <FacetedFilterContent className="w-72">
        <FacetedFilterInput placeholder="Filter statuses..." />
        <FacetedFilterList>
          {(group: FacetGroup<FacetOption<string>>, index: number) => (
            <Fragment key={group.value}>
              {index > 0 ? <FacetedFilterSeparator /> : null}
              <FacetedFilterGroup items={group.items}>
                <FacetedFilterGroupLabel>{group.label}</FacetedFilterGroupLabel>
                <FacetedFilterCollection>
                  {(item: FacetOption<string>) => (
                    <FacetedFilterItem
                      key={item.value}
                      value={item.value}
                      count={item.count}
                    >
                      {item.label}
                    </FacetedFilterItem>
                  )}
                </FacetedFilterCollection>
              </FacetedFilterGroup>
            </Fragment>
          )}
        </FacetedFilterList>
        <FacetedFilterEmpty>No matching statuses.</FacetedFilterEmpty>
      </FacetedFilterContent>
    </FacetedFilter>
  )
}
```

### Recipe 4: Declarative Selection Bounds (`minSelection` / `maxSelection`) & Clear vs Reset

- **Clear** empties the selection without closing and disables itself when empty or when `minSelection > 0`.
- **Reset** restores `resetValue ?? defaultValue ?? emptyValue` without closing, works in immediate mode, and disables itself when the selection already matches the reset baseline (or when the baseline violates bounds).
- For exact-count selection (`minSelection === maxSelection`, e.g. `2`), deselecting enters a transient uncommitted edit state so the user can pick a replacement without deadlocking; closing early reverts to the last valid selection.

```tsx
"use client"

import { useState } from "react"

import {
  FacetedFilter,
  FacetedFilterClear,
  FacetedFilterContent,
  FacetedFilterFooter,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterReset,
  FacetedFilterTrigger,
  createFacetItems,
} from "@/components/ui/faceted-filter"

const REGION_ITEMS = createFacetItems([
  { value: "us-east", label: "US East" },
  { value: "us-west", label: "US West" },
  { value: "eu-west", label: "EU West" },
  { value: "ap-south", label: "AP South" },
])

const DEFAULT_REGIONS = ["us-east", "eu-west"]

export function ExactTwoRegionsFilter() {
  const [regions, setRegions] = useState<string[]>(DEFAULT_REGIONS)

  return (
    <FacetedFilter
      title="Compare Regions"
      items={REGION_ITEMS}
      value={regions}
      onValueChange={setRegions}
      resetValue={DEFAULT_REGIONS}
      minSelection={2}
      maxSelection={2}
      formatSelectionLimit={(event) =>
        event.reason.startsWith("max")
          ? `Select exactly ${event.limit} regions to compare.`
          : `At least ${event.limit} regions must remain selected.`
      }
    >
      <FacetedFilterTrigger />
      <FacetedFilterContent className="w-64">
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
        <FacetedFilterFooter>
          <FacetedFilterClear />
          <FacetedFilterReset>Reset defaults</FacetedFilterReset>
        </FacetedFilterFooter>
      </FacetedFilterContent>
    </FacetedFilter>
  )
}
```

### Recipe 5: Zero-Dependency Remote Async Search & Pagination (`useAsyncFacetItems`)

Install `use-async-facet-items` for zero-dependency debounce, `AbortController` + monotonic request ID race protection, per-instance SSR-safe LRU caching, SWR (`keepPreviousData`), lazy open loading (`enabled: open`), and cursor/page pagination returning a ready-to-spread `filterProps`.

```tsx
"use client"

import { useCallback, useState } from "react"

import {
  FacetedFilter,
  FacetedFilterContent,
  FacetedFilterEmpty,
  FacetedFilterError,
  FacetedFilterFooter,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterLoading,
  FacetedFilterRetry,
  FacetedFilterStatus,
  FacetedFilterTrigger,
  FacetedFilterViewport,
  type FacetOption,
} from "@/components/ui/faceted-filter"
import {
  useAsyncFacetItems,
  type AsyncFacetFetchParams,
} from "@/hooks/use-async-facet-items"

export function AsyncProductsFilter() {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])

  const fetcher = useCallback(
    async ({ query, cursor, signal }: AsyncFacetFetchParams<number>) => {
      const skip = cursor ?? 0
      const res = await fetch(
        `https://dummyjson.com/products/search?q=${encodeURIComponent(query)}&limit=10&skip=${skip}`,
        { signal },
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as {
        products: Array<{ id: number; title: string; stock?: number }>
        total: number
        skip: number
      }
      const items: FacetOption<string>[] = data.products.map((p) => ({
        value: String(p.id),
        label: p.title,
        count: p.stock,
      }))
      const nextSkip = data.skip + items.length
      return {
        items,
        nextCursor: nextSkip < data.total ? nextSkip : null,
        hasMore: nextSkip < data.total,
        totalCount: data.total,
      }
    },
    [],
  )

  const asyncFacet = useAsyncFacetItems({
    fetcher,
    enabled: open,
    debounceMs: 250,
    keepPreviousData: true,
  })

  return (
    <FacetedFilter
      title="Products"
      open={open}
      onOpenChange={setOpen}
      value={selected}
      onValueChange={setSelected}
      selectedOrder="pinned-unmatched"
      {...asyncFacet.filterProps}
    >
      <FacetedFilterTrigger />
      <FacetedFilterContent className="w-80">
        <FacetedFilterInput placeholder="Search products..." />
        <FacetedFilterStatus>
          {asyncFacet.isRefetching ? "Updating results..." : null}
        </FacetedFilterStatus>
        <FacetedFilterError>
          {(err) => (
            <div className="flex items-center justify-between gap-2">
              <span>{err instanceof Error ? err.message : "Load failed"}</span>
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
          <FacetedFilterLoadMore mode="load-more" />
        </FacetedFilterViewport>
        <FacetedFilterEmpty>
          {({ inputValue }) => `No products matching "${inputValue}".`}
        </FacetedFilterEmpty>
        <FacetedFilterFooter />
      </FacetedFilterContent>
    </FacetedFilter>
  )
}
```

### Recipe 6: `@tanstack/react-query` `useInfiniteQuery` Integration (`load-more` & `infinite`)

Because `FacetedFilter` is 100% state-agnostic, its pagination props wire 1-to-1 with TanStack Query's `useInfiniteQuery` and `mergeFacetPages` without installing any library inside `shadcn-extended`:

```tsx
"use client"

import { useMemo, useState } from "react"
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query"

import {
  FacetedFilter,
  FacetedFilterContent,
  FacetedFilterEmpty,
  FacetedFilterError,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterLoading,
  FacetedFilterRetry,
  FacetedFilterTrigger,
  FacetedFilterViewport,
  createFacetItems,
  mergeFacetPages,
  type FacetOption,
} from "@/components/ui/faceted-filter"

interface ApiPage {
  items: FacetOption<string>[]
  nextCursor: string | null
  totalCount: number
}

export function TanStackQueryFacetFilter({
  paginationMode = "load-more",
}: {
  paginationMode?: "load-more" | "infinite"
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<string[]>([])

  const infiniteQuery = useInfiniteQuery<ApiPage>({
    queryKey: ["facet-users", query],
    initialPageParam: null as string | null,
    enabled: open,
    placeholderData: keepPreviousData,
    queryFn: async ({ pageParam, signal }) => {
      const params = new URLSearchParams({ q: query })
      if (typeof pageParam === "string") params.set("cursor", pageParam)
      const res = await fetch(`/api/users?${params.toString()}`, { signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return (await res.json()) as ApiPage
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  })

  const items = useMemo(() => {
    const pages = infiniteQuery.data?.pages.map((p) => p.items) ?? []
    return createFacetItems(mergeFacetPages(pages))
  }, [infiniteQuery.data])

  const totalCount = infiniteQuery.data?.pages[0]?.totalCount
  const primaryError =
    infiniteQuery.isError && !infiniteQuery.data ? infiniteQuery.error : null
  const pageError = infiniteQuery.isFetchNextPageError
    ? infiniteQuery.error
    : null

  return (
    <FacetedFilter
      title="Assignees"
      open={open}
      onOpenChange={setOpen}
      items={items}
      filter={null}
      inputValue={query}
      onInputValueChange={(val) => setQuery(val)}
      value={selected}
      onValueChange={setSelected}
      isLoading={infiniteQuery.isFetching && !infiniteQuery.isFetchingNextPage}
      error={primaryError}
      onRetry={() => void infiniteQuery.refetch()}
      hasMore={infiniteQuery.hasNextPage}
      isLoadingMore={infiniteQuery.isFetchingNextPage}
      loadMoreError={pageError}
      onLoadMore={() => void infiniteQuery.fetchNextPage()}
      onRetryLoadMore={() => void infiniteQuery.fetchNextPage()}
      totalCount={totalCount}
      selectedOrder="pinned-unmatched"
    >
      <FacetedFilterTrigger />
      <FacetedFilterContent className="w-80">
        <FacetedFilterInput placeholder="Search assignees..." />
        <FacetedFilterError>
          <div className="flex items-center justify-between gap-2">
            <span>Could not load assignees.</span>
            <FacetedFilterRetry />
          </div>
        </FacetedFilterError>
        <FacetedFilterLoading>Loading assignees...</FacetedFilterLoading>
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
          {/* Switch between mode="load-more" (default) and mode="infinite" */}
          <FacetedFilterLoadMore mode={paginationMode} />
        </FacetedFilterViewport>
        <FacetedFilterEmpty>No matching assignees.</FacetedFilterEmpty>
      </FacetedFilterContent>
    </FacetedFilter>
  )
}
```

### Recipe 7: Large Lists (1,000–50,000+ Options) — `useVirtualFacetList` vs `@tanstack/react-virtual`

Lists up to ~300–500 items stay fast out of the box via `[content-visibility:auto]` (`virtualized={false}`). For 1,000 to 50,000+ flat or grouped items, enable `virtualized={true}` and connect `useFacetedFilterFilteredItems()` + `useFacetedFilterVirtualSync(...)` to either the zero-dependency `useVirtualFacetList` hook or `@tanstack/react-virtual`.

#### Option A: Zero-Dependency `useVirtualFacetList` (Flat & Grouped)

```tsx
"use client"

import type { CSSProperties } from "react"

import {
  FacetedFilter,
  FacetedFilterContent,
  FacetedFilterEmpty,
  FacetedFilterGroupLabel,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterTrigger,
  FacetedFilterViewport,
  createFacetItems,
  useFacetedFilter,
  useFacetedFilterFilteredItems,
  useFacetedFilterVirtualSync,
} from "@/components/ui/faceted-filter"
import { useVirtualFacetList } from "@/hooks/use-virtual-facet-list"

const LARGE_ITEMS = createFacetItems(
  Array.from({ length: 10_000 }, (_, i) => ({
    value: `item-${i}`,
    label: `Option ${String(i + 1).padStart(5, "0")}`,
    count: i % 10,
  })),
)

function ZeroDepVirtualBody() {
  const { state, meta } = useFacetedFilter()
  const filteredItems = useFacetedFilterFilteredItems()
  const itemHeight =
    state.surface === "drawer" || state.surface === "sheet" ? 44 : 32
  const virtual = useVirtualFacetList({
    items: filteredItems,
    getScrollElement: meta.getScrollElement,
    estimateItemHeight: itemHeight,
    estimateGroupHeight: 28,
    overscan: 6,
  })

  useFacetedFilterVirtualSync({ ...virtual, estimateItemHeight: itemHeight })

  return (
    <FacetedFilterViewport className="h-64">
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
          {virtual.virtualRows.map((entry) => (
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
              {entry.row.kind === "group" ? (
                <FacetedFilterGroupLabel>
                  {entry.row.label}
                </FacetedFilterGroupLabel>
              ) : (
                <FacetedFilterItem
                  value={entry.row.item.value}
                  index={entry.row.leafIndex}
                  count={entry.row.item.count}
                >
                  {entry.row.item.label}
                </FacetedFilterItem>
              )}
            </div>
          ))}
        </div>
      </FacetedFilterList>
    </FacetedFilterViewport>
  )
}

export function LargeZeroDepFacetFilter() {
  return (
    <FacetedFilter title="10k Options" items={LARGE_ITEMS} virtualized>
      <FacetedFilterTrigger />
      <FacetedFilterContent className="w-72">
        <FacetedFilterInput placeholder="Filter 10,000 options..." />
        <ZeroDepVirtualBody />
        <FacetedFilterEmpty>No matching options.</FacetedFilterEmpty>
      </FacetedFilterContent>
    </FacetedFilter>
  )
}
```

#### Option B: Drop-In `@tanstack/react-virtual` (`useVirtualizer`)

If your application already uses `@tanstack/react-virtual` (for dynamic variable-height measurement via `measureElement`), pass `flattenFacetVirtualRows(filteredItems)` into `useVirtualizer` and connect `useFacetedFilterVirtualSync` with the exact same contract:

```tsx
"use client"

import { useMemo, type CSSProperties } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"

import {
  FacetedFilterGroupLabel,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterViewport,
  flattenFacetVirtualRows,
  useFacetedFilter,
  useFacetedFilterFilteredItems,
  useFacetedFilterVirtualSync,
} from "@/components/ui/faceted-filter"

export function TanStackVirtualBody() {
  const { state, meta } = useFacetedFilter()
  const filteredItems = useFacetedFilterFilteredItems()
  const itemHeight =
    state.surface === "drawer" || state.surface === "sheet" ? 44 : 32
  const model = useMemo(
    () => flattenFacetVirtualRows(filteredItems),
    [filteredItems],
  )

  const virtualizer = useVirtualizer({
    count: model.rows.length,
    getScrollElement: meta.getScrollElement,
    estimateSize: (rowIndex) =>
      model.rows[rowIndex]?.kind === "group" ? 28 : itemHeight,
    overscan: 6,
  })

  const virtualItems = virtualizer.getVirtualItems()
  let lastRenderedLeafIndex = -1
  for (let i = virtualItems.length - 1; i >= 0; i -= 1) {
    const row = model.rows[virtualItems[i]!.index]
    if (row?.kind === "item") {
      lastRenderedLeafIndex = row.leafIndex
      break
    }
  }

  useFacetedFilterVirtualSync({
    model,
    lastRenderedLeafIndex,
    scrollToIndex: (leafIndex, align) => {
      const rowIndex = model.leafToRow[leafIndex]
      if (rowIndex !== undefined) {
        virtualizer.scrollToIndex(rowIndex, { align: align ?? "auto" })
      }
    },
    scrollToOffset: (offset) => virtualizer.scrollToOffset(offset),
  })

  return (
    <FacetedFilterViewport className="h-64">
      <FacetedFilterList className="block">
        <div
          role="presentation"
          className="relative w-full h-(--virtual-total-size)"
          style={
            {
              "--virtual-total-size": `${virtualizer.getTotalSize()}px`,
            } as CSSProperties
          }
        >
          {virtualItems.map((vItem) => {
            const row = model.rows[vItem.index]!
            return (
              <div
                key={row.key}
                role="presentation"
                className="absolute inset-x-0 top-0 h-(--virtual-row-size) translate-y-(--virtual-row-start) px-1"
                style={
                  {
                    "--virtual-row-size": `${vItem.size}px`,
                    "--virtual-row-start": `${vItem.start}px`,
                  } as CSSProperties
                }
              >
                {row.kind === "group" ? (
                  <FacetedFilterGroupLabel>{row.label}</FacetedFilterGroupLabel>
                ) : (
                  <FacetedFilterItem
                    value={row.item.value}
                    index={row.leafIndex}
                    count={row.item.count}
                  >
                    {row.item.label}
                  </FacetedFilterItem>
                )}
              </div>
            )
          })}
        </div>
      </FacetedFilterList>
    </FacetedFilterViewport>
  )
}
```

## 4. Keyboard Navigation & Accessibility Guarantees

- **2-step `Escape`**: First `Escape` clears a non-empty search input while keeping focus in the input and the overlay open; second `Escape` closes the `Popover` (and never clears selections inside `FacetedFilterInline`).
- **Searchless listbox & typeahead**: Omitting `FacetedFilterInput` sets `tabIndex={0}` on `FacetedFilterList` with `ArrowDown`, `ArrowUp`, `Home`, `End`, `Space`, `Enter`, and 500 ms `Intl.Collator` prefix typeahead (extending seamlessly to virtualized lists via `useFacetedFilterVirtualSync`).
- **Strictly outside `role="listbox"`**: `FacetedFilterSelectAll` (never hijacking `Cmd/Ctrl+A`), `FacetedFilterClear`, `FacetedFilterReset`, `FacetedFilterLoadMore`, `FacetedFilterError`, `FacetedFilterRetry`, `FacetedFilterLoading`, `FacetedFilterStatus`, and `FacetedFilterEmpty` all render outside `role="listbox"` to guarantee zero `axe-core` `aria-required-children` violations.
- **Virtualized & paginated ARIA**: Passing `index` on `FacetedFilterItem` automatically sets accurate `aria-posinset` and `aria-setsize` (`L` for complete virtual lists, `Math.max(L, totalCount + K)` when `totalCount` is known with `K` pinned out-of-window items, or `-1` when `hasMore` has unknown total).
- **Focus management**: Activating `FacetedFilterClear` or `FacetedFilterReset` when it disables itself moves focus synchronously to the search input or listbox (never `document.body`). Activating `FacetedFilterLoadMore` (`mode="load-more"`) via keyboard transfers focus/active index to the first newly appended option without stealing focus on pointer clicks.

## 5. Capability Isolation & Host Primitive Boundaries

- **Zero responsive coupling**: `faceted-filter` excludes `responsive-engine`, `use-responsive-surface`, `use-input-capability`, `responsive-overlay`, `responsive-popover`, `selection-commit`, `drawer`, `sheet`, `use-async-facet-items`, and `use-virtual-facet-list`.
- **Unmodified host primitives**: Wraps your host `@/components/ui/popover`, `@/components/ui/button`, `@/components/ui/badge`, `@/components/ui/input-group`, and `@/components/ui/separator` untouched while preserving stock `data-slot="popover-trigger"`, `data-slot="input-group-control"`, and `data-slot="badge"` attributes.

## 6. Choosing Between `FacetedFilter` and `ResponsiveFacetedFilter`

- Choose **`FacetedFilter` / `FacetedFilterInline`** when you want a lightweight Popover or always-visible embedded sidebar filter with immediate updates and zero responsive **Drawer**/**Sheet**/**Selection Commit** footprint.
- Choose **[ResponsiveFacetedFilter](./responsive-faceted-filter.md)** when the filter should adapt across **Popover**, **Drawer**, and **Sheet** by **Breakpoint**, buffer edits in a **Staged Draft**, or participate automatically in a `ResponsiveFilters` multi-facet hub. Both share the exact same `FacetedFilterCore` engine and interoperable sub-components.
