# ResponsiveFacetedFilter

100% state-agnostic single- or multi-select faceted filter adapting across **Popover** (**Native Surface**), **Drawer**, and **Sheet** by **Breakpoint** — built as a thin responsive adapter shell over standalone `FacetedFilter`'s unified `FacetedFilterCore` engine (`@base-ui/react/combobox`), inheriting `O(1)` `createFacetItems()` trigger badges, split-button quick clear, grouped collections, `SelectAll`, selection bounds, remote async search, large-list virtualization, and configurable pagination across standalone overlays and `ResponsiveFilters` hub surfaces.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`popover`, `drawer`, `sheet`, `badge`, `button`, `input-group`, `separator`) are resolved from your project's configured `base-*` style and never overwritten.
- Strictly capability-isolated: installing `responsive-faceted-filter` standalone never pulls `responsive-filters`, `responsive-action-sheet`, `responsive-command`, `use-async-facet-items`, or `use-virtual-facet-list`.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-faceted-filter
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-faceted-filter-demo
```

Optional zero-dependency hooks for remote async search or 1,000+ item virtualization:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/use-async-facet-items
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/use-virtual-facet-list
```

## Usage

```tsx
import { useState } from "react"
import {
  CheckCircle2Icon,
  CircleDashedIcon,
  CircleIcon,
  ClockIcon,
} from "lucide-react"

import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterDescription,
  ResponsiveFacetedFilterEmpty,
  ResponsiveFacetedFilterFooter,
  ResponsiveFacetedFilterHeader,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterItem,
  ResponsiveFacetedFilterList,
  ResponsiveFacetedFilterSelectAll,
  ResponsiveFacetedFilterTitle,
  ResponsiveFacetedFilterTrigger,
  ResponsiveFacetedFilterTriggerClear,
  ResponsiveFacetedFilterTriggerGroup,
  createFacetItems,
} from "@/components/ui/responsive-faceted-filter"

const STATUS_ITEMS = createFacetItems([
  { value: "backlog", label: "Backlog", count: 14, icon: <CircleDashedIcon /> },
  { value: "todo", label: "Todo", count: 9, icon: <CircleIcon /> },
  { value: "in-progress", label: "In Progress", count: 6, icon: <ClockIcon /> },
  { value: "done", label: "Done", count: 23, icon: <CheckCircle2Icon /> },
])

export function Example() {
  const [statuses, setStatuses] = useState<string[]>(["todo"])

  return (
    <ResponsiveFacetedFilter
      title="Status"
      items={STATUS_ITEMS}
      value={statuses}
      onValueChange={setStatuses}
      resetValue={["todo"]}
      maxSelection={3}
      selectedOrder="pinned-on-open"
      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
    >
      <ResponsiveFacetedFilterTriggerGroup>
        <ResponsiveFacetedFilterTrigger maxBadges={2} />
        <ResponsiveFacetedFilterTriggerClear aria-label="Clear Status" />
      </ResponsiveFacetedFilterTriggerGroup>
      <ResponsiveFacetedFilterContent>
        <ResponsiveFacetedFilterHeader>
          <ResponsiveFacetedFilterTitle>
            Filter by status
          </ResponsiveFacetedFilterTitle>
          <ResponsiveFacetedFilterDescription>
            Select up to 3 workflow statuses.
          </ResponsiveFacetedFilterDescription>
        </ResponsiveFacetedFilterHeader>
        <ResponsiveFacetedFilterInput placeholder="Filter status..." />
        <ResponsiveFacetedFilterSelectAll />
        <ResponsiveFacetedFilterList>
          {(item) => (
            <ResponsiveFacetedFilterItem
              key={item.value}
              value={item.value}
              icon={item.icon}
              count={item.count}
            >
              {item.label}
            </ResponsiveFacetedFilterItem>
          )}
        </ResponsiveFacetedFilterList>
        <ResponsiveFacetedFilterEmpty>
          No matching statuses.
        </ResponsiveFacetedFilterEmpty>
        <ResponsiveFacetedFilterFooter />
      </ResponsiveFacetedFilterContent>
    </ResponsiveFacetedFilter>
  )
}
```

