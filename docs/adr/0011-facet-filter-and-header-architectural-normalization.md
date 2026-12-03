# ADR-0011: Facet Filter and Header Architectural Normalization & Enforceable Constraints

- **Status:** Accepted
- **Date:** 2026-12-03
- **Related:** [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0004](0004-registry-architecture-and-verification.md), [ADR-0005](0005-tier2-selection-commit-and-picker-keyboard-hygiene.md), [ADR-0009](0009-architectural-governance-and-layer-enforcement.md), [ADR-0010](0010-responsive-header-morphing-and-leaf-boundaries.md)

## Context

Following the completion of Tiers 1–3, an end-to-end architectural audit across the **Facet Filter** ecosystem (`facet-items`, `faceted-filter`, `responsive-faceted-filter`, `responsive-filters-context`, `responsive-filters`, `use-async-facet-items`, `use-virtual-facet-list`), the **Header** ecosystem (`responsive-header`, `header-retraction-lock-context`, `use-scroll-state`, `use-nav-indicator`, `responsive-navigation-menu` integration, dev playground), and the verification toolchain identified accumulated structural entropy:

1. **Over-broad contexts & redundant hook mounting**: `FacetedFilterCore` broadcast ~90 static, action, bridge, and high-frequency state fields through one React context; `ResponsiveFacetedFilter` mounted dormant standalone `useSelectionCommit` and `useResponsiveSurface` hooks even when hosted inside a `<ResponsiveFilters>` hub; `ResponsiveFilters` kept a dead `ResponsiveFiltersStaticMetaContext` and returned fresh empty arrays/ranges from `resolveSliceEmptyValue`.
2. **Layer and contract leaks**: `responsive-filters-context` (`registry:lib`) depended on `responsive-picker-frame` (`registry:ui`, pulling `cn` and UI files into a pure lib item); `responsive-header-engine.ts` (pure compiler) lived under `registry/base/ui/navigation/` instead of `registry/base/lib/navigation/`; `FacetedFilterGroupLabel` in virtualized mode bypassed `useRender`/`mergeProps` and `FacetedFilterFooter` skipped `adapter.renderFooterWrapper`.
3. **Subtle runtime & integration hazards**: multi-landmark `IntersectionObserver` batches in `scroll-state-store.ts` bypassed `pendingNotifies` deduplication because `notifyReact` created a new closure per call; `ResponsiveHeaderLandmark` focus-within lock could stick permanently if a focused descendant unmounted or became disabled without firing `focusout`; `ResponsiveNavigationMenu` switched root element type (`<NavigationMenu>` vs `<NavigationMenuPrimitive.Root>`) on `static ↔ sticky` header **Breakpoint** swaps and could double-mount custom positioners wrapped in user components; `ResponsiveHeaderNavIndicator` duplicated `NAV_INDICATOR_ELEMENT_CLASS` and triggered an extra ESLint override.
4. **Enforceability gaps**: `scripts/check-registry-invariants.mjs`, `scripts/lib/capability-isolation.mjs`, and `scripts/verify-cli-install.mjs` duplicated `FORBIDDEN_PACKAGES`/`getScriptKind`, skipped unused npm dependency checks, lacked `facet-items`/`responsive-filters` and `strictRuleKeys` isolation checks, omitted `examples/` internal split-module import guards, skipped `registry/base/lib/` Tailwind scans, lacked a static ADR-0010 CSS guard, and maintained a stale hardcoded `PRECUSTOMIZED_HOST_PRIMITIVES` list.

## Decision

