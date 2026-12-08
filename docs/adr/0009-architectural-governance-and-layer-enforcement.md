# ADR-0009: Architectural Governance, Canonical Shared Primitives, and Machine-Enforced Layer Invariants

- **Status:** Accepted (layer boundary extended to `packages/time/ <- registry/base/` and stock-first/RSC static gates by [ADR-0015](0015-standalone-time-package-and-stock-first-registry.md); extended to workspace-wide zero-Radix/lockfile checks, relocated pure `apps/docs/src/playgrounds/` guards, `.mdx`-only `30/30` doc alignment, and retirement of `dev/` by [ADR-0016](0016-static-docs-site-and-multi-style-preview.md))
- **Date:** 2026-12-02
- **Related:** [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0004](0004-registry-architecture-and-verification.md), [ADR-0006](0006-action-sheet-primitives-and-nested-submenu-navigation.md), [ADR-0013](0013-architectural-entropy-normalization-and-enforceable-invariants.md), [ADR-0015](0015-standalone-time-package-and-stock-first-registry.md), [ADR-0016](0016-static-docs-site-and-multi-style-preview.md)

## Context

Across Tiers 1–3, `shadcn-extended` grew to 52 registry items and 20 public responsive components organized under domain subdirectories (`registry/base/ui/{foundation,overlays,menus,pickers,navigation}/`). That growth introduced several classes of architectural entropy:

1. **Duplicated build & verification tooling:** `scripts/build-registry.mjs`, `scripts/check-registry-invariants.mjs`, `scripts/lib/capability-isolation.mjs`, `scripts/deslop-please.mjs`, and `scripts/verify-cli-install.mjs` each carried separate copies of `ROOT_DIR`, import-specifier regexes, recursive file walkers, and package matchers.
2. **Unenforced layer direction & manifest drift:** Neither `check-registry-invariants.mjs` nor `check:t1` verified that `registry/base/` layers obeyed unidirectional imports (`lib/ <- hooks/ <- ui/ <- examples/`), that every authored file belonged to a manifest, that nested UI files declared `@ui/<basename>` install targets, or that each manifest's `registryDependencies` and `dependencies` matched its actual direct imports.
3. **Duplicated surface-dispatch and menu boilerplate:**
   - `ResponsiveDropdownMenu`, `ResponsiveContextMenu`, `ResponsiveMenubar`, and `ResponsiveActionBar`'s Overflow menu each duplicated ~16 surface-dispatching menu sub-components (`Group`, `Label`, `Item`, `CheckboxItem`, `RadioGroup`, `RadioItem`, `Separator`, `Shortcut`, `Sub`, `SubTrigger`, `SubContent`, `Header`, `Title`, `Description`, `Footer`, `Close`).
   - Six adapted roots (`ResponsiveCombobox`, `ResponsiveSelect`, `ResponsiveFilters`, `ResponsiveActionBar`, `ResponsiveNavigationMenu`, `ResponsiveInspector`) each duplicated the `<Drawer>` / `<Sheet>` root switch and prop forwarding.
   - `ResponsiveActionBar` and `ResponsiveInspector` duplicated native-surface `actionsRef` and synthetic `onOpenChangeComplete` wiring.
   - Multiple overlays duplicated Stage-2 surface resolution, anchored-native trigger guards, vertical snap-point checks, and plain-text extraction.
4. **Duplicated browser test scaffolding:** 26 Playwright component suites each copied `nextFrames`, `resetEmulation`, `dispatchTouchTap`, `dispatchTouchDrag`, `emulateCoarseTouch`, `emulateFineDesktop`, and `isScrollUnlocked`, and 3 unit tests copied `collectTransitiveRegistryDeps`.

## Decision

1. **Single Authoritative Script Scanning Utility (`scripts/lib/registry-scan.mjs`):**
   - Consolidate `ROOT_DIR`, `INTERNAL_GITHUB_PREFIX`, `BARREL_FILENAMES`, `SOURCE_EXTENSIONS_RE`, `isPackageMatch`, `getNpmPackageName`, `walkFiles`, and TypeScript AST-based `extractImportSpecifiers` into `scripts/lib/registry-scan.mjs` (typed via `scripts/lib/registry-scan.d.mts`).
   - Every build, invariant, capability-isolation, structural-lint, and CLI verification script consumes this single module rather than maintaining regexes or directory walkers.

