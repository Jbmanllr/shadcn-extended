# ADR-0007: Command Engine — `@base-ui/react/autocomplete` over `cmdk`

- **Status:** Accepted (amended by [ADR-0015](0015-standalone-time-package-and-stock-first-registry.md): embedded command core split from command dialog to preserve zero host `command.tsx` collision, and `virtualized` wired to `Autocomplete.Root` `items`/`filteredItems`; amended by [ADR-0017](0017-systheme-modular-architecture-and-rebrand.md): rebranded to `SysthemeCommand` (`systheme-command`) as the sole documented standalone exception to Rule `1A`'s Breakpoint-adaptive prefix policy, paired with `SysthemeCommandDialog` (`systheme-command-dialog`); amended by [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md): renames standalone `SysthemeCommand` to **`CommandPanel`** (`command-panel`, eliminating the sole Rule `1A` exception) and pairs it with **`AdaptiveCommandDialog`** (`adaptive-command-dialog`, composing `AdaptiveDialog` with default `0 B Sheet` and opt-in `sheetSurface`); amended by [ADR-0019](0019-composable-adaptive-unification-and-wrapper-retirement.md): retires `AdaptiveCommandDialog`; standalone **`CommandPanel`** (`command-panel`) remains active for direct composition inside stock overlays or `<Adaptive>`)
- **Date:** 2026-12-01
- **Source:** [Issue #17](https://github.com/Jbmanllr/shadcn-extended/issues/17), [Issue #9](https://github.com/Jbmanllr/shadcn-extended/issues/9)
- **Related:** [ADR-0001](0001-responsive-resolution-engine-and-api.md), [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0004](0004-registry-architecture-and-verification.md), [ADR-0005](0005-tier2-selection-commit-and-picker-keyboard-hygiene.md), [ADR-0015](0015-standalone-time-package-and-stock-first-registry.md), [ADR-0017](0017-systheme-modular-architecture-and-rebrand.md), [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md), [ADR-0019](0019-composable-adaptive-unification-and-wrapper-retirement.md)

> [!NOTE]
> **ADR-0019 Amendment:** Retires `AdaptiveCommandDialog`. Standalone `CommandPanel` (`command-panel`, built directly on `@base-ui/react/autocomplete` with zero `cmdk` and zero `@radix-ui/*`) remains active and composes inside stock `Dialog`, `Drawer`, `Sheet`, or `<Adaptive>` overlays.

## Context

Stock `shadcn/ui` `command.tsx` wraps `cmdk@1.1.1`, which pulls 4 non-tree-shakable `@radix-ui/*` dependencies (`16.7 kB` gzip), mutates DOM order with `appendChild()` (breaking virtualization), uses legacy React `forwardRef`/ref-casting patterns, and triggers `axe` `aria-required-children` issues. Our repository boundary forbids `@radix-ui/*` dependencies.

## Decision

1. **Explicit Exception to ADR-0002 (Host Wrapping):** `ResponsiveCommand` does **not** wrap `@/components/ui/command.tsx` and never overwrites it. It builds directly on `@base-ui/react/autocomplete` (`>= 1.7.0`, `<Autocomplete.Root inline open autoHighlight>`) — zero `cmdk`, zero `@radix-ui/*`.
2. **Declarative Children-First API + Escape Hatches:** Preserve idiomatic JSX composition via a lightweight `useSyncExternalStore` item/group visibility registry (zero DOM mutation, zero `useEffect`), default accent-insensitive `Autocomplete.useFilter`, `shouldFilter={false}` + `virtualized` escape hatch for async/large lists, `item-press` value-fill guard, `data-highlighted` styling, and `ResponsiveCommandEmpty`/`Loading` rendered outside `role="listbox"`.
3. **Dual Separation & Deduplicated Shortcut Store:**
   - `ResponsiveCommand` is an embedded command core (fixed `immediate` **Selection Commit**, zero `useSelectionCommit`).
   - `ResponsiveCommandDialog` composes Tier 1 `ResponsiveDialog` (`"dialog" | "drawer" | "sheet"`) with a zero-dependency client-only `keyboard-shortcut-store` (1 global `keydown` listener, LIFO priority, `ignoreEditable: "contenteditable"` default) and in-place nested sub-pages (`ResponsiveCommandPage*` + `Breadcrumb`, `Backspace`/`Escape` level-pop).
4. **Semantic Boundary with `ResponsiveFacetedFilter` (#27):** `ResponsiveFacetedFilter` uses `@base-ui/react/combobox` (`multiple inline open`) + `useSelectionCommit` (not `Autocomplete`), while sharing Base UI's `AriaCombobox`, `useFilter`, and Tier 2's `responsive-picker-frame`.

## Consequences

- Eliminates all `@radix-ui/*` dependencies and saves ~15.2 kB gzip over `cmdk`.
- Guarantees virtualization safety, accent-insensitive filtering, zero `axe` violations, and consistent Base UI `data-*` selectors across Tiers 1–3.
- Trade-off: default filtering uses `Intl.Collator` substring matching rather than `cmdk`'s built-in `command-score` fuzzy ranking (consumers can pass a custom pure `filter` function when fuzzy scoring is desired).

## ADR-0017 Amendments

Per [ADR-0017](0017-systheme-modular-architecture-and-rebrand.md), `ResponsiveCommand` (`responsive-command`) is rebranded to **`SysthemeCommand`** (`systheme-command`, targeting `@ui/systheme-command*.tsx`, emitting `data-slot="systheme-command*"`, exporting `useSysthemeCommand`) as the sole documented standalone exception to Rule `1A`'s **Breakpoint**-adaptive prefix rule—preventing collisions with host `command.tsx` while pairing cleanly with **`SysthemeCommandDialog`** (`systheme-command-dialog`, composing `SysthemeDialog`), with a front-loaded `"Standalone Base UI Autocomplete command list (zero cmdk/Radix)..."` manifest description. The semantic boundary with `SysthemeFacetedFilter` remains unchanged.

## ADR-0018 Amendments

Per [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md), the command engine adopts exception-free behavioral naming and surface-split defaults:

- **Standalone `CommandPanel` (`command-panel`):** Replaces `SysthemeCommand` (`@ui/command-panel.tsx`, `@ui/command-panel-core.tsx`, `command-panel-demo`, `data-slot="command-panel*"`, exporting `useCommandPanel`), aligning with unprefixed standalone components (`TimePicker`, `FacetedFilter`, `Navbar`) while preserving zero `cmdk`, zero `@radix-ui/*`, and zero host `command.tsx` collision.
- **Adaptive overlay `AdaptiveCommandDialog` (`adaptive-command-dialog`):** Replaces `SysthemeCommandDialog` (`data-slot="adaptive-command-dialog*"`, including `adaptive-command-dialog-page-trigger` and `adaptive-command-dialog-breadcrumb*`), composing `AdaptiveDialog` with default `0 B Sheet` and opt-in `sheetSurface`. The semantic boundary with `AdaptiveFacetedFilter` remains unchanged.
