# ADR-0019: Composable Adaptive Unification, Polymorphic Bricks, and Legacy Wrapper Retirement

- **Status:** Accepted (`pre-release`; supersedes [ADR-0006](0006-action-sheet-primitives-and-nested-submenu-navigation.md) and [ADR-0008](0008-responsive-select-adapted-listbox-and-value-resolution.md); partially supersedes [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md) Brick 3 wrapper layer and `sheetSurface` / `foundation/surfaces/` / `foundation/action-sheet/` split; amends [ADR-0017](0017-systheme-modular-architecture-and-rebrand.md) catalog baseline while preserving the 3-layer DAG, Core Purity Rules C1–C3, flat `registry.json`, and `@systheme/time`)
- **Date:** 2026-12-10
- **Related:** [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0006](0006-action-sheet-primitives-and-nested-submenu-navigation.md), [ADR-0008](0008-responsive-select-adapted-listbox-and-value-resolution.md), [ADR-0016](0016-static-docs-site-and-multi-style-preview.md), [ADR-0017](0017-systheme-modular-architecture-and-rebrand.md), [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md), [GLOSSARY.md](../../GLOSSARY.md), [docs/agents/domain.md](../agents/domain.md)

## Context

Shipping Brick 1 (`<Adaptive>`, `<ByInput>`) and Brick 2 (`useAdaptiveOverlay`, `useAdaptiveSelection`, `DrawerKeyboardShell`, `AlertDrawer`) alongside 22 monolithic Brick 3 `Adaptive*` wrappers (`ADR-0018`) revealed that keeping duplicate wrapper shells for stock overlays, menus, navigation, and choice pickers added ~145,000 lines of parallel APIs, duplicated `sheetSurface` / `drawer-surface` / `action-sheet` plumbing, and created a split mental model between stock `shadcn/ui` primitives and `Adaptive*` clones.

## Decision

1. **Retire All 22 Legacy `Adaptive*` Wrappers & Internal Surface Plumbing:**
   - Remove all `Adaptive*` public components (`AdaptiveDialog`, `AdaptiveAlertDialog`, `AdaptiveDrawer`, `AdaptiveSheet`, `AdaptivePopover`, `AdaptiveHoverCard`, `AdaptiveDropdownMenu`, `AdaptiveContextMenu`, `AdaptiveMenubar`, `AdaptiveNavigationMenu`, `AdaptiveSelect`, `AdaptiveCombobox`, `AdaptiveDatePicker`, `AdaptiveActionBar`, `AdaptiveCommandDialog`, `AdaptiveBreadcrumb`, `AdaptiveTabs`, `AdaptiveFilters`, `AdaptiveInspector`, `AdaptiveFacetedFilter`, `AdaptiveTimePicker`, `AdaptiveTimeRangePicker`, `AdaptiveDateTimePicker`) and `HybridTooltip`.
   - Remove internal surface-wrapper plumbing (`foundation/surfaces/`, `foundation/action-sheet/`, `sheetSurface` adapters, `responsive-drilldown`, `responsive-picker-frame`, `adaptive-picker-overlay`, `sheet-filters-surface`, `date-picker-base`, `picker-overlay-helpers`, `responsive-filters-context`) and empty `SHARED_INTERNAL_UI_ALLOWLIST` (`[]`).

2. **Unify Around Three Composable Building Blocks (`69` Registry Items · `15` Public UI · `13` Public Hooks · `78` Unified Docs Catalog):**
   - **Branch & Modality Core (`registry/core/providers/`):** stateless `<Adaptive>` (**Breakpoint** cascade with optional `overlay` handoff) and `<ByInput>` (**Input Capability** branching) plus `<ResponsiveProvider>`.
   - **Stock-Composition Hooks (`13` public hooks in `registry/core/hooks/`):** `useAdaptiveOverlay`, `useAdaptiveSelection`, `useOverlayOutsideDismiss`, `useDrilldown`, `useStagedValue`, `useBreadcrumbCollapse`, `useResponsiveSurface`, `useInputCapability`, `useAsyncFacetItems`, `useVirtualFacetList`, `useScrollState`, `useNavIndicator`, and `useVirtualKeyboard`.
   - **Additive & Domain `shadcn-systheme` Bricks (`13` UI components in `registry/shadcn/ui/`):**
     - _Overlays:_ `DrawerKeyboardShell`, `AlertDrawer`, overlay-agnostic `<Drilldown>`.
     - _Menus & Navigation:_ polymorphic `<MenuList>`, `<NavList>`, overlay-free `<ActionBar>`, 4-edge `<Navbar>`, `<ScrollProgress>`.
     - _Standalone Domain Pickers:_ `<CommandPanel>`, `<FacetedFilter>`, `<TimePicker>`, `<TimeRangePicker>`, `<DateTimePicker>` (composable directly inside stock overlays or `<Adaptive>` branches with `useStagedValue`).

3. **2-Axis Adaptive Composer Studio (`/playgrounds/adaptive`):**
   - Ship an interactive Breakpoint Matrix workbench separating **Containers** (`15` stock & Systheme hosts) from **Contents** (`24` payloads) with independent mobile-first cascades, per-tier settings popovers, live preview, and strict-TypeScript-verified TSX code generation.

## Consequences

- **Net codebase reduction:** removes >145,000 lines of wrapper boilerplate, dead `sheetSurface` / form-bridge shims, and redundant test harnesses while tightening `react-utils` and `use-drilldown` to zero `react-dom` runtime dependencies.
- **Single mental model:** consumers import stock `shadcn/ui` primitives directly for overlays/tabs/accordions/breadcrumbs/selects and pair them with `<Adaptive>`, `<ByInput>`, and Systheme's additive hooks and domain bricks with literal `0 B` unused surface overhead.
