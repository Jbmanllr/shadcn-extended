# ADR-0037: Resolve component inputs once at their owner

Decided on 2026-12-15. Applies to [Grid placement](0032-grid-guides.md), [Bar Behavior](0012-unified-4-edge-navbar-and-shared-bar-primitives.md), [Overlay Sessions](0020-overlay-session-continuity.md) and [Adaptive Composer Studio](#adaptive-composer-studio). The installation boundaries in [ADR-0019](0019-composable-adaptive-unification-and-wrapper-retirement.md) stay in force.

## Grid

A cell whose placement inherited a prototype property could hide part of a guide while remaining auto-placed. The clipping pass read the raw property again after the placement pass had ignored it.

[Declaration collection](../../registry/shadcn/ui/layout/grid/grid-declarations.ts) attaches the resolved cell to each cut candidate. [Clipping](../../registry/shadcn/ui/layout/grid/grid-clipping.ts) uses those values and the resolved column count. Both single-tier lookups and sequential scans use the same [cascade step](../../registry/shadcn/ui/layout/grid/grid-breakpoints.ts). Preserve the distinction between an omitted start and a specified start that resolves to automatic placement.

Repeating a single-tier lookup for every tier would revisit earlier tiers. The sequential pass advances once per tier and keeps the current values locally. It needs no per-cell arrays of starts and spans. The Grid owns its viewport and Container Breakpoint vocabulary independently of Core.

### Optional intersections

Parallel guides share track positions and insets. [Intersection geometry](../../registry/shadcn/ui/layout/grid-intersections/grid-intersections-geometry.ts) resolves both endpoints of a track interval before visiting parallel guides. A segmented guide uses the interval length. A continuous guide uses the full extent. Iterating over tracks first avoids an extra array of endpoint decisions.

Each line still has its own cuts. Coincident lines can contribute different arms to one point. Vertical guides stop at the declared columns. Preserve these distinctions when changing the shared calculation. The detector remains optional under [ADR-0036](0036-grid-intersection-cost-contract.md).

## Navbar

Each closed axis in the [Bar engine](../../registry/core/lib/navigation/bar-axis-engine.ts) has one list of accepted values. TypeScript derives the corresponding literal union and the parser validates unknown input against that list. A type annotation on a set only checked whether the listed values were valid. It could not detect a missing value.

Edge Direction already has a guard in Core. Keep shadow and offset independent even where their values coincide. The preset definitions still have to cover every preset, and edge-specific restrictions apply after parsing.

## Outside dismissal

[Outside dismissal](../../registry/core/hooks/use-overlay-outside-dismiss.ts) searches connected triggers in order. Check the inline element first. For each handle ID use the registered element, falling back to the document lookup if the element is absent. Stop at the first match. Looking up every trigger in advance would read the document even when the inline trigger matched.

The caller supplies the containment question. To identify an ancestor, ask whether its popup contains a descendant’s trigger. To exclude a trigger press, ask whether a trigger contains the event target. This keeps the two decisions explicit and adds no dependency on the optional handle implementation.

## Adaptive Composer Studio

The preview and exported TSX agree on the Drawer and Sheet close controls today, but each interprets missing settings independently. Define Studio defaults in the [catalog](../../apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-catalog.ts) for Edge Direction, popup alignment, swipe handle, corner close, footer close, Action Bar position and anchor.

Keep the editable [Surface Assignment](../../GLOSSARY.md#language) separate from the Effective Surface Settings. A missing Breakpoint inherits the whole assignment. An explicit assignment starts from its own Surface defaults even when it looks identical to the preceding one. Preserve temporarily unavailable settings across compatible content edits. For example, changing alignment while a native picker hides Footer Close must preserve the author's choice when the form returns. Reset to defaults replaces the assignment. Inherit removes it.

The editor and preview iframe each run the [model](../../apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-model.ts) on their own configuration. Apply defaults once during the existing Resolution Cascade. Reuse unchanged inherited settings without another Breakpoint pass or recalculation on preview renders. Keep grouping after resolution and live Breakpoint selection in the iframe. Leave overflow measurement unchanged.

Use the effective values for editor controls and summaries, grouping, preview and export. Equivalent settings create no transition. Presentation changes alone update the mounted Surface in place. Preserve content-specific actions and the opening Selection Commit policy under [ADR-0020](0020-overlay-session-continuity.md).

Keep the [generator downstream](0024-workspace-dependencies.md). It can omit a prop when the stock primitive supplies the intended value. Studio enables the swipe handle by default. [Nova's Drawer](../../src/components/ui/drawer.tsx) disables it, so the exported Drawer must request it explicitly.

## Evidence

For Studio, preserve the generated TSX for unchanged configurations. Extend the [paired browser journey](../../apps/docs/tests/browser/studio/studio-recipes.ts) to compare omitted settings, explicit defaults and overrides in the preview and copied example. Check the visible controls and a pending edit through resize, dismissal and reopening.

[Grid clipping](../../tests/unit/layout/grid-clipping.test.tsx) covers missing and inherited starts. [Bar axes](../../tests/unit/navigation/navbar/bar-axis-engine.test.ts) exercise runtime rejection and type constraints. [Stacked overlays](../../tests/unit/foundation/overlay/use-overlay-outside-dismiss.test.tsx) exercise connected triggers and document fallback. The [cost contracts](../testing.md#quality-register) are unchanged.
