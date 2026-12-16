# ADR-0040: Preserve Grid internal module seams and static probe boundaries

Accepted on 2026-12-16. Applies to the base [Grid](0032-grid-guides.md) installation under `@ui/shadcn-extended/` ([ADR-0031](0031-shadcn-extended-ui-namespace.md)), complementing [ADR-0037](0037-resolve-component-inputs-once.md#grid) and [ADR-0039](0039-grid-declaration-order.md). Existing [Quality register](../testing.md#enforced) limits (`GR1`–`GR18`, `CM1`–`CM10`, `GI1`–`GI19`) stay unchanged, and [Automatic Intersection Detection](0036-grid-intersection-cost-contract.md) remains separate.

## Keep `grid-geometry.ts`, `grid-clipping.ts`, and `grid-guides.tsx` separate

Keep [grid-geometry.ts](../../registry/shadcn/ui/layout/grid/grid-geometry.ts), [grid-clipping.ts](../../registry/shadcn/ui/layout/grid/grid-clipping.ts), and [grid-guides.tsx](../../registry/shadcn/ui/layout/grid/grid-guides.tsx) as three distinct ESM modules behind `planGridGuides`.

- **Multiple runtime callers on geometry:** `grid-geometry.ts` owns pure numeric placement rules and row-ceiling estimation (`isColStartOutOfRange`, `clampColSpan`, `createTierCellCursor`, `buildTierGeometrySignature`, `collectRowEnds`, `estimateGridRowCeiling`) used at runtime by three callers—`grid-clipping.ts`, [grid-declarations.ts](../../registry/shadcn/ui/layout/grid/grid-declarations.ts), and `grid-guides.tsx`—plus axis types (`GridAxis`, `ResolvedGridAxis`) imported by [grid-parts.tsx](../../registry/shadcn/ui/layout/grid/grid-parts.tsx) and [grid.tsx](../../registry/shadcn/ui/layout/grid/grid.tsx).
- **Strict DAG acyclicity including `import type` edges:** [dependency-graph.mjs](../../scripts/dependency-graph.mjs) enforces an acyclic workspace import graph at T1 across both runtime and `import type` edges. `grid-guides.tsx` imports `type GridDeclarationSummary` from `grid-declarations.ts`, whereas `grid-declarations.ts` imports runtime placement rules from `grid-geometry.ts` and `import type { GridClippingPlan, GridCutCandidate }` from `grid-clipping.ts`. Folding either `grid-geometry.ts` or `grid-clipping.ts` into `grid-guides.tsx` closes a `grid-declarations.ts -> grid-guides.tsx -> grid-declarations.ts` cycle.
- **Non-test-only measurement seams for `GR1`, `GR7`, and `GR9`:** The [Quality register](../testing.md#enforced) enforces DOM-unobservable calculation ceilings whose excess produces byte-identical HTML: fixed row evaluations and unchanged-geometry reuse (`GR1`), zero guide geometry calculations on axes excluded by `guides` (`GR7`), and zero cut geometry calculations on axes without eligible cuts (`GR9`). Unit tests verify those counts and their `+1` negative controls through standard ESM boundaries on `estimateGridRowCeiling` (`grid-geometry.ts`) and `planGridClipping` / `partitionAxisGuideIntervals` (`grid-clipping.ts`). Keeping those module seams avoids test-only production hooks and avoids narrowing enforced counters, which requires [separate owner approval](../testing.md#changing-and-checking-limits).

### Considered options

- **X1a (merge all three modules into `grid-guides.tsx`):** Rejected. Creates a runtime and `import type` cycle with `grid-declarations.ts`, forces pure declaration collection to import JSX guide rendering, and collapses the `GR1`, `GR7`, and `GR9` ESM seams into intra-module calls.
- **X1b (merge only `grid-clipping.ts` into `grid-guides.tsx`):** Rejected. Even with `grid-guides.tsx` as the sole runtime caller of `grid-clipping.ts`, the `import type` edge from `grid-declarations.ts` still closes a T1 cycle unless **Guide Clipping** output types (`GridClippingPlan`, `GridCutCandidate`, `GridCellCutAssignment`) are scattered away from their implementation, and `GR9` calculation counters lose their non-test-only ESM seam.

## Isolate `grid-breakpoints.ts` from `grid-responsive.ts` and remove `grid-types.ts`

Split the consumer-editable breakpoint table from the internal responsive engine, and co-locate shared Grid types and prop resolvers with their owning modules instead of keeping a central `grid-types.ts` file.

- **[grid-breakpoints.ts](../../registry/shadcn/ui/layout/grid/grid-breakpoints.ts)** is a zero-import leaf module owning only the consumer-editable `GRID_BREAKPOINTS` Tailwind v4 utility table ([ADR-0032](0032-grid-guides.md#responsive-thresholds)), `GridBreakpointClasses`, and the breakpoint types derived from it (`GridResponsiveMode`, `GridContainerBreakpoint`, `GridViewportBreakpoint`, `GridModeBreakpoint`, `GridAnyBreakpoint`, `GridResponsiveObject`, `GridResponsiveValue`). Host edits that add custom **Container Breakpoint** or **Breakpoint** names stay isolated from internal Grid runtime logic.
- **[grid-responsive.ts](../../registry/shadcn/ui/layout/grid/grid-responsive.ts)** depends only on `grid-breakpoints.ts` and owns the internal **Resolution Cascade** and prop normalization engine (`resolveResponsiveProp`, `resolveGridResponsiveMode`, `resolveResponsiveColumns`, `resolveResponsiveRows`, `resolveResponsiveSpan`, `resolveResponsiveStart`, `advanceCascade`, `getModeBreakpointKeys`, `getBreakpointEntry`, `GridStartValue`, `ResolvedResponsive`, `warnGridDev`, `isFinitePositiveInt`).
- **Co-located ownership replacing `grid-types.ts`:** Rather than growing the flat `@ui/shadcn-extended/` install to 10 files or turning `grid-breakpoints.ts` / `grid-responsive.ts` into a type grab-bag, symbols previously centralized in `grid-types.ts` live with their domain owners:

| Owning module                                                             | Owned types and resolvers                                                                                                                                                     |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [grid-geometry.ts](../../registry/shadcn/ui/layout/grid/grid-geometry.ts) | `GridAxis`, `ResolvedGridAxis` (eliminates `grid-guides.tsx -> grid.tsx` `import type` cycle)                                                                                 |
| [grid-marks.tsx](../../registry/shadcn/ui/layout/grid/grid-marks.tsx)     | `GRID_DECORATION_MARKER`, `GridMarkFinish` alongside `GridMark` and `GridCollectedMarks`                                                                                      |
| [grid-parts.tsx](../../registry/shadcn/ui/layout/grid/grid-parts.tsx)     | `GRID_ELEMENTS`, `GridElement`, `GRID_CELL_ELEMENTS`, `GridCellElement`, `GridSolid`, `GridCellPattern`, `GridCellProps`, `resolveGridCellSolid`, plus private cell resolvers |
| [grid.tsx](../../registry/shadcn/ui/layout/grid/grid.tsx)                 | `GridFrame`, `GridGuides`, `GridCornerMarks`, `GridProps`, private `Grid` prop resolvers (`resolveGrid*`), and the public re-export barrel                                    |

This preserves the 9-file installed footprint in [grid.manifest.json](../../registry/shadcn/ui/layout/grid/grid.manifest.json) with zero dependency cycles.

## Narrow `hasConditionalCells` to a static Tailwind flow-removal boundary

Because **Grid Cell** elements start with zero padding ([ADR-0032](0032-grid-guides.md#grid-layout)), ordinary styled cells pass `className` (such as `p-4` or `overflow-hidden`) or non-hiding inline styles (such as `style={{ display: "flex" }}`). Treating any `className` or `style.display` as conditional disabled the CSS-only `activeRowCount` fast path across real-world styled grids, emitting `O(rows)` row-probe `<span>` nodes inside `[data-grid-gutter]` with inline `--_g-row-*` `anchor-size()` declarations and expanding `GridMark` `y="end"` candidate collection (`collectRowEnds`) from `O(1)` to `O(rows)` `[data-grid-mark-probe]` elements.

Use a static flow-removal boundary (**Option B1**) in `grid-declarations.ts` paired with explicit-`rows` probe skipping in `grid-guides.tsx`:

1. **Static flow-removal check (`grid-declarations.ts`):** Set `hasConditionalCells` for a direct child only when it has:
   - the HTML `hidden` attribute;
   - an inline `style` whose `display` is `"none"`, `"contents"`, or contains `var(`, or whose `position` is `"absolute"`, `"fixed"`, or contains `var(`; or
   - a whitespace-separated `className` token whose base utility—after stripping leading variant prefixes up to the last `:` outside `[...]` brackets (handling forms such as `data-[state=closed]:hidden`, `[&>*:first-child]:hidden`, and `md:[display:none]`) and any leading or trailing `!` important modifier—matches `hidden`, `contents`, `sr-only`, `absolute`, `fixed`, or an arbitrary `[display:...]` / `[position:...]` utility.

   Ordinary styling (`p-4`, `overflow-hidden`, `backface-hidden`, `relative`, `sticky`, `style={{ display: "flex" }}`) triggers zero probes.

2. **Explicit `rows` probe skip (`grid-guides.tsx`):** When `hasOpaqueChildren` is false and explicit `rows` matches the row ceiling at every declared layout tier, resolve `activeRows` to `var(--_grid-rows)` and emit zero row probes even when conditional cells are present. Hidden cells cannot remove explicit `grid-template-rows` tracks.

### Considered options

- **Keep blanket `className` trigger (Option A):** Rejected. Keeps custom semantic CSS classes covered, but makes `activeRowCount` unreachable on ordinary Tailwind grids, bloats styled grids and `y="end"` `[data-grid-mark-probe]` output to `O(rows)`, and still cannot detect parent selectors (`[&>*]:hidden`), attribute selectors, or imperative DOM hiding.
- **Allowlist of safe Tailwind utilities (Option B2):** Rejected. Copies a large regex grammar into consumer-installed `grid-declarations.ts`, goes stale with custom `@utility` rules, and misclassifies prefix-colliding custom classes.
- **Pure CSS row counting without probes (Option C):** Rejected. `sibling-count()` counts `display: none` elements, CSS selectors cannot query computed `display`, and an in-place guide spanning a missing line (`auto`) is indistinguishable from a track filling spare host height without an anchor on the following line.
- **Public `probeRows` / `conditionalCells` prop (Option D):** Rejected. Leaks CSS Anchor Positioning internals into `Grid`'s public API and either breaks idiomatic `className="hidden md:block"` by default or leaves ordinary styled grids slow.

### Consequences

Custom external CSS classes (for example semantic stylesheet classes, CSS Modules, or custom `@utility` definitions) that apply `display: none` outside Tailwind's flow-removal utilities are not statically detected by `hasConditionalCells`. In grids with spare block height, bottom padding combined with `segmentedGuides`, or `GridMark` `y="end"`, authors hiding cells must use the `hidden` attribute, Tailwind flow-removal utilities (`hidden`, `md:hidden`, `[display:none]`, `contents`, `sr-only`, `absolute`, `fixed`), inline flow-removing styles, explicit `rows`, or filter hidden cells in JSX / move bottom padding to a wrapper (documented in [Grid documentation](../components/grid.mdx) and [grid-parity.md](../testing/grid-parity.md#grid-follow-up-checks-2026-12-15)).
