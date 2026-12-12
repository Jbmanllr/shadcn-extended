# ADR-0021: Keep Navigation Overflow independent of its Surface

**Accepted on 2026-12-12.** This decision sets the design for [Navigation Overflow](../../GLOSSARY.md). The extension has yet to ship.

A logo, search field or account control can shrink the space available to navigation without changing the viewport. The width allocated to the bar determines which entries fit. A Breakpoint can independently determine which Surface opens when someone activates the overflow trigger.

## One navigation tree

Keep the stock shadcn `NavigationMenu` root and extend its list. Authors declare links and sections once with `NavLink` and `NavSection`, including router links, arrays and fragments. Arbitrary panels such as a product grid with a search form have no general translation into a menu of destinations. They remain outside this contract.

Keep the longest leading sequence that fits in its original order. Reserve space for the trigger and its gap only when the full list would overflow. Move a section with all its descendants. When the current page moves into the group, indicate this on the trigger and keep `aria-current="page"` on the destination link.

Allow horizontal scrolling through the full navigation before measurement, when the trigger itself cannot fit, or when an entry cannot be represented in the panel. Warn once in development about an unsupported entry. Resume grouping when the list can be represented and the trigger fits.

Each interactive entry has one location at a time. Mounting a hidden second tree for measurement can duplicate effects, identifiers and refs. Use one observer per bar to track the available width. Measure each entry and the trigger initially, then reuse those widths when only the available space changes. Refresh affected measurements when their content, fonts or styling change.

## An independent default

The extension provides a `DropdownMenu` by default, with a submenu for each top-level section and labelled groups for deeper sections. Its standalone installation and bundle must exclude Drawer, Drilldown and Adaptive, even with sections. This requires separating the common navigation entries from the mobile presentation currently included in `nav-list`.

Following [ADR-0019](./0019-composable-adaptive-unification-and-wrapper-retirement.md), the consumer can customize the trigger independently or compose the overflow panel with `Adaptive`. The optional `overflow` callback receives the default dropdown, the trigger and the entries in overflow. A Drawer can display those entries with `NavList`. Both presentations share one Overlay Session.

## Coordinating the root and the list

A bar of direct links needs only the list extension. Keeping a section open across moves also requires control of the stock root, which owns the open section through `value` and `onValueChange`. A coordination hook supplies bindings for both the root and the list. It works independently and can accept the same overlay controller that drives `Adaptive`. This lets the recipe reuse the default dropdown without repeating the breakpoint or maintaining two open states.

The proposed names are `NavigationMenuOverflowList` and `useNavigationMenuOverflow`. The hook belongs above the changing panels so the navigation path survives a move.

## When entries move during an interaction

Use the section path and link destination to identify an entry. Authors can supply `data-adaptive-focus` when the destination is missing or ambiguous.

Extend [ADR-0020](./0020-overlay-session-continuity.md) to redistribution at a fixed Breakpoint.

- If a focused link leaves the bar while the panel is closed, focus the overflow trigger without opening it. Restore focus to that link if it returns while the trigger still has focus.
- Follow a deliberately opened section in either direction, preserving its path and focus without navigating. Dismiss a hover preview.
- If a focused direct link in the panel returns to the bar, request closure and restore focus to that link. When all entries fit again, request closure before removing the trigger. If the owner declines, keep the controls usable until closure succeeds.

## Examples to ship

Show the standalone dropdown on the component page. Provide a copyable recipe and a resizable Adaptive Composer Studio preset that let authors choose the overflow Surface by Breakpoint. Keep `BrowseSite` as the example for switching the entire navigation. The preview and exported code must behave alike.
