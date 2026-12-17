# ADR-0021: Keep Navigation Overflow independent of its Surface

**Accepted on 2026-12-12.** [NavigationMenuOverflowList](../components/navigation-menu-overflow-list.mdx) and [BreadcrumbOverflowList](../components/breadcrumb-overflow-list.mdx) now implement the extensions described as planned in [ADR-0022](0022-shared-path-cost-contracts.md). They share the [Core measurement module](../../registry/core/lib/navigation/overflow-measurement.ts). The [quality register](../testing.md#quality-register) records OV1–OV6 for both lists.

A logo, search field or account control can shrink the space available to navigation without changing the viewport. The width allocated to the bar determines which entries fit. A Breakpoint can independently determine which Surface opens when someone activates the overflow trigger.

## One navigation tree

Keep the stock shadcn `NavigationMenu` root and extend its list. Authors declare links and sections once with `NavLink` and `NavSection`, including router links, arrays and fragments. Arbitrary panels such as a product grid with a search form have no general translation into a menu of destinations. They remain outside this contract.

Keep the longest leading sequence that fits in its original order. Reserve space for the trigger and its gap only when the full list would overflow. Move a section with all its descendants. When the current page moves into the group, indicate this on the trigger and keep `aria-current="page"` on the destination link.

Allow horizontal scrolling through the full navigation before measurement, when the trigger itself cannot fit, or when an entry cannot be represented in the panel. Warn once in development about an unsupported entry. Resume grouping when the list can be represented and the trigger fits.

Each interactive entry has one location at a time. Mounting a hidden second tree for measurement can duplicate effects, identifiers and refs. Use one observer per bar to track the available width. Measure each entry and the trigger initially, then reuse those widths when only the available space changes. Refresh affected measurements when their content, fonts or styling change.

## An independent default

The default `DropdownMenu` has a submenu for each top-level section and labelled groups for deeper sections. The standalone installation and [bundle](../../tests/unit/registry/menu-treeshaking.test.ts) exclude Drawer, Drilldown and Adaptive, even with sections. Import `NavLink` and `NavSection` from [`nav-entries`](../components/nav-entries.mdx) for this composition.

Following [ADR-0019](./0019-composable-adaptive-unification-and-wrapper-retirement.md), customize the trigger independently or branch on `overlay.surface` inside the `overflow` callback. The optional `overflow` callback receives `{ dropdown, trigger, items }`. For a Drawer, import the entries from `nav-list` so they also render inside `NavList`. Both presentations share one Overlay Session.

## Coordinating the root and the list

A bar of direct links needs only the list extension. Keeping a section open across moves also requires control of the stock root, which owns the open section through `value` and `onValueChange`. A coordination hook supplies bindings for both the root and the list. It works independently and can accept the same overlay controller that drives `Adaptive`. This lets the recipe reuse the default dropdown without repeating the breakpoint or maintaining two open states.

Call `useNavigationMenuOverflow` above the changing panels so the navigation path survives a move. Spread its `root` bindings on `NavigationMenu` and its `list` bindings on `NavigationMenuOverflowList`. The [adaptive recipe](../../apps/docs/src/recipes/navigation/browse-overflow.tsx) passes the controller and the hook’s `drawer` binding to `useNavListOverflow`.

## When entries move during an interaction

Use the section path and link destination to identify an entry. Authors can supply `data-adaptive-focus` when the destination is missing or ambiguous.

Extend [ADR-0020](./0020-overlay-session-continuity.md) to redistribution at a fixed Breakpoint.

- If a focused link leaves the bar while the panel is closed, focus the overflow trigger without opening it. Restore focus to that link if it returns while the trigger still has focus.
- Follow a deliberately opened section in either direction, preserving its path and focus without navigating. Dismiss a hover preview.
- If a focused direct link in the panel returns to the bar, request closure and restore focus to that link. When all entries fit again, request closure before removing the trigger. If the owner declines, keep the controls usable until closure succeeds.

## Examples and verification

The [standalone demo](../../registry/shadcn/examples/navigation/navigation-menu-overflow-list-demo.tsx) uses a dropdown. The `navigation-menu-overflow` Studio preset lets you vary list width independently of the preview viewport. The [browser checks](../../tests/components/navigation/navigation-menu-overflow-measurement.test.tsx) cover redistribution, Surface Swaps and declined closure requests. Compare the preview and exported code with the same interactions. For switching the entire navigation tree, see [Browse a product site](../../apps/docs/src/recipes/examples/browse-site.tsx).
