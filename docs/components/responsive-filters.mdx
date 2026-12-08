# ResponsiveFilters

100% state-agnostic multi-facet SaaS filter hub adapting across an inline **Bar** (**Native Surface**), nested Base UI **Drawers**, and single-portal **Sheet** drill-down (**ADR-0005** & **ADR-0006**), lifting combined filter state into one atomic **Staged Draft** while composing `ResponsiveFacetedFilter`, custom `<ResponsiveFiltersItem>` slices, and optional embedded `<ResponsiveCommand>` facet search.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`drawer`, `sheet`, `badge`, `button`, `separator`) are resolved from your project's configured `base-*` style and never overwritten.
- `responsive-command` is strictly optional consumer composition and is not bundled as a dependency of `responsive-filters`.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-filters
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-filters-demo
```

## Usage

```tsx
import { useState } from "react"

import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterEmpty,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterItem,
  ResponsiveFacetedFilterList,
  ResponsiveFacetedFilterTrigger,
  createFacetItems,
} from "@/components/ui/responsive-faceted-filter"
import {
  ResponsiveFilters,
  ResponsiveFiltersApply,
  ResponsiveFiltersCancel,
  ResponsiveFiltersClear,
  ResponsiveFiltersContent,
  ResponsiveFiltersCount,
  ResponsiveFiltersDescription,
  ResponsiveFiltersFooter,
  ResponsiveFiltersHeader,
  ResponsiveFiltersList,
  ResponsiveFiltersReset,
  ResponsiveFiltersTitle,
  ResponsiveFiltersTrigger,
} from "@/components/ui/responsive-filters"

interface IssueFilters extends Record<string, unknown> {
  readonly status: string[]
  readonly priority: string | null
}

const EMPTY_FILTERS: IssueFilters = { status: [], priority: null }
const STATUS_ITEMS = createFacetItems([
  { value: "todo", label: "Todo", count: 9 },
  { value: "in-progress", label: "In Progress", count: 6 },
  { value: "done", label: "Done", count: 23 },
])
const PRIORITY_ITEMS = createFacetItems([
  { value: "high", label: "High", count: 7 },
  { value: "urgent", label: "Urgent", count: 2 },
])

export function Example() {
  const [filters, setFilters] = useState<IssueFilters>({
    status: ["todo"],
    priority: "high",
  })

  return (
    <ResponsiveFilters<IssueFilters>
      value={filters}
      emptyValue={EMPTY_FILTERS}
      onValueChange={setFilters}
      responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
    >
      <ResponsiveFiltersTrigger />
      <ResponsiveFiltersContent>
        <ResponsiveFiltersHeader>
          <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
          <ResponsiveFiltersDescription>
            Refine issues across status and priority.
          </ResponsiveFiltersDescription>
        </ResponsiveFiltersHeader>
        <ResponsiveFiltersList>
          <ResponsiveFacetedFilter
            name="status"
            title="Status"
            items={STATUS_ITEMS}
          >
            <ResponsiveFacetedFilterTrigger />
            <ResponsiveFacetedFilterContent>
              <ResponsiveFacetedFilterInput placeholder="Filter status..." />
              <ResponsiveFacetedFilterList>
                {(item) => (
                  <ResponsiveFacetedFilterItem
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </ResponsiveFacetedFilterItem>
                )}
              </ResponsiveFacetedFilterList>
              <ResponsiveFacetedFilterEmpty>
                No statuses.
              </ResponsiveFacetedFilterEmpty>
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
          <ResponsiveFacetedFilter
            name="priority"
            title="Priority"
            selectionMode="single"
            items={PRIORITY_ITEMS}
          >
            <ResponsiveFacetedFilterTrigger />
            <ResponsiveFacetedFilterContent>
              <ResponsiveFacetedFilterList>
                {(item) => (
                  <ResponsiveFacetedFilterItem
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </ResponsiveFacetedFilterItem>
                )}
              </ResponsiveFacetedFilterList>
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
        </ResponsiveFiltersList>
        <ResponsiveFiltersFooter>
          <ResponsiveFiltersClear />
          <ResponsiveFiltersReset />
          <ResponsiveFiltersCancel />
          <ResponsiveFiltersApply>
            <span>Apply</span>
            <ResponsiveFiltersCount scope="draft" />
          </ResponsiveFiltersApply>
        </ResponsiveFiltersFooter>
      </ResponsiveFiltersContent>
    </ResponsiveFilters>
  )
}
```

### Optional `<ResponsiveCommand>` Facet Quick-Jump Composition

Consumers who also install `responsive-command` can embed `<ResponsiveCommand>` inside `<ResponsiveFiltersContent>` and call `useResponsiveFilters().actions.openFacet(name)` from `ResponsiveCommandItem`'s `onSelect` handler to jump straight into a facet sub-panel on **Drawer** or **Sheet**:

```tsx
const { actions } = useResponsiveFilters()
// Inside <ResponsiveCommand>:
<ResponsiveCommandItem value="status" onSelect={() => actions.openFacet("status")}>
  Jump to Status
