# ADR-0020: Preserve an overlay session across surface changes

**Accepted on 2026-12-12.** [`useAdaptiveOverlay`](../../registry/core/hooks/use-adaptive-overlay.ts) coordinates the session across `Adaptive` and `ByInput`. The [overlay](../../tests/components/foundation/overlay/overlay-session-webkit.test.tsx) and [picker](../../tests/components/pickers/time/overlay-session-pickers-webkit.test.tsx) browser tests cover these transitions. Record physical-device and assistive technology results separately with the [device checklist](../testing/adaptive-device-checks.md). See also [ADR-0037](0037-resolve-component-inputs-once.md) (single-owner input resolution and outside dismissal) and [ADR-0041](0041-drilldown-seams-and-back-guards.md) (Drilldown back guards and focus restoration).

A person editing a time or exploring a menu can cross a **Breakpoint** or change **Input Capability** mid-interaction. The [Overlay Session](../../GLOSSARY.md) owns the user's progress and the rules for applying edits. The **Surface** owns presentation, so moving to another surface can change the controls without silently accepting an edit or losing the user's place.

## What survives a change

| Situation                                                    | Expected behavior                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The user opened the overlay deliberately                     | Keep one session across changes driven by `Adaptive` or `ByInput`. Restore focus to the equivalent control when available, including text selection and the scroll position of the corresponding region. On close, return focus to the appropriate visible trigger. |
| A menu opened on hover alone                                 | Close the preview instead of opening a modal Drawer. A click, keyboard activation or interaction inside the panel makes the session intentional, even when hover opened it first.                                                                                   |
| The new presentation has no destination for the overlay      | Request closure. If the owner cancels or declines it, keep the current surface usable. On actual closure, complete the session once and release any **Retraction Lock**.                                                                                            |
| The new surface has a different **Selection Commit** default | Keep the opening policy, even before the first edit. Apply the new default on the next opening. A swap alone never commits or discards a **Staged Draft**.                                                                                                          |

For example, a Drawer opens with 09:00 committed. The user selects 10:00 and widens the window. The Popover still shows 10:00 with Apply and Cancel, while form submission still uses 09:00. An immediate session also stays immediate if it moves to a Drawer.

This extends the dirty-draft rule in [ADR-0005](0005-tier2-selection-commit-and-picker-keyboard-hygiene.md) for adaptive overlays. Tying the policy to the session prevents a resize from changing what the user's next click means.

## What each component owns

Keep the [composition model of ADR-0019](0019-composable-adaptive-unification-and-wrapper-retirement.md). A Dialog or Popover can host arbitrary content. A navigation menu keeps its sections and links, an action menu its commands and choices, and a picker its selection rules.

For site navigation, [`useNavListSession`](../../apps/docs/src/recipes/examples/browse-site.tsx) supports visible top-level entries that open a Drawer per section and a single Menu button for the entire tree. Direct links remain links. If focus was on Products → Developers → SDK, expand the corresponding accordion sections, restore the **Drilldown** history or reopen the nested **Drawers**. Return focus to SDK when it still exists. Exploring a section leaves the current route unchanged. [ADR-0021](0021-navigation-overflow.md) covers the case where only some entries move.

Keep shared state above the changing Surfaces. The [time picker recipe](../../apps/docs/src/recipes/scheduling/choose-time.tsx) passes `overlay.commitMode` to one picker root. The [action menu recipe](../../apps/docs/src/recipes/examples/move-document.tsx) keeps the command path in `useMenuListSession`. Give corresponding controls a matching `data-adaptive-focus`, `name` or `id`. Mark corresponding scroll regions with `data-adaptive-scroll`. For two-axis `<Adaptive>` + `<ByInput>` composition, `ByInput.isInputBranch` is a load-bearing pre-withdrawal inversion-of-control seam so `overlay-branch` can resolve whether a nested `<ByInput>` tier yields a missing destination before committing withdrawal without importing `useInputCapability` (preserving `0 B` isolation between `Adaptive`, `useAdaptiveOverlay`, and `ByInput`).

The [experimental portal recipe](../../apps/docs/src/playgrounds/adaptive-builder/experimental-session-portal.ts) keeps a self-contained form mounted within one document. Moving DOM nodes cannot supply the incoming component's React context. Keep titles, descriptions and close controls inside each stock primitive. Defer the change when moving live content would interrupt input or break access to a nested overlay. Verify keyboard navigation, focus and assistive technology behavior before relying on this recipe.

## Consumer experience and delivery

Organize editable shadcn recipes by **Native Surface**, with forms and pickers as examples. Keep direct composition with the stock primitives and hooks equally practical. Consumers should declare content and breakpoints once, without manually synchronizing two open states, hover intent, focus or navigation history.

The original delivery plan prioritized known P1 and P2 defects before expanding the feature set. Verify the Studio preview and its exported TSX with the same interactions, including a resize with a pending edit, dismissal and reopening. The copied example must behave like the preview.

## Session and transfer lifecycle amendments (#487, #488)

- **Explicit session phase:** `useAdaptiveOverlay` exposes `session: { id, phase: "ended" | "live" | "withdrawing" }` (consumed by `useMenuListSession` and `useNavListSession`) alongside `isSwapActive`, `transitionGeneration`, and `swapPhase`.
- **Accepted-close `preventUnmountOnClose` latching:** `preventUnmountRequested` → `preventUnmountCommitted` latches only on accepted closes or direct controlled `open: true → false`, deferring `finishClose()` across mid-exit swaps until `actionsRef.unmount()` while never latching on vetoed, already-closed, or ignored controlled closes.
- **Typed transfer transitions and listener cleanup:** [`overlay-transfer.ts`](../../registry/core/lib/overlay/overlay-transfer.ts) types pending transitions as `"close-missing" | "close-preview" | "swap"` so deferral guards (`composition`, `gesture`, `popup`, `embed`) re-evaluate after vetoed closes before swapping **Surfaces**, and clears tracked pointers and listeners when all guarded nodes detach.
- **Attached-handle `disabled` and `defaultOpen` hygiene:** Uncontrolled `disabled` syncs attached handles closed without spontaneously reopening on re-enable, and `defaultOpen` seeds an attached handle at most once per mount.
