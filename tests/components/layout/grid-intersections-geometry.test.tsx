import { Profiler } from "react"
import { describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"

import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"
import { GridIntersections } from "@/components/ui/shadcn-extended/grid-intersections"

import { nextFrames } from "../../setup/browser-helpers"
import { checkGridIntersections } from "../../setup/layout/grid-intersections-budget"
import { trackGridIntersectionsReads } from "../../setup/layout/grid-intersections-reads"

describe("GridIntersections geometry and priority", () => {
  it.each([
    [0, true],
    [3, true],
    [3, false],
  ] as const)(
    "reuses geometry as marks enter and leave a flat keyed list of %i cells with guides=%s",
    async (count, guides) => {
      const tracker = trackGridIntersectionsReads()
      try {
        const fixture = (marked: boolean) => (
          <Grid
            data-testid="flat"
            guides={guides}
            columns={3}
            rows={1}
            style={{ width: 400, height: 120 }}
          >
            {[
              ...Array.from({ length: count }, (_, i) => (
                <GridCell key={i}>
                  <input defaultValue="Note" />
                </GridCell>
              )),
              ...(marked
                ? [<GridMark key="mark" x={guides ? 2 : 1} y={1} />]
                : []),
              <GridIntersections key="detector" />,
            ]}
          </Grid>
        )
        const view = await render(fixture(false))
        await tracker.waitFrames(4)
        const grid = view.getByTestId("flat").element()
        const input = grid.querySelector("input")
        input?.focus()
        input?.setSelectionRange(1, 3)
        for (const marked of [true, false, true, false]) {
          tracker.reset()
          await view.rerender(fixture(marked))
          await tracker.waitFrames(3)
          expect(grid.querySelectorAll("[data-point]")).toHaveLength(
            (guides ? 8 : 4) - Number(marked),
          )
          if (input) {
            expect(document.activeElement).toBe(input)
            expect([input.selectionStart, input.selectionEnd]).toEqual([1, 3])
          }
          const snap = tracker.snapshot(grid)
          checkGridIntersections("PriorityGrid", "flat-list", {
            priorityReads: snap.totalReads,
            priorityRecalculations: snap.rafExecuted,
            priorityNewObservers: snap.newObserversCreated,
          })
        }
        await view.unmount()
      } finally {
        tracker.restore()
      }
    },
  )

  it("resolves percentage gaps against the content box on both axes", async () => {
    const view = await render(
      <Grid
        data-testid="percentage"
        columns={2}
        rows={2}
        style={{ width: 300, height: 200, columnGap: "10%", rowGap: "20%" }}
      >
        <GridIntersections />
      </Grid>,
    )
    const grid = view.getByTestId("percentage").element() as HTMLElement
    for (const width of [300, 400, 300]) {
      grid.style.width = width + "px"
      grid.style.padding = width === 400 ? "10px" : "0"
      await nextFrames(4)
      const point = grid
        .querySelector('[data-point="2:2"]')!
        .getBoundingClientRect()
      const box = grid.getBoundingClientRect()
      expect(point.left - box.left).toBeCloseTo(width / 2, 1)
      expect(point.top - box.top).toBeCloseTo(100, 1)
    }
    await view.unmount()
  })

  it("centers marks on aligned tracks with free space on both axes", async () => {
    const view = await render(
      <Grid
        data-testid="aligned"
        columns={3}
        rows={2}
        style={{
          width: 400,
          height: 200,
          gridTemplateColumns: "100px 100px 100px",
          border: "2px solid transparent",
          gridTemplateRows: "40px 40px",
        }}
      >
        <GridIntersections />
      </Grid>,
    )
    const grid = view.getByTestId("aligned").element() as HTMLElement
    for (const alignment of ["center", "end", "start", "center"]) {
      grid.style.placeContent = alignment
      await nextFrames(4)
      const point = grid
        .querySelector('[data-point="2:2"]')!
        .getBoundingClientRect()
      const line = (axis: string) =>
        grid
          .querySelector('[data-axis="' + axis + '"][data-line="2"]')!
          .getBoundingClientRect()
      const v = line("vertical")
      const h = line("horizontal")
      expect(point.left).toBeCloseTo(v.left + v.width / 2, 1)
      expect(point.top).toBeCloseTo(h.top + h.height / 2, 1)
    }
    await view.unmount()
  })

  it("follows classes that move tracks at the same size while leaving paint-only updates idle", async () => {
    const tracker = trackGridIntersectionsReads()
    try {
      const view = await render(
        <>
          <style>{`
            .leading {padding-left:40px}
            .trailing {padding-right:40px}
            .dim {--guide-opacity:0; color:var(--primary)}
            .narrow {grid-template-columns:150px 50px 100px}
            .wide {grid-template-columns:150px 100px 50px}
          `}</style>
          <Grid
            data-testid="moved"
            columns={3}
            rows={2}
            style={{ width: 300, height: 200 }}
          >
            <GridIntersections />
          </Grid>
        </>,
      )
      const grid = view.getByTestId("moved").element()
      for (const name of [
        "leading",
        "trailing",
        "leading",
        "narrow",
        "wide",
        "narrow",
      ]) {
        grid.setAttribute("class", name)
        await tracker.waitFrames(4)
        const point = grid
          .querySelector('[data-point="3:2"]')!
          .getBoundingClientRect()
        const guide = grid
          .querySelector('[data-axis="vertical"][data-line="3"]')!
          .getBoundingClientRect()
        expect(point.left).toBeCloseTo(guide.left + guide.width / 2, 1)
      }
      tracker.reset()
      grid.classList.add("dim")
      await tracker.waitFrames(4)
      const snap = tracker.snapshot(grid)
      expect([
        snap.totalReads,
        snap.rafExecuted,
        snap.newObserversCreated,
      ]).toEqual([0, 0, 0])
      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("tracks aligned guides after an opaque group and direct cells", async () => {
    function Group() {
      return Array.from({ length: 8 }, (_, i) => (
        <GridCell key={i} style={{ height: 20 }} />
      ))
    }
    const view = await render(
      <Grid
        data-testid="grouped"
        columns={2}
        style={{
          width: 300,
          height: 200,
          gridTemplateColumns: "100px 100px",
          gridAutoRows: "20px",
          placeContent: "center",
        }}
      >
        <Group />
        <GridCell />
        <GridCell />
        <GridIntersections />
      </Grid>,
    )
    const grid = view.getByTestId("grouped").element()
    await nextFrames(4)
    const point = grid
      .querySelector('[data-point="2:5"]')!
      .getBoundingClientRect()
    const box = grid.getBoundingClientRect()
    expect(point.left - box.left).toBeCloseTo(150, 1)
    expect(point.top - box.top).toBeCloseTo(130, 1)
    await view.unmount()
  })

  it("updates edge reservations without publishing unchanged frame points", async () => {
    let commits = 0
    const view = await render(
      <Grid
        data-testid="box"
        columns={1}
        rows={1}
        style={{ width: 300, height: 100 }}
      >
        <Profiler
          id="detector"
          onRender={() => {
            commits++
          }}
        >
          <GridIntersections />
        </Profiler>
      </Grid>,
    )
    const grid = view.getByTestId("box").element() as HTMLElement
    await nextFrames(4)
    expect(grid.querySelectorAll("[data-point]")).toHaveLength(4)
    const initial = commits
    for (const padding of ["10px", "0"]) {
      grid.style.padding = padding
      await nextFrames(4)
      expect.soft(commits).toBe(initial)
    }
    await view.unmount()
  })

  it("refreshes frame priority when a class moves the only track", async () => {
    const view = await render(
      <>
        <style>{".trailing-track {justify-content:end}"}</style>
        <Grid
          data-testid="aligned-single"
          columns={1}
          rows={1}
          style={{ width: 300, height: 100, gridTemplateColumns: "100px" }}
        >
          <GridMark x="end" y="start" />
          <GridIntersections />
        </Grid>
      </>,
    )
    const grid = view.getByTestId("aligned-single").element()
    for (const aligned of [true, false, true]) {
      grid.classList.toggle("trailing-track", aligned)
      await nextFrames(4)
      expect
        .soft(grid.querySelector('[data-point="2:1"]') === null)
        .toBe(aligned)
    }
    await view.unmount()
  })

  it("tracks both outer lines of a single aligned track without guides", async () => {
    const view = await render(
      <Grid
        data-testid="single"
        columns={1}
        rows={1}
        guides={false}
        style={{
          width: 300,
          height: 100,
          gridTemplateColumns: "100px",
          gridTemplateRows: "40px",
          placeContent: "end",
        }}
      >
        <GridMark x="end" y="end" />
        <GridMark x={1} y="end" />
        <GridIntersections />
      </Grid>,
    )
    const grid = view.getByTestId("single").element() as HTMLElement
    for (const [alignment, reserved] of [
      ["end", "2:2"],
      ["end start", "1:2"],
      ["center", null],
      ["flex-end", "2:2"],
    ] as const) {
      grid.style.placeContent = alignment
      await nextFrames(4)
      for (const key of ["1:2", "2:2"]) {
        expect
          .soft(
            grid.querySelector(`[data-point="${key}"]`) === null,
            alignment + key,
          )
          .toBe(key === reserved)
      }
    }
    await view.unmount()
  })

  it("reserves the end of the tracks only where it meets the frame", async () => {
    const tracker = trackGridIntersectionsReads()
    try {
      const fixture = (height: number, claim: boolean) => (
        <Grid
          data-testid="spare"
          columns={2}
          style={{ width: 300, height, gridAutoRows: "40px" }}
        >
          <GridCell rowSpan={2} />
          <GridCell />
          <GridCell />
          {claim && <GridMark x={2} y="end" />}
          <GridIntersections />
        </Grid>
      )
      const view = await render(fixture(200, false))
      const grid = view.getByTestId("spare").element()
      await tracker.waitFrames(4)
      tracker.reset()
      await view.rerender(fixture(200, true))
      await tracker.waitFrames(4)
      const snap = tracker.snapshot(grid)
      checkGridIntersections("PriorityGrid", "detached-end", {
        priorityReads: snap.totalReads,
        priorityRecalculations: snap.rafExecuted,
        priorityNewObservers: snap.newObserversCreated,
      })
      const point = () => grid.querySelector('[data-point="2:3"]')
      expect.soft(point()).not.toBeNull()
      for (const height of [80, 200]) {
        await view.rerender(fixture(height, true))
        await tracker.waitFrames(4)
        expect.soft(point() !== null).toBe(height > 80)
      }
      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("merges coincident rows and columns before applying manual priority", async () => {
    const tracker = trackGridIntersectionsReads()
    try {
      const fixture = (size: number, line?: number) => (
        <Grid
          data-testid="collapsed"
          columns={3}
          rows={3}
          style={{
            width: 300,
            gridTemplateRows: `40px ${size}px 40px`,
            gridTemplateColumns: `1fr ${size}px 1fr`,
          }}
        >
          <GridIntersections finish="brackets" />
          {line && <GridMark x={line} y={line} />}
        </Grid>
      )
      const view = await render(fixture(0))
      const grid = view.getByTestId("collapsed").element()
      await tracker.waitFrames(4)
      const points = () => grid.querySelectorAll("[data-point]")
      expect(points()).toHaveLength(9)
      expect(
        grid.querySelector('[data-point="2:2"]')?.getAttribute("data-arms"),
      ).toBe("trbl")
      for (const line of [2, 3, undefined]) {
        tracker.reset()
        await view.rerender(fixture(0, line))
        await tracker.waitFrames(3)
        expect(points()).toHaveLength(line ? 8 : 9)
        const snap = tracker.snapshot(grid)
        expect([
          snap.totalReads,
          snap.rafExecuted,
          snap.newObserversCreated,
        ]).toEqual([0, 0, 0])
      }
      for (const size of [0, 20, 0]) {
        await view.rerender(fixture(size, 3))
        await tracker.waitFrames(4)
        expect(points()).toHaveLength(size ? 15 : 8)
      }
      await view.unmount()
    } finally {
      tracker.restore()
    }
  })
})
