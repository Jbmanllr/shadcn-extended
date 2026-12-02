# FacetedFilter & FacetedFilterInline

Standalone, 100% state-agnostic non-responsive faceted filter built directly on `@base-ui/react/combobox` (`<Combobox.Root multiple inline open>`) and unmodified host `shadcn/ui` **Base UI** primitives. Provides both `<FacetedFilter>` (wrapping host `Popover`) and `<FacetedFilterInline>` (always-visible embedded panel with zero overlay wrapper).

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitive files (`badge`, `button`, `input-group`, `popover`, `separator`) are resolved from your project's configured `base-*` style and never overwritten.
- Strictly capability-isolated: installing `faceted-filter` never pulls in responsive engines, **Drawer**, **Sheet**, `ResponsivePopover`, `SelectionCommit`, `ResponsiveFilters`, opt-in async/virtual hooks, or third-party data/virtualization libraries (`@tanstack/*`, `swr`).

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/faceted-filter
```

## Usage

### Popover FacetedFilter with Split-Button Clear, SelectAll & Bounds

```tsx
import { useState } from "react"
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
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  createFacetItems,
} from "@/components/ui/faceted-filter"

const STATUS_ITEMS = createFacetItems([
  { value: "backlog", label: "Backlog", count: 0 },
  { value: "todo", label: "Todo", count: 8 },
  { value: "in-progress", label: "In Progress", count: 5 },
  { value: "done", label: "Done", count: 21 },
])

export function StatusFilter() {
  const [statuses, setStatuses] = useState<string[]>(["todo"])

  return (
    <FacetedFilter
      title="Status"
      items={STATUS_ITEMS}
      value={statuses}
      onValueChange={setStatuses}
      maxSelection={3}
    >
      <FacetedFilterTriggerGroup>
        <FacetedFilterTrigger maxBadges={2} />
        <FacetedFilterTriggerClear />
      </FacetedFilterTriggerGroup>
      <FacetedFilterContent>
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
  )
}
```

### Embedded `FacetedFilterInline`

```tsx
import {
  FacetedFilterDescription,
  FacetedFilterFooter,
  FacetedFilterHeader,
  FacetedFilterInline,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterTitle,
  createFacetItems,
} from "@/components/ui/faceted-filter"

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
])

export function SidebarPriorityFilter() {
  return (
    <FacetedFilterInline
      title="Priority"
      selectionMode="single"
      minSelection={1}
      defaultValue="medium"
      items={PRIORITY_ITEMS}
    >
      <FacetedFilterHeader>
        <FacetedFilterTitle>Priority</FacetedFilterTitle>
        <FacetedFilterDescription>
          Choose one priority level.
        </FacetedFilterDescription>
      </FacetedFilterHeader>
      <FacetedFilterList>
        {(item) => (
          <FacetedFilterItem key={item.value} value={item.value}>
            {item.label}
          </FacetedFilterItem>
        )}
      </FacetedFilterList>
      <FacetedFilterFooter />
    </FacetedFilterInline>
  )
}
```

## Capabilities

- **Triggers & Split-Button Clearing**: `O(1)` badge resolution via `createFacetItems()`, `< lg` compact count badge with `aria-hidden` number + `sr-only` localized count, `FacetedFilterTriggerBadges` + `useFacetedFilter()` + Base UI `render`/`nativeButton` custom triggers, and sibling `FacetedFilterTriggerGroup` + `FacetedFilterTriggerClear` with zero nested interactive controls.
- **Groups & Ordering**: Data-driven `FacetGroup` collections with empty-group auto-hiding, `FacetedFilterSeparator` (`role="presentation"`), `groupFacetOptions()`, and `selectedOrder` (`"natural"`, `"pinned-on-open"`, `"pinned-unmatched"`).
- **Discriminated Modes & Bounds**: Compile-time discriminated `selectionMode="multiple"` vs `selectionMode="single"`, declarative `minSelection` / `maxSelection` with keyboard-navigable `aria-disabled="true"` + `data-selection-locked="min" | "max"`, atomic `1 -> 1` single replacement, exact-count deadlock prevention, polite `aria-live` bound announcements, **Clear** vs **Reset** with synchronous focus return, and tri-state `FacetedFilterSelectAll`.
- **Keyboard & Controlled Async**: 2-step `Escape` (clears non-empty search query before closing overlay), searchless listbox navigation (`tabIndex={0}`) with 500 ms `Intl.Collator` prefix typeahead, and pure controlled async search (`filter={null}`, `inputValue`, `onInputValueChange`, `isLoading`, `error`, `onRetry`, `FacetedFilterError`, `FacetedFilterRetry`, guarded `FacetedFilterEmpty`, and 5-step `O(1)` out-of-window label persistence).