## DRY Composition Over `FacetedFilterCore` & Sub-Module Interoperability

`ResponsiveFacetedFilter` delegates 100% of Combobox filtering, grouping, bounds enforcement, out-of-window label persistence, searchless typeahead, async status handling, virtualization sync, and pagination to standalone `FacetedFilterCore` (see [FacetedFilter](./faceted-filter.md)) and directly aliases/re-exports every shared sub-module:

- **Full `FacetedFilter*` interoperability**: You can mix or mount `FacetedFilter*` sub-components (`FacetedFilterItem`, `FacetedFilterGroup`, `FacetedFilterViewport`, `FacetedFilterLoadMore`, `FacetedFilterSelectAll`, `FacetedFilterError`, `FacetedFilterRetry`, `FacetedFilterTriggerGroup`, `FacetedFilterTriggerClear`, etc.) directly inside `<ResponsiveFacetedFilter>` without wrapper duplication, making switching between standalone and responsive facets a root-only swap.
- **Canonical `data-slot` convention**:
  - Shared body, trigger, async, pagination, and footer parts emit canonical `data-slot="faceted-filter-*"` (`list`, `item`, `group`, `group-label`, `collection`, `separator`, `empty`, `loading`, `status`, `error`, `retry`, `select-all`, `viewport`, `load-more`, `footer`, `clear`, `reset`, `input-wrapper`, `trigger-group`, `trigger-clear`, `trigger-badges`).
  - Responsive-only overlay shells emit `data-slot="responsive-faceted-filter-*"` (`frame`, `footer`, `apply`, `cancel`).
  - Preserved host primitive slots: `data-slot="popover-content"` / `data-slot="drawer-popup"` / `data-slot="sheet-content"` (`data-faceted-filter-part="content"`), `data-slot="popover-trigger"` (`data-faceted-filter-part="trigger"`), `data-slot="input-group-control"` (`data-faceted-filter-part="input"`), and `data-slot="badge"` (`data-faceted-filter-part="count-mobile"`).

## The `responsive` Prop, Custom `<TBreakpoint>` & Resolution Cascade

`ResponsiveFacetedFilter<TItem, TBreakpoint = Breakpoint>` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"popover" | "drawer" | "sheet"` (including custom `<ResponsiveProvider<TBreakpoint>>` breakpoint maps without type casts):

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"popover"` **Native Surface** at `md` and above.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Switching **Surface** without an explicit `edge` resets to that **Surface**'s default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).

## Surface, Selection Commit, Clear/Reset/Cancel & Hub Constraint Aggregation

- **Selection Commit defaults & Clear/Reset/Cancel (ADR-0005)**: defaults to `{ native: "immediate", drawer: "staged", sheet: "staged" }` for both `selectionMode="multiple"` (default) and `selectionMode="single"`. `closeOnSelect` applies only on immediate single-mode Popover and is ignored in **Staged Draft** mode. Trigger badges always read `committedValues` so page chips never flicker before `Apply`.
  - **Clear** (`ResponsiveFacetedFilterClear`) empties the selection without closing and disables when empty or when `minSelection > 0`.
  - **Reset** (`ResponsiveFacetedFilterReset`) restores `resetValue ?? defaultValue ?? emptyValue` without closing in **both** `"immediate"` and `"staged"` modes whenever the reset baseline is valid and differs from the active value.
  - **Cancel** (`ResponsiveFacetedFilterCancel`) discards the active **Staged Draft** back to `committedValue` and closes (while programmatic `actions.discard()` discards without closing). `onCancel` is discriminated by `selectionMode`: `(draft: string[], details?) => void` for `"multiple"` (returning a fresh mutable array, never an internal frozen sentinel) and `(draft: string | null, details?) => void` for `"single"`. Under controlled `open={true}`, ignored dismissal attempts preserve both the **Staged Draft** and search query without firing `onCancel`, while an external `open: true -> false` transition silently discards the draft.