2. **Machine-Enforced Layer, Manifest, and Structural Gates in `pnpm check:t1`:**
   - Wire `pnpm deslop` (`scripts/deslop-please.mjs`) directly into `pnpm check:t1` so `module-cycle`, `tangle`, `field-leak`, `shallow-module`, `long-file`, and `wide-directory` cannot regress silently.
   - Extend `scripts/check-registry-invariants.mjs` with three static validators enforced on every `pnpm registry:check` / `pnpm check:t1`:
     - `validateLayerImport`: enforces unidirectional `lib/ <- hooks/ <- ui/ <- examples/` dependencies and forbids relative imports inside `registry/base/` (all authored cross-file imports must use `@/` aliases for `shadcn` `transformImport`).
     - `validateManifestFilesCoverage`: rejects orphan authored files, undiscovered manifests, and nested `registry/base/ui/<group>/*.tsx` files missing an explicit `@ui/<basename>.tsx` target.
     - `validateManifestDependencySync`: verifies that every direct `@/*` internal import and npm dependency is declared in the owning manifest, rejects versioned forbidden npm packages, and rejects unused stock host or internal `registryDependencies`.
   - Extend `tests/unit/registry/registry-docs.test.ts` to dynamically verify that every public `registry:ui` manifest ships strict `.mdx`-only documentation (`docs/components/<name>.mdx`, `30 === 30` per [ADR-0016](0016-static-docs-site-and-multi-style-preview.md)) and is indexed exclusively via `.mdx` links in both `public/llms.txt` and `README.md`.

3. **Canonical Runtime & UI Abstractions (Zero Duplicated Surface Dispatch):**
   - **Core Engine (`registry/base/lib/responsive-engine.ts` + `registry/base/hooks/use-responsive-surface.ts`):** Canonical `isEdgeDirection`, `SurfaceKind`, `normalizeSurfaceKind`, `resolveAdaptedSurfaceVariant`, `compileBreakpointCascade`, `createBreakpointConfigCache`, and `useCompiledBreakpointValue`.
   - **Overlay Runtime (`registry/base/lib/responsive-overlay-helpers.ts` + `registry/base/ui/foundation/responsive-overlay.tsx`):** Canonical `ResponsiveAdaptedOverlayRoot`, `ResponsiveAdaptedOverlayHeader/Title/Description/Footer/Close/Trigger`, `ResponsiveOverlayCloseButton`, `ResponsiveSheetContentShell`, `useOverlaySurfaceHandles`, `useNativeOverlayLifecycle`, `useAnchoredNativeTriggerGuard`, `useDevPostOpenCheck`, `resolveForcedNativeNonModal`, `DEFAULT_OVERLAY_CLOSE_ICON`, `extractPlainText`, and `isOpenTriggerKey`.
   - **Menu Parts Factory (`registry/base/ui/foundation/responsive-menu-parts.tsx` & `responsive-action-sheet-core.tsx`, packaged inside `responsive-action-sheet`):** Canonical `createResponsiveMenuParts` (`responsive-menu-parts.tsx`) and `useMenuAdaptedOpenChangeHandlers` (`responsive-action-sheet-core.tsx`, re-exported from `responsive-action-sheet.tsx`) parameterized via dependency injection over native menu primitives (zero `@base-ui/react/menu` imports, preserving [ADR-0006](0006-action-sheet-primitives-and-nested-submenu-navigation.md) isolation) used by `ResponsiveDropdownMenu`, `ResponsiveContextMenu`, `ResponsiveMenubar`, and `ResponsiveActionBar` Overflow.
   - **Picker Helpers (`registry/base/lib/responsive-picker-focus.ts` + `registry/base/ui/foundation/responsive-picker-frame.tsx`):** Canonical `hasLabelProp`, `hasValueProp`, and `flattenLabeledItems`.
   - **Core/Wrapper Split Hygiene:** When a large component is split into `*-core.tsx` / `*-root.tsx` + wrapper `.tsx`, keep sub-component-only constants, icons, helper types, and JSX render props inside the wrapper so core files own only shared state, root orchestration, and contracts.

4. **Shared Test & Showcase Infrastructure:**
   - Centralize Playwright CDP/emulation helpers in `tests/setup/browser-helpers.ts` (`nextFrames`, `resetEmulation`, `emulateCoarseTouch`, `emulateFineDesktop`, `dispatchTouchTapAt`, `dispatchTouchTap`, `dispatchTouchDrag`, `isScrollUnlocked`, `waitForSettledOpacity`, `waitForNoEndingOverlays`), settle finite running CSS animations in `tests/setup/axe.ts` (`runAxe` / `runPortalAxe`), and consume `resolveTransitiveRegistryGraph` in registry unit tests.
   - Replace the legacy `dev/` showcase with `@shadcn-extended/docs` (`apps/docs/src/playgrounds/` pure playground modules enforced router/Fumadocs-free by `scripts/check-registry-invariants.mjs` plus a lean test-only 30-demo smoke fixture in `tests/components/foundation/showcase-smoke.test.tsx`, per [ADR-0016](0016-static-docs-site-and-multi-style-preview.md)), while scoping demo form/field IDs with React `useId()`.

## Consequences

- **Anti-regression by default:** Adding a cross-layer import, orphan file, missing manifest dependency, unused stock host primitive, undocumented public component, or module cycle fails `pnpm check:t1` immediately.
- **High locality of change:** Updating adapted Drawer/Sheet root forwarding, menu-to-Action-Sheet surface dispatch, or CDP touch emulation happens in one canonical module instead of 4–26 call sites.
- **No external contract churn:** All public component exports, registry item names, capability-isolation boundaries ([ADR-0004](0004-registry-architecture-and-verification.md)), and CLI install targets remain unchanged.