1. **Split Contexts, Dedicated Branch Components, and Pure `lib/` Placement:**
   - Split `FacetedFilterCore`'s internal context into 4 independent contexts (`FacetedFilterBridgeContext`, `FacetedFilterMetaContext`, `FacetedFilterActionsContext`, `FacetedFilterStateContext`), stabilize async actions (`retry`, `loadMore`, `retryLoadMore`) via a single ref and close-reset `onInputValueChange` via `useEffectEvent`, bound `cachedSelectedByValue` to active/committed/reset keys, and route `FacetedFilterFooter` through `adapter.renderFooterWrapper` and virtualized `FacetedFilterGroupLabel` through `@base-ui/react/use-render` + `@base-ui/react/merge-props`.
   - Split `ResponsiveFacetedFilter` into dedicated `HubResponsiveFacetedFilter` and `StandaloneResponsiveFacetedFilter` components sharing `useFacetedFilterSelectionModel` and `ResponsiveFacetedFilterCoreBridge` so hub-nested facets never mount dormant standalone hooks.
   - Decouple `responsive-filters-context` (`registry:lib`) from `responsive-picker-frame` (`registry:ui`) with a local `HubInitialFocusTarget` type and frozen referentially stable empty slice sentinels (`EMPTY_SLICE_ARRAY`, `EMPTY_SLICE_DATE_RANGE`), and delete dead `ResponsiveFiltersStaticMetaContext`.
   - Relocate `responsive-header-engine.ts` to `registry/base/lib/navigation/responsive-header-engine.ts` (`@lib/responsive-header-engine.ts`), reuse `warnDevOnce` from `responsive-engine.ts`, and guard invalid runtime presets with safe fallback to `"solid"`.

2. **Deterministic Header, Scroll, Nav Indicator, and NavigationMenu Runtime Contracts:**
   - Bind `notifyReact` once per container in `scroll-state-store.ts` so `pendingNotifies` deduplicates multi-landmark IO batches to one React notification, and guard `reconcileLandmarks` in `sync()` against mid-sync torn replays.
   - Guard `hasFocusWithin` inside `ResponsiveHeaderLandmark` with a `MutationObserver` + `focusin` fallback active strictly while `hasFocusWithin === true` so unmounted or disabled focused descendants release the focus-within retraction lock cleanly.
   - Export canonical `NAV_INDICATOR_ELEMENT_CLASS` from `nav-indicator-engine.ts` (re-exported by `use-nav-indicator.ts`, reused by `ResponsiveHeaderNavIndicator`, eliminating its arbitrary-value ESLint override), include `childList: true` in `MutationObserver.observe` for dynamically inserted active links, and re-attach standard `useRef` targets cleanly on post-commit element swaps in `useNavIndicator`.
   - Register custom `<ResponsiveNavigationMenuPositioner />` instances through `TopLevelNavigationMenuRoot` context, keep `<NavigationMenuPrimitive.Root>` consistent across all `<ResponsiveHeader>` behaviors (`static`, `sticky`, `retractable`) to eliminate `static ↔ sticky` subtree remounts, and preserve explicit `aria-current` values over the default `active ? "page" : undefined` fallback.

3. **Machine-Enforceable Architecture & Shared Verification Infrastructure:**
   - Centralize `FORBIDDEN_PACKAGES` and `parseSourceFile` (encapsulating `getScriptKind`) in `scripts/lib/registry-scan.mjs`.
   - Enforce unused npm `dependencies`/`devDependencies` detection in `validateManifestDependencySync`, `examples/` internal split-module (`*-core`/`*-parts`/`*-root`/`*-items`) import bans in `validateLayerImport`, `registry/base/lib/` coverage in `validateNoBaseUiDataSelectedVariant`, expanded overlay shell `data-slot` override bans, and a static ADR-0010 CSS guard (`validateHeaderAndIndicatorCssInvariants`, banning `transition-all`, `scaleX`, and `scaleY` in header/nav-indicator modules).
   - Add `facet-items` and `responsive-filters` rules plus `strictRuleKeys: true` to `validateCapabilityIsolation`, enforce `forbidAllNonReactPackages: true` on `use-async-facet-items` and `use-virtual-facet-list`, and derive `PRECUSTOMIZED_HOST_PRIMITIVES` dynamically from `assembleRegistryObject()` in `scripts/verify-cli-install.mjs`.
   - Centralize shared browser test helpers (`parsePx`, `scrollElementTo`, `scrollWindowTo`) in `tests/setup/browser-helpers.ts`.

## Consequences

- Every core module across both ecosystems has one authoritative implementation, clean unidirectional layer placement, zero dead contexts/re-exports, and deterministic runtime behavior across live **Breakpoint** swaps, async pagination, scroll batching, and focus lifecycle edge cases.
- Future edits violating manifest dependency hygiene, capability isolation, layer imports, overlay `data-slot` preservation, or ADR-0010 CSS guarantees fail immediately at `pnpm check:t1`.
