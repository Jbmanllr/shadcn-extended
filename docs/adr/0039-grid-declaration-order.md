# ADR-0039: Keep Grid Declaration Order through planning and rendering

Accepted on 2026-12-15 as an amendment to [ADR-0022](0022-shared-path-cost-contracts.md#shared-paths). The [declaration module](../../registry/shadcn/ui/layout/grid/grid-declarations.ts) implements this decision. The [traversal checks](../testing.md#planned-grid-traversal-limits) run at T1.

At `66ce8b96`, Grid can walk its children four times. Given text, cell A, a mark, a component returning several cells and cell B, B is the fourth layout item and the second direct Grid Cell. Both positions are correct. Independent walks require each caller to know which children the others counted.

## One owner per Grid render

The declaration module in the base Grid owns [Grid Declaration Order](../../GLOSSARY.md#language). Collect cells and explicit marks together once. New features use that collection and return their decisions through the same module. Only the owner matches decisions to occurrences. A key can recur in another fragment and the same element can appear twice.

Keep separate counts for layout items, direct Grid Cells and explicit Grid Marks. An opaque group contributes one layout estimate. Its [guideRows](0032-grid-guides.md#guides-for-grouped-cells) hint can prepare guides without creating tracks. An invalid mark retains its place without claiming a point. Breakpoints used only by marks must leave layout tiers and the outer query scope unchanged.

Plan rows, [Guide Clipping](0037-resolve-component-inputs-once.md#grid) and [mark priority](0032-grid-guides.md#intersection-marks) before applying child changes together in at most one walk. Skip application when no child needs an update. Direct cells alongside an opaque group can need protection for fallback guides even without cuts or marks. A group alone has no direct cell to protect.

Preserve array nesting, fragment keys, unchanged branch references and the mounted content across updates. Flattening a singleton array when cloning a fragment can discard an edited field on a mark change. Reuse resolved descriptors and sparse assignments. Order tracking must add no per-cell work or allocations, even on a plain Grid.

Keep [corner drawing](0035-corner-mark-cost-contract.md) in `corner-marks` and [Automatic Intersection Detection](0036-grid-intersection-cost-contract.md) in the optional `grid-intersections` module. Preserve the existing [GR, CM and GI limits](../testing.md#enforced), including zero affected-cell geometry reads. A change in priority alone reuses the measured result.
