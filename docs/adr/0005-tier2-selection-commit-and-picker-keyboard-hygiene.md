# ADR-0005: Tier 2 Selection Commit Strategy and 3-Surface Picker Keyboard Hygiene

- **Status:** Accepted
- **Date:** 2026-12-01
- **Source:** [Issue #13](https://github.com/Jbmanllr/shadcn-extended/issues/13)
- **Related:** [ADR-0001](0001-responsive-resolution-engine-and-api.md), [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0004](0004-registry-architecture-and-verification.md)

## Context

Tier 2 SaaS pickers (`ResponsiveCombobox`, `ResponsiveDatePicker`/`ResponsiveDateRangePicker`, `ResponsiveSelect`, `ResponsiveFacetedFilter`/`ResponsiveFilters`, plus `ResponsiveCommand` for keyboard hygiene) span single-value, multi-value, date-range, and multi-facet selections across **Native Surface**, **Drawer**, and **Sheet**. They need a consistent commit/discard lifecycle across breakpoints and touch/keyboard input without `useEffect` sync bugs, boolean prop proliferation, or fragile `Sheet` keyboard polyfills.

## Decision

1. **Public `commitMode` and `dismissPolicy` Contracts (Zero Boolean Props):**
   - `commitMode?: "immediate" | "staged" | Partial<Record<"native" | "drawer" | "sheet", "immediate" | "staged">>`.
   - Defaults: `"immediate"` on **Native Surface** and single-choice pickers (`ResponsiveSelect`, single `ResponsiveCombobox`, single `ResponsiveDatePicker`, fixed `"immediate"` on `ResponsiveCommand`); `"staged"` on **Drawer** and **Sheet** for multi-select `ResponsiveCombobox`, `ResponsiveDateRangePicker`, `ResponsiveFacetedFilter`, and hub-level `ResponsiveFilters`.
   - `dismissPolicy?: "discard" | "commit" | "prevent"` (default `"discard"`). `"prevent"` cancels unintended dismissals (`outside-press`, `swipe`, `escape-key`, `close-watcher`) only when `isDirty === true` via `details.cancel()`.
   - Four composable action sub-components (`Apply`, `Clear`, `Reset`, `Cancel`) inside a sticky `SelectionCommitFooter` (`visibility="staged"` by default so it auto-hides in `"immediate"` mode).
2. **Zero-`useEffect` `useSelectionCommit<T>` and `{ state, actions, meta }` Context DI:**
   - Uses a discriminated `DraftBuffer<T>` (`{ active: false } | { active: true; value: T; staged: boolean }`) with pure render-time derivation (`value`, `isDirty`, `isEmpty`, `canCommit`, and surface-swap latch `mode = draftBuffer.active && draftBuffer.staged && isDirty ? "staged" : resolvedMode`, preventing transient `"immediate"` half-ranges from flashing `*Footer`).
   - All mutations occur in event handlers (`select`, `commit`, `clear`, `reset`, `cancel`, `handleOpenChange`).
   - Exposed via a generic React 19 `use()` context `{ state, actions, meta }` so `ResponsiveFacetedFilter` works identically standalone or injected with a slice adapter inside `ResponsiveFilters`.
3. **Shared 3-Zone Picker Frame & Touch-Safe `initialFocus`:**
   - 3-zone vertical flex layout: pinned header/search (`shrink-0`, `any-pointer-coarse:text-base`), scrollable list/calendar body (`min-h-0 flex-1 overflow-y-auto overscroll-contain touch-auto`), and sticky footer (`shrink-0`).
   - **Drawer** relies on Tier 1's unconditional 4-edge `<Drawer.VirtualKeyboardProvider>` with CSS-gated bottom clearance (`edge === "bottom"`, applying `var(--drawer-keyboard-inset, 0px)` and `env(safe-area-inset-bottom, 0px)`); **Sheet** enforces `max-h-dvh overflow-hidden` + `env(safe-area-inset-bottom, 0px)` with zero fragile JS `visualViewport` polyfills. Frame props type absent **Edge Direction** as `edge: EdgeDirection | undefined`.
   - Unified `createTouchSafeInitialFocus(targetRef, popupRef)` focuses `popupRef` on `interactionType === "touch"` and `targetRef` on keyboard/mouse/programmatic open.

## Consequences

- Shared DRY primitive across 5 Tier 2 component families with zero state loss or silent commits across live **Surface** swaps.
- Consistent iOS/Android safe-area, virtual keyboard, and swipe/scroll behavior across all pickers.