- **Bounds (`minSelection` / `maxSelection`) in Staged Draft & `ResponsiveFilters` Hub**:
  - In **Staged Draft** mode, `Apply` and `dismissPolicy="commit"` are gated by `canCommit` until the draft satisfies `minSelection` / `maxSelection`, preventing exact-count (`min === max`) deadlocks.
  - When placed inside `<ResponsiveFilters>` with a `name` key, `ResponsiveFacetedFilter` automatically subscribes via `useResponsiveFilterSlice`, registers its `{ isValid, canClearEmpty }` slice constraints via `registerSliceConstraint` so hub-level `canCommit`, `canClear`, and `HubFacetShell`'s facet `canClear` respect every facet's bounds, and resolves hub summaries through the full 5-step `O(1)` label persistence chain (`collection` → `selectedOptions` → cache → `resolveOption` → `formatSelectedLabel`).
  - `resetInputOnClose` defers query clearing until `onOpenChangeComplete(false)` on **Drawer** and **Sheet** (preventing list flicker during exit animations) and clears immediately on **Popover** or hub facet switches without triggering post-close fetches.
- **Composable chrome & close-button clearance**: `ResponsiveFacetedFilterContent` inherits harmonized `showCloseButton?: ResponsiveShowCloseButton<"drawer" | "sheet">` (defaulting to `true` on **Sheet** and `false` on **Drawer**), `closeIcon`, `innerClassName`, and logical RTL close alignment from `ResponsivePopoverContent`. When the close button is visible on **Sheet** or opt-in **Drawer** (`{ drawer: true }`), `ResponsiveFacetedFilterHeader` stamps `data-has-close=""` and applies single-utility `pe-12` logical inline-end padding so consumer `className="pe-*"` overrides win via `cn()` in both LTR and `dir="rtl"`. `ResponsiveFacetedFilterTitle` synchronizes element-form and function-form custom `render` `id`s via `useSyncedRenderElementId` (`@/lib/react-utils`) to keep `aria-labelledby` wired across **Popover**, **Drawer**, and **Sheet**. Static header, title, description, and custom footer sub-components subscribe only to stable metadata so typing, toggling, and live-region announcements never re-render them.
- **Hub close routing**: Inside an adapted **Drawer** or **Sheet** `<ResponsiveFilters>` hub, facet-scoped close actions (`actions.close()` and immediate single-select `closeOnSelect`) route to `hubActions.closeFacet()` to return cleanly to the hub root without dismissing the enclosing hub.

## Mobile Drawer Large-List Virtualization & Pagination Compatibility

`ResponsiveFacetedFilter` inherits the full async (`filter={null}`, `isLoading`, `error`, `onRetry`, `selectedOptions`, `resolveOption`, `formatSelectedLabel`, `selectedOrder`), virtualization (`virtualized`, `onItemHighlighted`, `useFacetedFilterFilteredItems`, `useFacetedFilterVirtualSync`), and pagination (`hasMore`, `isLoadingMore`, `loadMoreError`, `onLoadMore`, `onRetryLoadMore`, `totalCount`, `FacetedFilterViewport`, `FacetedFilterLoadMore`) contracts from `FacetedFilter`:

