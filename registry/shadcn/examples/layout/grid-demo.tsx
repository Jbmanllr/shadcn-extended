import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"

export function GridDemo() {
  return (
    <div className="w-full max-w-xl space-y-4 p-3">
      <div className="bg-muted/30">
        <Grid
          columns={{ base: 1, sm: 2, md: 3 }}
          scopeClassName="w-full"
          cornerMarks="crosshair"
        >
          <GridCell
            colStart={{ base: "auto", md: 1 }}
            rowStart={{ base: "auto", md: 1 }}
            colSpan={{ base: 1, md: 2 }}
            solid
          >
            <div className="p-4">
              <h4 className="text-sm font-medium text-foreground">
                Responsive guides &amp; transparent clipping
              </h4>
              <p className="mt-1 text-xs text-muted-foreground">
                Reflows by host container width using native Tailwind v4 queries
                and clips interior guides over transparent surfaces when placed
                explicitly with solid.
              </p>
            </div>
          </GridCell>

          <GridCell pattern="hatched">
            <div className="p-4">
              <p className="text-xs font-medium text-foreground">
                Hatched slot
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Patterned without extra DOM nodes.
              </p>
            </div>
          </GridCell>

          <GridCell as="a" href="#grid-docs" className="block text-left">
            <span className="block h-full p-4 transition-colors hover:bg-muted/50">
              <span className="block text-xs font-medium text-foreground">
                Anchor cell
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">
                Native link semantics with required href.
              </span>
            </span>
          </GridCell>

          <GridCell colSpan={{ base: 1, md: 2 }} pattern="dotted">
            <div className="p-4">
              <p className="text-xs font-medium text-foreground">
                Auto-placed span
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Without solid, interior guides continue across the span.
              </p>
            </div>
          </GridCell>
        </Grid>
      </div>

      <Grid
        columns={3}
        rows={2}
        segmentedGuides="vertical"
        className="[--guide-vertical-inset:10px] [--guide-horizontal-style:dashed]"
      >
        <GridCell>
          <div className="p-3 text-xs text-muted-foreground">
            Segmented vertical
          </div>
        </GridCell>
        <GridCell>
          <div className="p-3 text-xs text-muted-foreground">
            10 px crossing inset
          </div>
        </GridCell>
        <GridCell>
          <div className="p-3 text-xs text-muted-foreground">
            Dashed horizontal
          </div>
        </GridCell>
        <GridCell>
          <div className="p-3 text-xs text-muted-foreground">Row 2 · Col 1</div>
        </GridCell>
        <GridCell>
          <div className="p-3 text-xs text-muted-foreground">Row 2 · Col 2</div>
        </GridCell>
        <GridCell>
          <div className="p-3 text-xs text-muted-foreground">Row 2 · Col 3</div>
        </GridCell>

        <GridMark x={2} y={2} finish="dots" />
        <GridMark x={4} y={3} />
      </Grid>
    </div>
  )
}
