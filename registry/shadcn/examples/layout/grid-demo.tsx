import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"

export function GridDemo() {
  return (
    <div className="w-full max-w-xl p-3">
      <Grid columns={3} rows={2} cornerMarks="crosshair">
        <GridCell colSpan={2}>
          <div className="p-4">
            <h4 className="text-sm font-medium text-foreground">
              Continuous guides
            </h4>
            <p className="mt-1 text-xs text-muted-foreground">
              Native CSS Grid places cells while the Grid paints its frame and
              interior boundaries independently.
            </p>
          </div>
        </GridCell>

        <GridCell pattern="hatched">
          <div className="p-4">
            <p className="text-xs font-medium text-foreground">Hatched slot</p>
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

        <GridCell as="button" className="block w-full text-left">
          <span className="block h-full p-4 transition-colors hover:bg-muted/50">
            <span className="block text-xs font-medium text-foreground">
              Button cell
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Defaults to type=&quot;button&quot; inside forms.
            </span>
          </span>
        </GridCell>

        <GridCell pattern="dotted">
          <div className="p-4">
            <p className="text-xs font-medium text-foreground">Dotted slot</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Shared patterns style rules.
            </p>
          </div>
        </GridCell>

        <GridMark x={2} y={2} finish="dots" />
        <GridMark x={4} y={3} />
      </Grid>
    </div>
  )
}
