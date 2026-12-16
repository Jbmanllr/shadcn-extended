import { Fragment } from "react"
import { describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"

import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"
import { GridIntersections } from "@/components/ui/shadcn-extended/grid-intersections"

import { nextFrames } from "../../setup/browser-helpers"
import { editGridDraft, winningMarkIds } from "../../setup/layout/grid-draft"
import { checkGridIntersections } from "../../setup/layout/grid-intersections-budget"
import { trackGridIntersectionsReads } from "../../setup/layout/grid-intersections-reads"

function Group() {
  return Array.from({ length: 12 }, (_, index) => (
    <GridCell key={index}>{index}</GridCell>
  ))
}

const field = (
  <GridCell key="cell">
    <input aria-label="Draft" defaultValue="Note" />
  </GridCell>
)
const leading = <GridMark key="mark" id="leading" x={2} y={2} />

function mixed(first: boolean, guideRows?: number) {
  return (
    <div style={{ width: 520 }}>
      <Grid
        columns={{ base: 2, md: 4 }}
        guideRows={guideRows}
        style={{ gridAutoRows: "40px" }}
      >
        Text
        <span>Label</span>
        <Fragment key="fields">{[[field, first && leading]]}</Fragment>
        <Group />
        <Fragment key="tail">
          <GridCell key="cell" colStart={3} colSpan={2} rowStart={1} solid>
            Tail
          </GridCell>
          <GridMark key="mark" id="next" x={2} y={2} />
        </Fragment>
        <GridMark id="missing" x={2} y={12} />
        <GridIntersections />
      </Grid>
    </div>
  )
}

describe("Grid Declaration Order", () => {
  it.each([undefined, 12])(
    "releases both starts, then restores only the trailing cut across grouped cells (guideRows=%s)",
    async (guideRows) => {
      const view = await render(mixed(true, guideRows))
      const grid = view.container.querySelector('[data-slot="grid"]')!
      const host = view.container.firstElementChild
      if (!(host instanceof HTMLElement)) throw Error("Missing host")
      const checkDraft = editGridDraft(grid)
      const solid = view.getByText("Tail").element()
      for (const width of [520, 360, 520]) {
        host.style.width = width + "px"
        await nextFrames(4)
        checkDraft()
        const wide = width === 520
        const style = getComputedStyle(solid)
        expect([style.gridColumnStart, style.gridRowStart]).toEqual(
          wide ? ["3", "1"] : ["auto", "auto"],
        )
        expect(solid.getBoundingClientRect().width).toBeCloseTo(
          wide ? width / 2 : width,
          1,
        )
        const cuts = [
          ...grid.querySelectorAll('[data-slot="grid-cell"]'),
        ].filter(
          (cell) => getComputedStyle(cell, "::before").content !== "none",
        )
        expect(cuts).toEqual(wide ? [solid] : [])
        const neighbor = grid.querySelector(
          '[data-axis="vertical"][data-line="2"]',
        )!
        expect(neighbor.getBoundingClientRect().height).toBeGreaterThan(0)
        if (wide) {
          const crossing = grid.querySelector(
            '[data-axis="vertical"][data-line="4"][data-seg-start="edge"]',
          )!
          expect(crossing.getBoundingClientRect().height).toBe(0)
        }
        expect(winningMarkIds(grid)).toEqual(["leading"])
        // 15 single slots plus the two-column tail. The hint adds no tracks.
        expect(grid.getBoundingClientRect().height).toBe(wide ? 200 : 360)
        expect(grid.querySelector('[data-point="1:5"]')).not.toBeNull()
        const boundary = grid.querySelector(
          guideRows
            ? '[data-axis="horizontal"][data-line="5"]'
            : '[data-axis="horizontal"][data-flow]',
        )!
        expect(boundary.getBoundingClientRect().height).toBeGreaterThan(0)
      }
      await view.unmount()
    },
  )

  it("clamps effective span and suspends vertical cut at 3 columns, releases starts at 2 columns, and recovers cleanly at 4 columns (4->3->2->4)", async () => {
    const view = await render(
      <div style={{ width: 520 }}>
        <Grid
          columns={{ base: 2, sm: 3, md: 4 }}
          style={{ gridAutoRows: "40px" }}
        >
          {field}
          <GridCell>B</GridCell>
          <GridCell solid colStart={3} rowStart={1} colSpan={2}>
            Span
          </GridCell>
          <GridCell>C</GridCell>
          <GridCell>D</GridCell>
        </Grid>
      </div>,
    )
    const grid = view.container.querySelector('[data-slot="grid"]')!
    const host = view.container.firstElementChild
    if (!(host instanceof HTMLElement)) throw Error("Missing host")
    const checkDraft = editGridDraft(grid)
    const solid = view.getByText("Span").element()

    const cases = [
      {
        width: 520,
        starts: ["3", "1"],
        expectedWidth: 520 / 2,
        cutActive: true,
        gridHeight: 80,
      },
      {
        width: 420,
        starts: ["3", "1"],
        expectedWidth: 420 / 3,
        cutActive: false,
        gridHeight: 80,
      },
      {
        width: 360,
        starts: ["auto", "auto"],
        expectedWidth: 360,
        cutActive: false,
        gridHeight: 120,
      },
      {
        width: 520,
        starts: ["3", "1"],
        expectedWidth: 520 / 2,
        cutActive: true,
        gridHeight: 80,
      },
    ] as const

    for (const step of cases) {
      host.style.width = step.width + "px"
      await nextFrames(4)
      checkDraft()
      const style = getComputedStyle(solid)
      expect([style.gridColumnStart, style.gridRowStart]).toEqual(step.starts)
      expect(solid.getBoundingClientRect().width).toBeCloseTo(
        step.expectedWidth,
        1,
      )
      expect(grid.getBoundingClientRect().height).toBe(step.gridHeight)
      const beforeContent = getComputedStyle(solid, "::before").content
      if (step.cutActive) {
        expect(beforeContent).not.toBe("none")
        const crossing = grid.querySelector(
          '[data-axis="vertical"][data-line="4"][data-seg-start="edge"]',
        )!
        expect(crossing.getBoundingClientRect().height).toBe(0)
        const below = grid.querySelector(
          '[data-axis="vertical"][data-line="4"][data-seg-start="gutter"]',
        )!
        expect(below.getBoundingClientRect().height).toBeGreaterThan(0)
      } else {
        expect(beforeContent).toBe("none")
        if (step.width === 420) {
          const line3 = grid.querySelector(
            '[data-axis="vertical"][data-line="3"]',
          )!
          expect(line3.getBoundingClientRect().height).toBeGreaterThan(0)
        }
      }
      const line2 = grid.querySelector('[data-axis="vertical"][data-line="2"]')!
      expect(line2.getBoundingClientRect().height).toBeGreaterThan(0)
    }

    await view.unmount()
  })

  it.each(["mixed", "mark-only"] as const)(
    "reuses intersections and keeps the draft after removing the winner (%s)",
    async (layout) => {
      const fixture = (first: boolean) =>
        layout === "mixed" ? (
          mixed(first)
        ) : (
          <Grid columns={3} rows={2} style={{ width: 520, height: 120 }}>
            <Fragment key="priority">{first && leading}</Fragment>
            <Fragment key="field">
              {[
                [
                  field,
                  <GridMark
                    key="mark"
                    id="next"
                    x={{ base: 1, md: 2 }}
                    y={2}
                  />,
                ],
              ]}
            </Fragment>
            <GridIntersections />
          </Grid>
        )
      const tracker = trackGridIntersectionsReads()
      try {
        const view = await render(fixture(true))
        await tracker.waitFrames(4)
        const grid = view.container.querySelector('[data-slot="grid"]')!
        const checkDraft = editGridDraft(grid)
        expect(winningMarkIds(grid)).toEqual(["leading"])
        if (layout === "mark-only")
          expect(grid.parentElement).toBe(view.container)
        tracker.reset()
        await view.rerender(fixture(false))
        await tracker.waitFrames(4)
        const snap = tracker.snapshot(grid)
        checkGridIntersections("PriorityGrid", layout, {
          priorityReads: snap.totalReads,
          priorityRecalculations: snap.rafExecuted,
          priorityNewObservers: snap.newObserversCreated,
        })
        expect(winningMarkIds(grid)).toEqual(["next"])
        checkDraft()
        await view.unmount()
      } finally {
        tracker.restore()
      }
    },
  )
})
