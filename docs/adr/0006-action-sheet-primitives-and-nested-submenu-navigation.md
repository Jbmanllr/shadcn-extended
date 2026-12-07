# ADR-0006: Shared Action Sheet Primitives and Nested Submenu Navigation

- **Status:** Accepted (amended by [ADR-0015](0015-standalone-time-package-and-stock-first-registry.md): `responsive-drilldown` split for non-menu consumers and `@base-ui/react/button` + `merge-props` for interactive rows)
- **Date:** 2026-12-01
- **Source:** [Issue #16](https://github.com/Jbmanllr/shadcn-extended/issues/16), [Issue #4](https://github.com/Jbmanllr/shadcn-extended/issues/4), [Issue #22](https://github.com/Jbmanllr/shadcn-extended/issues/22)
- **Related:** [ADR-0001](0001-responsive-resolution-engine-and-api.md), [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0003](0003-input-capability-and-breakpoint-pointer-arbitration.md), [ADR-0004](0004-registry-architecture-and-verification.md), [ADR-0015](0015-standalone-time-package-and-stock-first-registry.md)

## Context

`@base-ui/react/menu` parts (`Menu.Item`, `CheckboxItem`, `RadioGroup`, `RadioItem`, `SubmenuRoot`, `SubmenuTrigger`) require `<Menu.Root>` context and throw if rendered inside a **Drawer** or **Sheet**. Meanwhile `ResponsiveDropdownMenu` (Tier 1), `ResponsiveContextMenu` (Tier 2), and `ResponsiveBreadcrumb`/`ResponsiveMenubar` (Tier 3) all require touch-friendly menu rows (`min-h-11`), checkbox/radio state, and nested submenu drill-down across **Drawer** and **Sheet** without adding `motion/react`.

## Decision

1. **Decoupled Internal Action Sheet Primitive Layer:**
   - Never mount `@base-ui/react/menu` parts on adapted **Drawer** or **Sheet** **Surfaces**.
   - Provide a shared internal Action Sheet module (`ResponsiveMenuContext` layered over `ResponsiveOverlayContext`, plus top-level React 19 primitives `ActionSheetList`, `ActionSheetGroup`, `ActionSheetLabel`, `ActionSheetItem` via `@base-ui/react/use-render`, `ActionSheetCheckboxItem`, `ActionSheetRadioGroup`, `ActionSheetRadioItem`, `ActionSheetSeparator` wrapping unmodified host `@/components/ui/separator`, `ActionSheetShortcut`, `ActionSheetSub*`, `ActionSheetDrilldownProvider`).
   - `ResponsiveDropdownMenu`, `ResponsiveContextMenu`, and `ResponsiveMenubar` act as thin surface-dispatching wrappers over this shared layer.
2. **Surface-Native Nested Submenu Navigation (Zero `motion/react`):**
   - On **Drawer**: `Sub` renders a React-tree-nested host `<Drawer>` inheriting the parent's **Edge Direction**, leveraging native Base UI `--nested-drawers`/`--stack-scale`/`isTopmost` isolation and a Back header (`<DrawerClose>` + `<DrawerTitle>`).
   - On **Sheet**: never stack nested `<Sheet>` portals (double backdrops, no stack geometry). Use a single-portal `ActionSheetDrilldownProvider` stack inside `<SheetContent>` (`hidden` inactive parent panels to preserve subtree state, active `SubContent` portaled to an internal slot, pure CSS `@starting-style` transition, and focus restoration to `SubTrigger`). Expose optional controlled root-section sync props (`controlledSectionId`, `initialSectionId`, `onRootSectionChange`) directly in Tier 1 for Tier 2 `ResponsiveFilters` and Tier 3 `ResponsiveNavigationMenuDrilldown`.
   - **Sheet `Escape` Level-Pop Interception:** Intercept `!open && (details.reason === "escape-key" || details.reason === "close-watcher")` via `details.cancel()` inside the enclosing `Sheet`'s `onOpenChange` handler when `depth > 0` to pop one drill-down level instead of closing the `Sheet`. Never rely on React `e.stopPropagation()`, because Base UI's `useDismiss.ts:721` attaches a native `document` `keydown` listener that ignores `defaultPrevented`.
   - Live **Breakpoint** **Surface** swaps reset open `Sub` levels while keeping the root overlay open (per ADR-0002).
3. **Selection & Dismissal Parity:**
   - Match Base UI `closeOnClick` defaults across all 3 **Surfaces**: `Item` → `true` (`closeAll()`), `CheckboxItem`/`RadioItem` → `false`.
   - Hide `ActionSheetShortcut` via CSS `[@media(any-hover:none)]:hidden` on **Native Surface** and **Sheet** (preserving shortcuts on iPad + Magic Keyboard per [ADR-0003](0003-input-capability-and-breakpoint-pointer-arbitration.md)) and omit (`null`) on **Drawer**.

## Consequences

- Maximally DRY menu infrastructure shared across Tiers 1, 2, and 3 with zero `motion/react`.
- Four runtime invariants (nested `Drawer` stacking inside `VirtualKeyboardProvider`, multi-level `closeAll()` scroll-lock & `finalFocus` cleanup, live resize with open `Sub`, and in-`Sheet` `Escape` level-pop) become mandatory Vitest Browser Mode (Playwright) tests in Tier 1.
