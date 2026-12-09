# ADR-0008: ResponsiveSelect Adapted WAI-ARIA Listbox and Stateless Value Resolution

- **Status:** Accepted (amended by [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md): renames `ResponsiveSelect` / `SysthemeSelect` to **`AdaptiveSelect`** (`adaptive-select`) and adopts split `drawer-surface` default (`0 B Sheet`) with opt-in `sheetSurface`, while explicitly preserving §2's `onValueChange(value)` contract unchanged)
- **Date:** 2026-12-01
- **Source:** [Issue #25](https://github.com/Jbmanllr/shadcn-extended/issues/25), [Issue #7](https://github.com/Jbmanllr/shadcn-extended/issues/7)
- **Related:** [ADR-0001](0001-responsive-resolution-engine-and-api.md), [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0004](0004-registry-architecture-and-verification.md), [ADR-0005](0005-tier2-selection-commit-and-picker-keyboard-hygiene.md), [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md)

## Context

Unlike `@base-ui/react/combobox`, `@base-ui/react/select` (`v1.9.0`) has no `inline` mode; `Select.List` and `Select.Popup` require `<Select.Positioner>` context and conflict with `Drawer`/`Sheet` scroll locking and focus management. Repurposing `<Combobox.Root inline>` without an input breaks keyboard navigation and listbox semantics, and populating `SelectValue` via a DOM registration table fails during SSR and before first open.

## Decision

1. **Dual-Engine Single-Root Architecture:** `ResponsiveSelect` owns one root controller (`{ state, actions, meta }` + `useSelectionCommit`) that delegates `"select"` (**Native Surface**) to unmodified host `@/components/ui/select`, and delegates `"drawer"` / `"sheet"` to a dedicated WAI-ARIA listbox (`role="listbox"`/`"option"`, roving `tabIndex`, `Arrow`/`Home`/`End`/`PageUp`/`PageDown`, 500 ms typeahead on item `label`, `createTouchSafeInitialFocus`) inside `ResponsivePickerFrame` — never mounting `@base-ui/react/select` inside `Drawer`/`Sheet`.
2. **Full Committed-Value HTML Form Parity Across Native (Staged) & Adapted Surfaces:** Whenever `surface !== "select"` or `commitMode` resolves to `"staged"` (`ownsCommittedFormProxy`), silence host `<Select>` (`name={undefined}`, `required={false}`, `form=""`, `inputRef={undefined}`, `autoComplete={undefined}`) so uncommitted **Staged Drafts** never leak into `FormData`/`checkValidity()` and `<Field.Root name>` never duplicates inputs, while emitting committed-value hidden `<input name form value>` elements (`single` and `multiple`), a visually hidden `required` validation proxy redirecting `onInvalid`/`onFocus` to `ResponsiveSelectTrigger`, strict HTML `form` attribute precedence (`form=""` dissociates from enclosing `<form>`), and `<form>` `reset` handling deferred past React's delegated `<form onReset={(e) => e.preventDefault()}>`. `onValueChange(value)` intentionally passes only the committed `value` without Base UI's `Select.Root.ChangeEventDetails` because staged commits occur via `Apply` (ADR-0005) and adapted selections run outside `Select.Root`.
3. **Stateless `ResponsiveSelectValue` Resolution (`O(1)` / `O(N)` / `O(K)`):** Mirror Base UI's `resolveValueLabel` precedence (`children` render fn → static `children` → `placeholder` unless `{ value: null }` in `items` → `itemToStringLabel` → `value.label` → `items` indexed in a memoized `Map` or `Record` → serialized value), reading `committedValue` (never an uncommitted **Staged Draft**) with zero DOM registration or `keepMounted`. Building the `Map` from an `N`-item array is `O(N)` once on `items` change, giving `O(1)` single-value and `O(K)` `K`-selection `multiple` lookups, with an `O(N)` linear fallback per unmatched value when a custom `isItemEqualToValue` predicate is supplied.
4. **Rich Rows & Usage Guardrails:** Support rich rows via composable `ItemMedia`/`ItemContent`/`ItemTitle`/`ItemDescription` slots (`min-h-12`, `content-visibility: auto` on adapted surfaces only so `alignItemWithTrigger` on `"select"` stays unaffected), and document excluding short 2–4 plain-text selects (`NativeSelect`/`ToggleGroup`/stock `Select`) and routing searchable or > 30–50-item lists to `ResponsiveCombobox`.

## Consequences

- Clean SSR and unmounted trigger rendering on all 3 **Surfaces** without keeping overlays mounted.
- Zero conflict with Base UI `Select.Positioner` or `FloatingFocusManager` inside `Drawer`/`Sheet`.

## ADR-0018 Amendments

Per [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md), `ResponsiveSelect` / `SysthemeSelect` is renamed to **`AdaptiveSelect`** (`adaptive-select`, `adaptive-select-demo`, `data-slot="adaptive-select*"`) and migrates its adapted overlay onto isolated `drawer-surface` by default (`0 B Sheet`), accepting opt-in `sheetSurface={sheetSurface}` for `"sheet"` / `"sheet-*"` configurations. The dual-engine adapted WAI-ARIA listbox, stateless `AdaptiveSelectValue` resolution, and §2's committed-value `onValueChange(value)` callback contract remain unchanged in v2.