- Inside **Drawer** and **Sheet**, `<ResponsiveFacetedFilterViewport>` (or `<FacetedFilterViewport>`) automatically renders `ResponsivePickerScrollBody` (`data-responsive-overlay-body=""`) as the **single Zone 2 scroll container** wired to `meta.getScrollElement()`, so `<ResponsiveFacetedFilterList>` never creates a nested scroll container.
- Swipe-to-dismiss gestures in a bottom **Drawer** remain intact at `scrollTop === 0` while scrolling 1,000+ virtualized or paginated items freely when `scrollTop > 0`, with Zone 3 `ResponsiveFacetedFilterFooter` (`SelectionCommitFooter`) pinned cleanly at the bottom.
- See [FacetedFilter Recipes 5–7](./faceted-filter.md#3-copy-paste-recipes) for copy-paste `useAsyncFacetItems`, `@tanstack/react-query` `useInfiniteQuery`, `useVirtualFacetList`, and `@tanstack/react-virtual` setups — every recipe works identically inside `<ResponsiveFacetedFilter>`.

## Composable Parts, Hooks & Helpers

Exports `ResponsiveFacetedFilter`, `ResponsiveFacetedFilterTrigger`, `ResponsiveFacetedFilterTriggerGroup`, `ResponsiveFacetedFilterTriggerClear`, `ResponsiveFacetedFilterTriggerBadges`, `ResponsiveFacetedFilterContent` (inheriting harmonized `showCloseButton?: ResponsiveShowCloseButton<"drawer" | "sheet">` defaulting to `true` on `"sheet"` and `false` on `"drawer"`, `closeIcon`, `innerClassName`, and logical RTL close alignment from `ResponsivePopoverContent`), `ResponsiveFacetedFilterHeader`, `ResponsiveFacetedFilterTitle`, `ResponsiveFacetedFilterDescription`, `ResponsiveFacetedFilterInput`, `ResponsiveFacetedFilterSelectAll`, `ResponsiveFacetedFilterViewport`, `ResponsiveFacetedFilterList`, `ResponsiveFacetedFilterItem`, `ResponsiveFacetedFilterGroup`, `ResponsiveFacetedFilterGroupLabel`, `ResponsiveFacetedFilterCollection`, `ResponsiveFacetedFilterSeparator`, `ResponsiveFacetedFilterEmpty`, `ResponsiveFacetedFilterLoading`, `ResponsiveFacetedFilterStatus`, `ResponsiveFacetedFilterError`, `ResponsiveFacetedFilterRetry`, `ResponsiveFacetedFilterLoadMore`, `ResponsiveFacetedFilterFooter`, `ResponsiveFacetedFilterApply`, `ResponsiveFacetedFilterClear`, `ResponsiveFacetedFilterReset`, `ResponsiveFacetedFilterCancel`, `ResponsiveFacetedFilterClose`, hooks (`useFacetedFilter`, `useFacetedFilterFilteredItems`, `useFacetedFilterVirtualSync`), and `facet-items` helpers (`createFacetItems`, `groupFacetOptions`, `isFacetItemCollection`, `isGroupedFacetItems`, `mergeFacetPages`, `flattenFacetVirtualRows`).

## Base UI Quick Start Peer CSS & Mobile Drawer Hygiene

Base UI recommends adding the following peer CSS rules in your application's global stylesheet for reliable iOS Safari stacking and Drawer transitions:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

When standalone and resolved to `"drawer"`, `ResponsiveFacetedFilter` inherits Tier 1 `ResponsivePopover`'s unconditional 4-edge `<Drawer.VirtualKeyboardProvider>` shell while the outer overlay shell automatically neutralizes its bottom inset via CSS `:has([data-responsive-picker-frame])` so `ResponsivePickerFrame` is the single owner of bottom safe-area and `--drawer-keyboard-inset` clearance (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on `edge === "bottom"`, `env(safe-area-inset-bottom, 0px)` on full-height lateral edges) around the pinned `16px` search input, scrollable list/viewport, and sticky footer. On **Sheet**, outer `ResponsivePopoverContent` bottom inset is likewise neutralized automatically so `ResponsivePickerFrame` enforces `max-h-dvh overflow-hidden` and `env(safe-area-inset-bottom, 0px)` once.

## Capability Isolation & Inherited Host Primitive Boundaries

- **Strict capability isolation**: `responsive-faceted-filter` excludes `responsive-filters`, `responsive-action-sheet`, `responsive-command`, `use-async-facet-items`, and `use-virtual-facet-list` across its full transitive dependency graph (while inheriting Tier 1 `responsive-popover`, including `use-input-capability` for pointer-aware **Popover** behavior).
- **Unmodified host wrapping**: wraps your project's host primitive files (`@/components/ui/popover`, `@/components/ui/drawer`, `@/components/ui/sheet`, `@/components/ui/badge`, `@/components/ui/button`, `@/components/ui/input-group`, `@/components/ui/separator`) untouched.
- **State-agnostic**: zero coupling to TanStack Table, TanStack Query, TanStack Virtual, or URL routers; wire `value` and `onValueChange` to React state, URL search params, or table column filters as needed.
