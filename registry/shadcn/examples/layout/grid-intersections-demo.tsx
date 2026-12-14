"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"
import {
  GRID_INTERSECTIONS_FINISHES,
  GridIntersections,
  type GridIntersectionsFinish,
} from "@/components/ui/shadcn-extended/grid-intersections"

const FINISH_LABELS: Readonly<Record<GridIntersectionsFinish, string>> = {
  crosshair: "Crosshair",
  dots: "Dots",
  brackets: "Brackets",
  extend: "Extend",
  crop: "Crop",
  none: "None",
}

export function GridIntersectionsDemo() {
  const [finish, setFinish] = useState<GridIntersectionsFinish>("crosshair")
  const [mixedCorners, setMixedCorners] = useState(true)

  return (
    <div className="flex w-full max-w-2xl flex-col gap-5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="GridIntersections automatic finish"
          className="flex flex-wrap items-center gap-1.5"
        >
          {GRID_INTERSECTIONS_FINISHES.map((option) => (
            <Button
              key={option}
              size="sm"
              variant={finish === option ? "default" : "outline"}
              aria-pressed={finish === option}
              onClick={() => setFinish(option)}
            >
              {FINISH_LABELS[option]}
            </Button>
          ))}
        </div>

        <Button
          size="sm"
          variant="outline"
          aria-pressed={mixedCorners}
          onClick={() => setMixedCorners((prev) => !prev)}
        >
          {mixedCorners ? "Corner crop: on" : "Corner crop: off"}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-medium text-foreground">
            Opted-in Grid (client detector active)
          </h4>
          <p className="text-xs text-muted-foreground">
            Mounts one shared observer after hydration. Switching finishes or
            corner priority reuses cached intersections with zero extra reads.
          </p>
          <div className="p-2 text-primary">
            <Grid
              columns={3}
              rows={2}
              cornerMarks={mixedCorners ? "crop" : "none"}
            >
              <GridCell>
                <div className="p-3">
                  <p className="text-xs font-medium text-foreground">Track A</p>
                </div>
              </GridCell>
              <GridCell>
                <div className="p-3">
                  <p className="text-xs font-medium text-foreground">Track B</p>
                </div>
              </GridCell>
              <GridCell pattern="hatched">
                <div className="p-3">
                  <p className="text-xs font-medium text-foreground">Hatched</p>
                </div>
              </GridCell>
              <GridCell>
                <div className="p-3">
                  <p className="text-xs font-medium text-foreground">Track D</p>
                </div>
              </GridCell>
              <GridCell colSpan={2}>
                <div className="p-3">
                  <p className="text-xs font-medium text-foreground">
                    Two-column panel
                  </p>
                </div>
              </GridCell>
              <GridMark x={2} y={2} finish="dots" />
              <GridIntersections finish={finish} />
            </Grid>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-medium text-foreground">
            Plain Grid (zero detector work)
          </h4>
          <p className="text-xs text-muted-foreground">
            Without GridIntersections, sibling grids render pure CSS guides and
            corner marks with zero observers or geometry reads.
          </p>
          <div className="p-2">
            <Grid columns={3} rows={2} cornerMarks="brackets">
              <GridCell>
                <div className="p-3">
                  <p className="text-xs font-medium text-foreground">
                    Static 1
                  </p>
                </div>
              </GridCell>
              <GridCell>
                <div className="p-3">
                  <p className="text-xs font-medium text-foreground">
                    Static 2
                  </p>
                </div>
              </GridCell>
              <GridCell pattern="dotted">
                <div className="p-3">
                  <p className="text-xs font-medium text-foreground">Dotted</p>
                </div>
              </GridCell>
              <GridCell>
                <div className="p-3">
                  <p className="text-xs font-medium text-foreground">
                    Static 4
                  </p>
                </div>
              </GridCell>
              <GridCell colSpan={2}>
                <div className="p-3">
                  <p className="text-xs font-medium text-foreground">
                    Unmeasured sibling
                  </p>
                </div>
              </GridCell>
            </Grid>
          </div>
        </div>
      </div>
    </div>
  )
}
