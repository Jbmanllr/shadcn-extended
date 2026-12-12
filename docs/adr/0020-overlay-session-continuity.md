# ADR-0020: Preserve an overlay session across surface changes

**Accepted on 2026-12-12.** This decision sets the target behavior for adaptive overlays. Implementation and accessibility verification are pending.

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

For site navigation, support both visible top-level entries that open a Drawer per section and a single Menu button that opens the entire navigation tree. Direct links remain links. If focus was on Products → Tools → SDK, expand the corresponding accordion sections, restore the **Drilldown** history or reopen the nested **Drawers**. Return focus to SDK when it still exists. Exploring a section leaves the current route unchanged.

Keep shared state or a picker root above the changing surfaces when that preserves progress. An optional stable portal can keep a self-contained form and its DOM nodes mounted. Moving DOM nodes cannot supply the incoming component's React context. Defer the change when moving live content would interrupt input or break access to a nested overlay. Verify keyboard navigation, focus and assistive technology behavior before shipping the portal recipe.

## Consumer experience and delivery

Organize editable shadcn recipes by **Native Surface**, with forms and pickers as examples. Keep direct composition with the stock primitives and hooks equally practical. Consumers should declare content and breakpoints once, without manually synchronizing two open states, hover intent, focus or navigation history.

Address the known P1 and P2 defects before expanding the feature set. Verify the Studio preview and its exported TSX with the same interactions, including a resize with a pending edit, dismissal and reopening. The copied example must behave like the preview.
