# ADR-0007: Command Engine — `@base-ui/react/autocomplete` over `cmdk`

- **Status:** Accepted (amended by [ADR-0015](0015-standalone-time-package-and-stock-first-registry.md): embedded `responsive-command` split from `responsive-command-dialog` to preserve zero host `command.tsx` collision, and `virtualized` wired to `Autocomplete.Root` `items`/`filteredItems`)
- **Date:** 2026-12-01
- **Source:** [Issue #17](https://github.com/Jbmanllr/shadcn-extended/issues/17), [Issue #9](https://github.com/Jbmanllr/shadcn-extended/issues/9)
- **Related:** [ADR-0001](0001-responsive-resolution-engine-and-api.md), [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0004](0004-registry-architecture-and-verification.md), [ADR-0005](0005-tier2-selection-commit-and-picker-keyboard-hygiene.md), [ADR-0015](0015-standalone-time-package-and-stock-first-registry.md)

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
