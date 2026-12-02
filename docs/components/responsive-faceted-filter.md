# ResponsiveFacetedFilter

100% state-agnostic single- or multi-select faceted filter adapting across **Popover** (**Native Surface**), **Drawer**, and **Sheet** by **Breakpoint** — built on `@base-ui/react/combobox` (`multiple inline open`), `O(1)` `Map`/`Set` badge rendering via `createFacetItems()`, **Selection Commit** / **Staged Draft**, and dual-mode support (standalone or automatically aggregated inside `ResponsiveFilters`).

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`popover`, `drawer`, `sheet`, `badge`, `button`, `input-group`, `separator`) are resolved from your project's configured `base-*` style and never overwritten.
- Strictly capability-isolated: installing `responsive-faceted-filter` standalone never pulls `responsive-filters`, `responsive-action-sheet`, or `responsive-command`.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-faceted-filter
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-faceted-filter-demo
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
  ResponsiveFacetedFilterTitle,
  ResponsiveFacetedFilterTrigger,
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
      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
    >
      <ResponsiveFacetedFilterTrigger />
      <ResponsiveFacetedFilterContent>
        <ResponsiveFacetedFilterHeader>
          <ResponsiveFacetedFilterTitle>
            Filter by status
          </ResponsiveFacetedFilterTitle>
          <ResponsiveFacetedFilterDescription>
            Select one or more workflow statuses.
          </ResponsiveFacetedFilterDescription>
        </ResponsiveFacetedFilterHeader>
        <ResponsiveFacetedFilterInput placeholder="Filter status..." />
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

## The `responsive` Prop & Resolution Cascade

`responsive` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"popover" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"popover"` **Native Surface** at `md` and above.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Switching **Surface** without an explicit `edge` resets to that **Surface**'s default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).

## Surface, Selection Commit & Dual-Mode Hub Composition

- **Standalone vs hub-aggregated (zero mode booleans)**: `ResponsiveFacetedFilter` reads the enclosing `ResponsiveFiltersProvider` store via `useOptionalResponsiveFilterSlice` and `useOptionalResponsiveFiltersSelector` (zero `O(N)` sibling re-renders). Standalone, it owns `useSelectionCommit` and composes Tier 1 `ResponsivePopover`. When placed inside `<ResponsiveFilters>` with a `name` key, it automatically subscribes to its slice inside the hub's atomic **Staged Draft** — locking to `"popover"` on `"bar"` and delegating to the hub's nested **Drawer** or single-portal **Sheet** drill-down on adapted **Surfaces** with zero duplicated JSX.
- **Selection Commit defaults & Clear/Reset/Cancel (ADR-0005)**: defaults to `{ native: "immediate", drawer: "staged", sheet: "staged" }` for both `selectionMode="multiple"` (default) and `selectionMode="single"`. Page `ResponsiveFacetedFilterTrigger` badges always read `committedValue` in staged mode so trigger chips never flicker before `Apply`. **Clear** empties selection when `canClear` allows; **Reset** restores `resetValue ?? defaultValue ?? emptyValue` in both `"immediate"` and `"staged"` modes without closing; **Cancel** discards the **Staged Draft** and closes (while `actions.discard()` discards without closing).
- **`O(1)` indexing, searchless facets & async ergonomics**: `createFacetItems()` pre-indexes options into `Map`s once in `O(n)` for `O(1)` trigger badges and counts. Omit `ResponsiveFacetedFilterInput` cleanly on short 3–5 option facets (focus falls back to the listbox/popup via `createTouchSafeInitialFocus`), or combine `filter={null}`, `ResponsiveFacetedFilterLoading`, `ResponsiveFacetedFilterStatus`, and `ResponsiveFacetedFilterEmpty` for async server-filtered facets.

## Composable Parts & Helpers

Exports `ResponsiveFacetedFilter`, `ResponsiveFacetedFilterTrigger`, `ResponsiveFacetedFilterContent`, `ResponsiveFacetedFilterHeader`, `ResponsiveFacetedFilterTitle`, `ResponsiveFacetedFilterDescription`, `ResponsiveFacetedFilterInput`, `ResponsiveFacetedFilterList`, `ResponsiveFacetedFilterItem`, `ResponsiveFacetedFilterGroup`, `ResponsiveFacetedFilterGroupLabel`, `ResponsiveFacetedFilterSeparator`, `ResponsiveFacetedFilterEmpty`, `ResponsiveFacetedFilterLoading`, `ResponsiveFacetedFilterStatus`, `ResponsiveFacetedFilterFooter`, `ResponsiveFacetedFilterApply`, `ResponsiveFacetedFilterClear`, `ResponsiveFacetedFilterReset`, `ResponsiveFacetedFilterCancel`, `ResponsiveFacetedFilterClose`, and `createFacetItems`.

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

When standalone and resolved to `"drawer"`, `ResponsiveFacetedFilter` inherits Tier 1 `ResponsivePopover`'s unconditional 4-edge `<Drawer.VirtualKeyboardProvider>` shell while passing `innerClassName="data-[edge=bottom]:pb-0"` to `ResponsivePopoverContent` so `ResponsivePickerFrame` is the single owner of bottom safe-area and `--drawer-keyboard-inset` clearance (pinned `16px` search input, scrollable list, sticky footer clearing `max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on `edge === "bottom"`). On bottom **Sheet**, outer `ResponsivePopoverContent` bottom padding is likewise neutralized so `ResponsivePickerFrame` enforces `max-h-dvh overflow-hidden` and `env(safe-area-inset-bottom, 0px)` once.

## Capability Isolation & Inherited Host Primitive Boundaries

- **Strict capability isolation**: `responsive-faceted-filter` excludes `responsive-filters`, `responsive-action-sheet`, and `responsive-command` across its full transitive dependency graph.
- **Unmodified host wrapping**: wraps your project's host primitive files (`@/components/ui/popover`, `@/components/ui/drawer`, `@/components/ui/sheet`, `@/components/ui/badge`, `@/components/ui/button`, `@/components/ui/input-group`, `@/components/ui/separator`) untouched.
- **State-agnostic**: zero coupling to TanStack Table or URL routers; wire `value` and `onValueChange` to React state, URL search params, or table column filters as needed.
