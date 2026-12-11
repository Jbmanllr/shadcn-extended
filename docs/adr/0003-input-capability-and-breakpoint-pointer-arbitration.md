# ADR-0003: Input Capability Hook Contract and Breakpoint × Input Capability Arbitration

- **Status:** Accepted (amended by [ADR-0017](0017-systheme-modular-architecture-and-rebrand.md): canonical hyphenated `coarseSurface?: ResponsiveSurfaceSpec<AllowedCoarseSurfaces>` routed through `resolveAdaptedSurfaceVariant` with **Default Fallback Surface** `"drawer"`, headless `<ResponsiveProvider>` relocated to `registry/core/providers/responsive-provider.tsx`, and `1A` `Systheme*` component names; amended by [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md): adds stateless orthogonal Brick 1 `<ByInput>` (`registry/core/providers/by-input.tsx`, `0 B` Breakpoint engine), opt-in `sheetSurface` compile-time narrowing on `coarseSurface`, and behavioral `Adaptive*` component names; amended by [ADR-0019](0019-composable-adaptive-unification-and-wrapper-retirement.md): retires `HybridTooltip`, all 22 `Adaptive*` wrappers, and `sheetSurface` narrowing on `coarseSurface` while preserving `useInputCapability`, `input-capability-context`, and stateless `<ByInput>`)
- **Date:** 2026-12-01
- **Source:** [Issue #23](https://github.com/Jbmanllr/shadcn-extended/issues/23), [Issue #21](https://github.com/Jbmanllr/shadcn-extended/issues/21)
- **Related:** [ADR-0001](0001-responsive-resolution-engine-and-api.md), [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0017](0017-systheme-modular-architecture-and-rebrand.md), [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md), [ADR-0019](0019-composable-adaptive-unification-and-wrapper-retirement.md)

> [!NOTE]
> **ADR-0019 Amendment:** Retires `HybridTooltip`, all 22 `Adaptive*` wrappers, and `sheetSurface` narrowing on `coarseSurface`. `useInputCapability`, `input-capability-context`, and stateless Brick 1 `<ByInput>` (`0 B` Breakpoint engine, composable inside `<Adaptive>`) remain active.

## Context

Hover- and pointer-dependent components (`HybridTooltip`, `SysthemeHoverCard`, `SysthemeContextMenu`, `SysthemeMenubar`) must degrade gracefully on coarse touch devices and hybrid hardware (iPad + Magic Keyboard/trackpad, Windows/ChromeOS touch laptops, Android OEMs with phantom virtual mice) without hydration mismatches, unnecessary re-renders, or modality lock-out.

## Decision

1. **Three atomic primitive hooks on ADR-0002's shared `MediaQueryStore`:**
   - `useInputCapability(): "fine" | "coarse"` subscribing to `(hover: hover) and (pointer: fine)`
   - `useHasCoarsePointer(): boolean` subscribing to `(any-pointer: coarse)`
   - `useHasAnyHover(): boolean` subscribing to `(any-hover: hover)`
   - Each returns a primitive via React 19 `useSyncExternalStore` (never a combined object bag), sharing the singleton client-only `Map<string, MediaQueryStore>` from ADR-0002.
2. **Deterministic SSR & Subtree Override:**
   - Extend `@/lib/responsive-config.ts` with `ssrInputCapability: "fine"` (aligned with `ssrBreakpoint: "md"`).
   - Support headless `<ResponsiveProvider inputCapability={...}>` (`registry/core/providers/responsive-provider.tsx`, consumer target `@ui/responsive-provider.tsx` per [ADR-0017](0017-systheme-modular-architecture-and-rebrand.md)) for deterministic previews/tests without mocking `window.matchMedia`.
   - Always-visible first-paint visual differences (e.g. hiding keyboard shortcuts, expanding `44px` touch targets) use pure CSS interaction media queries (`@media (any-hover: none)`, `@media (pointer: coarse)`).
3. **2-Stage Breakpoint × Input Capability Arbitration:**
   - Stage 1 resolves **Breakpoint** → **Native Surface** | **Drawer** | **Sheet** (per ADR-0001; strict **Hybrid Components** skip Stage 1).
   - Stage 2 applies **only** when Stage 1 yields a hover/pointer-dependent **Native Surface** (never downgrading a resolved **Drawer** or **Sheet**):
     - **Action triggers (`<button>` / `<a href>` on `HybridTooltip`)**: keep `Tooltip` (never hijack tap with a `Popover`).
     - **Dedicated infotips (`ⓘ`) & non-link `SysthemeHoverCard` triggers**: arbitrate to dual-modality `Popover` with `openOnHover` (preserves both hover on iPad+trackpad and tap on touch).
     - **Link-preview `<a href>` (`SysthemeHoverCard`)**: preserve native link navigation by default unless opted into `coarseSurface`.
     - **`SysthemeContextMenu`**: keep right-click active, no long-press by default, expose explicit touch trigger (`⋮`).
     - **`SysthemeMenubar`**: keep `Menubar` surface, hide `Shortcut` via CSS `@media (any-hover: none)` (preserving shortcuts on iPad + Magic Keyboard).
4. **Zero Boolean Prop Proliferation:**
   - Use explicit composition variants plus at most one narrow discriminated prop: `surface?: "auto" | "tooltip" | "popover"` on `HybridTooltip`, and `coarseSurface?: ResponsiveSurfaceSpec<AllowedCoarseSurfaces>` (reusing ADR-0001 / [ADR-0017](0017-systheme-modular-architecture-and-rebrand.md)'s canonical hyphenated `ResponsiveSurfaceSpec<S>` literals, routed through `resolveAdaptedSurfaceVariant` with deduplicated `warnDevOnce` and fallback to the **Default Fallback Surface** `"drawer"`, never right-anchored **Sheet**) on 2-axis overlays.

## Consequences

- Shared zero-flicker contract across Tier 2 and Tier 3 with zero coupling into `ResponsiveSurfaceMap`.
- Zero modality lock-out on hybrid touch+trackpad hardware.
- Strict compliance with `vercel-react-best-practices` (atomic primitive snapshots, module-level MQL deduplication) and `vercel-composition-patterns` (explicit variants, zero boolean flags).

## ADR-0018 Amendments

Per [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md), **Input Capability** branching and 2-axis arbitration are extended as follows:

- **Stateless Brick 1 `<ByInput>` (`registry/core/providers/by-input.tsx` → `@ui/by-input.tsx`):** Ships an isolated orthogonal **Input Capability** branch switcher (`<ByInput fine={...} coarse={...} />`) depending strictly on `use-input-capability` (`0 B` `responsive-engine` / **Breakpoint** code, `"layout"` docs family) that composes cleanly inside `<Adaptive>` for declarative two-axis layouts.
- **Opt-in `sheetSurface` narrowing on `coarseSurface`:** 2-axis overlays (`AdaptiveHoverCard`, `AdaptiveContextMenu`, `AdaptiveMenubar`) restrict `coarseSurface` at compile time to `"drawer"` / `"drawer-*"` (plus any component-specific native coarse option) unless `sheetSurface` is explicitly passed, falling back with one deduplicated `[systheme]` warning to `"drawer"` at runtime if `"sheet"` / `"sheet-*"` is supplied untyped without `sheetSurface`.
- **Behavioral `Adaptive*` names:** 2-axis components adopt `AdaptiveHoverCard`, `AdaptiveContextMenu`, and `AdaptiveMenubar` while `HybridTooltip` remains unprefixed.
