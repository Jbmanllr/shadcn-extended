import { Grid, GridCell } from "@/components/ui/shadcn-extended/grid"

export function GridDemo() {
  return (
    <div className="w-full max-w-xl p-3">
      <Grid
        columns={{ base: 1, sm: 2, md: 3 }}
        scopeClassName="w-full"
        cornerMarks="crosshair"
      >
        <GridCell colSpan={{ base: 1, md: 2 }}>
          <div className="p-4">
            <h4 className="text-sm font-medium text-foreground">
              Responsive continuous guides
            </h4>
            <p className="mt-1 text-xs text-muted-foreground">
              Reflows by host container width using native Tailwind v4 queries
              while keeping one set of cells, frame, and interior boundaries.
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
      </Grid>
    </div>
  )
}