</ResponsiveCommandItem>
```

## The `responsive` Prop & Resolution Cascade

`responsive` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"bar" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the inline `"bar"` **Native Surface** at `md` and above.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Switching **Surface** without an explicit `edge` resets to that **Surface**'s default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).

## Surface, Edge Direction, Nested Navigation & Atomic Staging

- **Atomic hub Staged Draft, Clear/Reset/Discard & Slice Constraints (ADR-0005)**: defaults `commitMode` to `{ native: "immediate", drawer: "staged", sheet: "staged" }` and `dismissPolicy` to `"discard"`. Page triggers (`ResponsiveFiltersTrigger` and `ResponsiveFiltersCount` default `scope="committed"`) display committed counts until `Apply` fires `onValueChange` once; in-hub facet rows and `<ResponsiveFiltersCount scope="draft" />` show live draft counts. **Clear** (`clearAll` / `clearFilter`) empties selection when `canClear` allows; **Reset** (`resetAll` / `resetFilter`) restores `resetValue ?? defaultValue ?? emptyValue` (exposed via `state.resetValue` and `meta.resetFilters`) in both `"immediate"` and `"staged"` modes without closing; **Cancel** discards the **Staged Draft** and closes; and `discardAll()` / `discardFilter(name)` discard the **Staged Draft** without closing. Facets can register `{ isValid, canClearEmpty }` bounds via `actions.registerSliceConstraint(name, constraint)` so hub-level `canCommit`, `canClear`, and `HubFacetShell` facet clearing automatically honor every registered slice's constraints.
- **Surface-native mobile facet navigation (zero `motion/react`)**:
  - **Drawer**: tapping a facet row (or calling `openFacet(name)`) opens a React-tree-nested host `<Drawer>` inheriting the parent's **Edge Direction**, resolved `modal` setting (`false | true | "trap-focus"`), and `drawerProps.disablePointerDismissal` lock (`--nested-drawers`, `--stack-scale`, `isTopmost` isolation, per-facet `VirtualKeyboardProvider`, `>= 44px` Back header, `DrawerTitle` `aria-labelledby`, and facet-local `Clear` / `Done`).
  - **Sheet**: tapping a facet row (or calling `openFacet(name)`) drills down inside the single `<SheetContent>` portal via Tier 1 `DrilldownProvider` (`responsive-drilldown`) (zero double backdrops), intercepting `Escape` / `close-watcher` via `details.cancel()` to pop one level and restore focus to the facet row without losing edits.
  - **Controlled `open` & programmatic `openFacet(name)`**: calling `actions.openFacet(name)` while a controlled hub is closed routes through `onOpenChange(true, details)` (`reason: "imperative-action"`), allowing controlled parents to open directly to the requested facet or veto via `details.cancel()`. Ignored controlled dismissal attempts (`open={true}`) preserve both `activeFacet` and the **Staged Draft** without firing `onActiveFacetChange(null)` or `onCancel`, while an external `open: true -> false` transition clears `activeFacet` synchronously during render, notifies `onActiveFacetChange(null)` once post-commit, and discards the draft silently so re-opening returns to the hub root.
- **Modality (`modal`)**: accepts `ResponsiveModalProp<"drawer" | "sheet">` (`boolean | "trap-focus"` or a `"drawer" | "sheet"` map) and forces the inline `"bar"` **Native Surface** non-modal at runtime.
- **Live Breakpoint resize safety**: active facet state is keyed by `{ surface, facetId }` during render (zero `useEffect`). Swapping `"drawer" ↔ "sheet"` resets the open sub-panel while preserving the hub's open state and **Staged Draft**; resizing from a dirty mobile hub to `"bar"` latches `"staged"` and renders `ResponsiveFiltersFooter` inline in the bar so edits are never lost or silently committed.
- **Custom facets (`ResponsiveFiltersItem` & `useResponsiveFilterSlice`)**: `ResponsiveFilters` mounts `ResponsiveFiltersProvider` backed by `createResponsiveFiltersStore` so slice hooks (`useResponsiveFilterSlice`, `useResponsiveFiltersSelector`) re-render only the mutated slice (while `ResponsiveFiltersContext` serves `useResponsiveFilters()`). Embed custom controls such as `ResponsiveDateRangePicker` or sliders via `<ResponsiveFiltersItem name title>` and `useResponsiveFilterSlice<TFilters, K>(name)` to share the hub's atomic **Staged Draft** and mobile drill-down.

## Composable Parts & Hooks

Exports `ResponsiveFilters`, `ResponsiveFiltersTrigger` (stamping `data-filters-part="trigger"` and supporting Base UI custom `render`, `nativeButton`, and `disabled` without wrapping custom non-button elements in `<Button type="button">`), `ResponsiveFiltersCount`, `ResponsiveFiltersContent` (accepting `showCloseButton?: ResponsiveShowCloseButton<"drawer" | "sheet">` defaulting to `true` on `"sheet"` and `false` on `"drawer"`, `closeIcon`, and `innerClassName` forwarded on **Drawer** and **Sheet** and ignored on `"bar"`, with logical inline-end RTL close positioning and symmetric `pe-12` clearance on `ResponsiveFiltersHeader` across **Sheet** and opt-in **Drawer**), `ResponsiveFiltersHeader`, `ResponsiveFiltersTitle`, `ResponsiveFiltersDescription`, `ResponsiveFiltersClose`, `ResponsiveFiltersList`, `ResponsiveFiltersItem`, `ResponsiveFiltersSeparator`, `ResponsiveFiltersFooter`, `ResponsiveFiltersApply`, `ResponsiveFiltersClear`, `ResponsiveFiltersReset`, `ResponsiveFiltersCancel`, plus `useResponsiveFilters`, `useResponsiveFilterSlice`, `createFacetItems`, `groupFacetOptions`, `areFilterRecordsEqual`, `countActiveFilters`, and `countFilterSlice`.

## Base UI Quick Start Peer CSS & Mobile Drawer Hygiene

Base UI recommends adding the following peer CSS rules in your application's global stylesheet for reliable iOS Safari stacking and nested Drawer transitions:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

When resolved to `"drawer"`, both the root hub and nested facet Drawers unconditionally wrap host `<DrawerContent>` in `<Drawer.VirtualKeyboardProvider>` across all four **Edge Directions** with `ResponsivePickerFrame` scrolling and CSS-gated bottom clearance (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on `edge === "bottom"`). On **Sheet**, `ResponsivePickerFrame` enforces `max-h-dvh overflow-hidden` and `env(safe-area-inset-bottom, 0px)`.

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host primitive files (`@/components/ui/drawer`, `@/components/ui/sheet`, `@/components/ui/badge`, `@/components/ui/button`, `@/components/ui/separator`) untouched.
- **State-agnostic**: zero mandatory coupling to TanStack Table or URL routers; wire `value` and `onValueChange` directly to your application state layer.
