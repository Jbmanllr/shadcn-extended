import { Profiler, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"

import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"
import { GridIntersections } from "@/components/ui/shadcn-extended/grid-intersections"

import { nextFrames } from "../../setup/browser-helpers"
import { checkGridIntersections } from "../../setup/layout/grid-intersections-budget"
import { trackGridIntersectionsReads } from "../../setup/layout/grid-intersections-reads"

afterEach(() => {
  vi.restoreAllMocks()
})

function queryAutoMarks(gridEl: Element): HTMLElement[] {
  const host = gridEl.querySelector(
    ':scope > [data-slot="grid-intersections"][data-active="true"]',
  )
  if (!host) return []
  return Array.from(
    host.querySelectorAll<HTMLElement>(
      ':scope > [data-slot="grid-intersection-mark"]',
    ),
  )
}

async function settleUntil(
  predicate: () => boolean,
  options: {
    readonly waitFrame?: () => Promise<void>
    readonly minFrames?: number
    readonly timeoutMs?: number
  } = {},
): Promise<void> {
  const {
    waitFrame = () => nextFrames(1),
    minFrames = 2,
    timeoutMs = 1500,
  } = options
  for (let i = 0; i < minFrames; i += 1) {
    await waitFrame()
  }
  const deadline = performance.now() + timeoutMs
  while (!predicate() && performance.now() < deadline) {
    await waitFrame()
  }
}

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
        const grid = view.getByTestId("flat").element()
        await settleUntil(
          () =>
            grid.querySelectorAll("[data-point]").length === (guides ? 8 : 4),
          { waitFrame: () => tracker.waitFrames(1), minFrames: 4 },
        )
        const input = grid.querySelector("input")
        input?.focus()
        input?.setSelectionRange(1, 3)
        for (const marked of [true, false, true, false]) {
          tracker.reset()
          await view.rerender(fixture(marked))
          await settleUntil(
            () =>
              grid.querySelectorAll("[data-point]").length ===
              (guides ? 8 : 4) - Number(marked),
            { waitFrame: () => tracker.waitFrames(1), minFrames: 3 },
          )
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
      await settleUntil(() => {
        const el = grid.querySelector('[data-point="2:2"]')
        if (!el) return false
        const pt = el.getBoundingClientRect()
        const rect = grid.getBoundingClientRect()
        return (
          Math.abs(pt.left - rect.left - width / 2) < 0.05 &&
          Math.abs(pt.top - rect.top - 100) < 0.05
        )
      })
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
      const line = (axis: string) =>
        grid
          .querySelector('[data-axis="' + axis + '"][data-line="2"]')!
          .getBoundingClientRect()
      await settleUntil(() => {
        const el = grid.querySelector('[data-point="2:2"]')
        if (!el) return false
        const pt = el.getBoundingClientRect()
        const vLine = line("vertical")
        const hLine = line("horizontal")
        return (
          Math.abs(pt.left - (vLine.left + vLine.width / 2)) < 0.05 &&
          Math.abs(pt.top - (hLine.top + hLine.height / 2)) < 0.05
        )
      })
      const point = grid
        .querySelector('[data-point="2:2"]')!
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
        await settleUntil(
          () =>
            tracker.whilePaused(() => {
              const ptEl = grid.querySelector('[data-point="3:2"]')
              const guideEl = grid.querySelector(
                '[data-axis="vertical"][data-line="3"]',
              )
              if (!ptEl || !guideEl) return false
              const pt = ptEl.getBoundingClientRect()
              const guideRect = guideEl.getBoundingClientRect()
              return (
                Math.abs(pt.left - (guideRect.left + guideRect.width / 2)) <
                0.05
              )
            }),
          { waitFrame: () => tracker.waitFrames(1) },
        )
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
    await settleUntil(() => {
      const el = grid.querySelector('[data-point="2:5"]')
      if (!el) return false
      const pt = el.getBoundingClientRect()
      const rect = grid.getBoundingClientRect()
      return (
        Math.abs(pt.left - rect.left - 150) < 0.05 &&
        Math.abs(pt.top - rect.top - 130) < 0.05
      )
    })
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
    await settleUntil(
      () => grid.querySelectorAll("[data-point]").length === 4,
      { minFrames: 4 },
    )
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
      await settleUntil(
        () =>
          grid.querySelectorAll("[data-point]").length > 0 &&
          (grid.querySelector('[data-point="2:1"]') === null) === aligned,
      )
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
      await settleUntil(
        () =>
          grid.querySelectorAll("[data-point]").length > 0 &&
          ["1:2", "2:2"].every(
            (key) =>
              (grid.querySelector(`[data-point="${key}"]`) === null) ===
              (key === reserved),
          ),
      )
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
      const point = () => grid.querySelector('[data-point="2:3"]')
      await settleUntil(() => point() !== null, {
        waitFrame: () => tracker.waitFrames(1),
        minFrames: 4,
      })
      tracker.reset()
      await view.rerender(fixture(200, true))
      await tracker.waitFrames(4)
      const snap = tracker.snapshot(grid)
      checkGridIntersections("PriorityGrid", "detached-end", {
        priorityReads: snap.totalReads,
        priorityRecalculations: snap.rafExecuted,
        priorityNewObservers: snap.newObserversCreated,
      })
      expect.soft(point()).not.toBeNull()
      for (const height of [80, 200]) {
        await view.rerender(fixture(height, true))
        await settleUntil(() => (point() !== null) === height > 80, {
          waitFrame: () => tracker.waitFrames(1),
        })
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
      const points = () => grid.querySelectorAll("[data-point]")
      await settleUntil(() => points().length === 9, {
        waitFrame: () => tracker.waitFrames(1),
        minFrames: 4,
      })
      expect(points()).toHaveLength(9)
      expect(
        grid.querySelector('[data-point="2:2"]')?.getAttribute("data-arms"),
      ).toBe("trbl")
      for (const line of [2, 3, undefined]) {
        tracker.reset()
        await view.rerender(fixture(0, line))
        await settleUntil(() => points().length === (line ? 8 : 9), {
          waitFrame: () => tracker.waitFrames(1),
          minFrames: 3,
        })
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
        await settleUntil(() => points().length === (size ? 15 : 8), {
          waitFrame: () => tracker.waitFrames(1),
        })
        expect(points()).toHaveLength(size ? 15 : 8)
      }
      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("follows actual cuts through container queries, CSS suspension, restoration and removal at fixed size", async () => {
    const tracker = trackGridIntersectionsReads()
    try {
      const fixture = (
        width: number,
        state?: "suspended" | "restored" | "removed" | "hidden",
      ) => (
        <div style={{ width }}>
          <Grid
            columns={{ base: 2, md: 2 }}
            rows={2}
            style={{ width: 200, height: 200 }}
            data-testid="cut"
            className={state === "restored" ? "[--grid-cut:none]" : undefined}
          >
            {state !== "removed" && (
              <GridCell
                colStart={{ base: "auto", md: 1 }}
                rowStart={1}
                colSpan={2}
                solid
                className={
                  state === "restored"
                    ? "[--grid-cut-vertical:active]"
                    : state === "suspended"
                      ? "[--grid-cut:none]"
                      : state === "hidden"
                        ? "hidden"
                        : undefined
                }
              />
            )}
            <GridIntersections finish="brackets" />
          </Grid>
        </div>
      )
      const view = await render(fixture(320))
      const grid = view.getByTestId("cut").element()
      const expectCut = async (clipped: boolean) => {
        await settleUntil(
          () =>
            queryAutoMarks(grid).length === (clipped ? 8 : 9) &&
            (grid.querySelector('[data-point="2:1"]') !== null) === !clipped &&
            grid
              .querySelector('[data-point="2:2"]')
              ?.getAttribute("data-arms") === (clipped ? "rbl" : "trbl"),
          { waitFrame: () => tracker.waitFrames(1), minFrames: 3 },
        )
        const guide = grid.querySelector(
          '[data-slot="grid-guide"][data-axis="vertical"]',
        )!
        const length = tracker.whilePaused(
          () => guide.getBoundingClientRect().height,
        )
        expect(length === 0).toBe(clipped)
        expect(queryAutoMarks(grid)).toHaveLength(clipped ? 8 : 9)
        expect(grid.querySelector('[data-point="2:1"]') !== null).toBe(!clipped)
        expect(
          grid.querySelector('[data-point="2:2"]')?.getAttribute("data-arms"),
        ).toBe(clipped ? "rbl" : "trbl")
        const snap = tracker.snapshot(grid)
        checkGridIntersections("Cuts", "changed", {
          affectedCellReads: snap.maxAffectedCellReads,
          calculationsPerFrame: snap.maxRafCallbacksPerFrame,
        })
        tracker.reset()
      }
      await expectCut(false)
      grid.classList.add("[--guide-opacity:0]", "[--frame-opacity:0]")
      await tracker.waitFrames(3)
      const opacity = tracker.snapshot(grid)
      expect(opacity.liveResizeObservers).toBe(1)
      checkGridIntersections("Cuts", "class-opacity", {
        opacityReads: opacity.totalReads,
        opacityRecalculations: opacity.rafExecuted,
        opacityNewObservers: opacity.newObserversCreated,
      })
      await view.rerender(fixture(500))
      await expectCut(true)
      await view.rerender(fixture(500, "suspended"))
      await expectCut(false)
      await view.rerender(fixture(500, "restored"))
      await expectCut(true)
      await view.rerender(fixture(320))
      await expectCut(false)
      await view.rerender(fixture(500))
      await expectCut(true)
      await view.rerender(fixture(500, "hidden"))
      await expectCut(false)
      await view.rerender(fixture(500))
      await expectCut(true)
      await view.rerender(fixture(500, "removed"))
      await expectCut(false)
      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("centers marks after gap and frame changes on an empty fixed-size grid", async () => {
    const view = await render(
      <Grid
        data-testid="geometry"
        columns={3}
        rows={2}
        style={{ width: 300, height: 160 }}
      >
        <GridIntersections />
      </Grid>,
    )
    const grid = view.getByTestId("geometry").element() as HTMLElement
    const x = (point: string) =>
      grid
        .querySelector('[data-point="' + point + '"]')!
        .getBoundingClientRect().left - grid.getBoundingClientRect().left
    const hasPoint = (point: string) =>
      grid.querySelector('[data-point="' + point + '"]') !== null
    await settleUntil(() => hasPoint("2:1") && Math.abs(x("2:1") - 100) < 0.05)
    expect(x("2:1")).toBeCloseTo(100, 1)
    grid.classList.add("gap-10")
    await settleUntil(
      () => hasPoint("2:1") && Math.abs(x("2:1") - 93.33) < 0.05,
    )
    const guide = grid
      .querySelector('[data-slot="grid-guide"][data-axis="vertical"]')!
      .getBoundingClientRect()
    expect(
      guide.left + guide.width / 2 - grid.getBoundingClientRect().left,
    ).toBeCloseTo(93.33, 1)
    expect(x("2:1")).toBeCloseTo(93.33, 1)
    for (const width of [2, 10, 2]) {
      grid.style.setProperty("--frame-width", width + "px")
      await settleUntil(
        () =>
          hasPoint("1:1") &&
          hasPoint("4:3") &&
          x("1:1") === width / 2 &&
          x("4:3") === 300 - width / 2,
      )
      expect(x("1:1")).toBe(width / 2)
      expect(x("4:3")).toBe(300 - width / 2)
    }
    grid.classList.remove("gap-10")
    await settleUntil(() => hasPoint("2:1") && Math.abs(x("2:1") - 100) < 0.05)
    expect(x("2:1")).toBeCloseTo(100, 1)
    await view.unmount()
  })

  it("keeps observing cells with custom data attributes alongside tier probes", async () => {
    const view = await render(
      <Grid
        data-testid="custom"
        columns={1}
        style={{ width: 300, height: 200, alignContent: "start" }}
      >
        <GridCell data-grid-mark-tiers="container:md" style={{ height: 40 }} />
        <GridCell style={{ height: 40 }} />
        <GridMark x={{ base: 1, md: 2 }} y={1} />
        <GridIntersections />
      </Grid>,
    )
    const grid = view.getByTestId("custom").element()
    const cell = grid.querySelector<HTMLElement>('[data-slot="grid-cell"]')!
    for (const height of [40, 80, 40]) {
      cell.style.height = height + "px"
      await settleUntil(() => {
        const pt = grid.querySelector('[data-point="1:2"]')
        return (
          pt !== null &&
          Math.abs(
            pt.getBoundingClientRect().top -
              cell.getBoundingClientRect().bottom,
          ) < 0.05
        )
      })
      const point = grid.querySelector('[data-point="1:2"]')!
      expect(point.getBoundingClientRect().top).toBeCloseTo(
        cell.getBoundingClientRect().bottom,
        1,
      )
    }
    await view.unmount()
  })

  it("tracks responsive counts edited without resizing or changing guide capacity", async () => {
    const fixture = (columns: number, rows: number) => (
      <div style={{ width: 300 }}>
        <Grid
          data-testid="tracks"
          columns={{ base: columns, md: 4 }}
          rows={{ base: rows, md: 4 }}
          style={{ height: 200 }}
        >
          <GridIntersections />
        </Grid>
      </div>
    )
    const view = await render(fixture(2, 2))
    const grid = view.getByTestId("tracks").element()
    for (const [columns, rows] of [
      [2, 2],
      [3, 2],
      [3, 3],
      [2, 2],
    ] as const) {
      await view.rerender(fixture(columns, rows))
      await settleUntil(
        () => queryAutoMarks(grid).length === (columns + 1) * (rows + 1),
      )
      expect(view.getByTestId("tracks").element()).toBe(grid)
      expect(queryAutoMarks(grid)).toHaveLength((columns + 1) * (rows + 1))
    }
    await view.unmount()
  })

  it("keeps all 121 points during alternating frame-by-frame resizes", async () => {
    const view = await render(
      <Grid
        data-testid="animated"
        columns={10}
        rows={10}
        style={{ width: 480, height: 500 }}
      >
        <GridIntersections />
      </Grid>,
    )
    const grid = view.getByTestId("animated").element() as HTMLElement
    await settleUntil(() => queryAutoMarks(grid).length === 121)
    for (let frame = 0; frame < 12; frame++) {
      await new Promise(requestAnimationFrame)
      expect(queryAutoMarks(grid)).toHaveLength(121)
      grid.style.width = frame % 2 ? "480px" : "600px"
    }
    await view.unmount()
  })

  it("transfers cached marks when stable detector keys change order", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    const tracker = trackGridIntersectionsReads()
    try {
      const fixture = (reversed: boolean) => (
        <Grid
          data-testid="owners"
          columns={2}
          rows={2}
          style={{ width: 200, height: 200 }}
        >
          {(reversed
            ? (["dots", "brackets"] as const)
            : (["brackets", "dots"] as const)
          ).map((finish) => (
            <GridIntersections key={finish} finish={finish} />
          ))}
        </Grid>
      )
      const view = await render(fixture(false))
      const grid = view.getByTestId("owners").element()
      await settleUntil(() => queryAutoMarks(grid).length === 9, {
        waitFrame: () => tracker.waitFrames(1),
        minFrames: 4,
      })
      const originalFirst = grid.querySelector("[data-active]")
      for (const reversed of [true, false]) {
        tracker.reset()
        await view.rerender(fixture(reversed))
        await settleUntil(
          () =>
            grid.querySelector("[data-active]")?.getAttribute("data-finish") ===
            (reversed ? "dots" : "brackets"),
          { waitFrame: () => tracker.waitFrames(1), minFrames: 3 },
        )
        const active = grid.querySelector("[data-active]")
        expect(active?.getAttribute("data-finish")).toBe(
          reversed ? "dots" : "brackets",
        )
        expect(grid.querySelector('[data-finish="brackets"]')).toBe(
          originalFirst,
        )
        expect(queryAutoMarks(grid)).toHaveLength(9)
        const snap = tracker.snapshot(grid)
        checkGridIntersections("Reordered", "takeover", {
          liveResizeObservers: snap.liveResizeObservers,
          duplicateObservers: snap.newObserversCreated,
          duplicateCalculations: snap.rafExecuted,
          duplicateReads: snap.totalReads,
          duplicateMarks: grid.querySelectorAll("[data-point]").length - 9,
        })
      }
      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("finds the frame and two T junctions before any rows exist", async () => {
    const view = await render(
      <Grid data-testid="empty" columns={2} style={{ width: 200, height: 200 }}>
        <GridIntersections finish="brackets" />
      </Grid>,
    )
    const grid = view.getByTestId("empty").element()
    await settleUntil(() => queryAutoMarks(grid).length === 6)
    expect(getComputedStyle(grid).gridTemplateRows).toBe("none")
    expect(
      queryAutoMarks(grid).map((m) => [m.dataset.point, m.dataset.arms]),
    ).toEqual([
      ["1:1", "rb"],
      ["2:1", "rbl"],
      ["3:1", "bl"],
      ["1:2", "tr"],
      ["2:2", "trl"],
      ["3:2", "tl"],
    ])
    await view.unmount()
  })

  it("moves responsive reservations on both sides of md with zero priority reads", async () => {
    const tracker = trackGridIntersectionsReads()
    try {
      const fixture = (width: number, n: number | null) => (
        <Grid
          data-testid="responsive"
          columns={2}
          rows={2}
          style={{ width, height: 200 }}
        >
          {n !== null && (
            <GridMark
              className="hidden"
              x={{ base: n, md: "end" }}
              y={{ base: n, md: n, lg: 3 }}
            />
          )}
          <GridIntersections />
        </Grid>
      )
      const view = await render(fixture(320, 1))
      const grid = view.getByTestId("responsive").element()
      const expectReserved = async (point: string | null) => {
        await settleUntil(
          () =>
            queryAutoMarks(grid).length === (point ? 8 : 9) &&
            (point === null ||
              grid.querySelector('[data-point="' + point + '"]') === null),
          { waitFrame: () => tracker.waitFrames(1), minFrames: 4 },
        )
        expect(queryAutoMarks(grid)).toHaveLength(point ? 8 : 9)
        if (point)
          expect(grid.querySelector('[data-point="' + point + '"]')).toBeNull()
      }
      const priority = async (
        width: number,
        n: number | null,
        point: string | null,
      ) => {
        tracker.reset()
        await view.rerender(fixture(width, n))
        await expectReserved(point)
        const snap = tracker.snapshot(grid)
        checkGridIntersections("PriorityGrid", "responsive", {
          priorityReads: snap.totalReads,
          priorityRecalculations: snap.rafExecuted,
          priorityNewObservers: snap.newObserversCreated,
        })
      }
      await expectReserved("1:1")
      await priority(320, 2, "2:2")
      await view.rerender(fixture(480, 2))
      await expectReserved("3:2")
      await priority(480, 1, "3:1")
      await priority(480, null, null)
      await priority(480, 2, "3:2")
      await view.rerender(fixture(320, 2))
      await expectReserved("2:2")
      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("suspends cuts in GridIntersections on grid-level and per-cell --grid-cut*: none and resolves responsive GridMark via live CSS", async () => {
    function CutAndResponsiveMarkHarness() {
      const [gridSuspend, setGridSuspend] = useState(false)
      const [cellSuspend, setCellSuspend] = useState(false)
      const [width, setWidth] = useState(360)

      return (
        <div className="p-4 space-y-4">
          <button
            type="button"
            data-testid="gi-toggle-grid-cut"
            onClick={() => setGridSuspend((v) => !v)}
          >
            GridCut
          </button>
          <button
            type="button"
            data-testid="gi-toggle-cell-cut"
            onClick={() => setCellSuspend((v) => !v)}
          >
            CellCut
          </button>
          <button
            type="button"
            data-testid="gi-set-wide"
            onClick={() => setWidth(520)}
          >
            Wide
          </button>
          <button
            type="button"
            data-testid="gi-set-narrow"
            onClick={() => setWidth(360)}
          >
            Narrow
          </button>

          {/* 3x2 grid with solid 2-col span at (1,1): clips top perimeter T (2,1) unless suspended by --grid-cut*: none */}
          <div style={{ width: "300px" }}>
            <Grid
              data-testid="gi-cut-grid"
              columns={3}
              rows={2}
              style={
                gridSuspend
                  ? ({ "--grid-cut": "none" } as React.CSSProperties)
                  : undefined
              }
            >
              <GridCell
                colStart={1}
                rowStart={1}
                colSpan={2}
                solid="vertical"
                style={
                  {
                    height: "48px",
                    ...(cellSuspend ? { "--grid-cut-vertical": "none" } : {}),
                  } as React.CSSProperties
                }
              >
                Span
              </GridCell>
              <GridCell style={{ height: "48px" }}>C3</GridCell>
              <GridCell style={{ height: "48px" }}>C4</GridCell>
              <GridCell style={{ height: "48px" }}>C5</GridCell>
              <GridCell style={{ height: "48px" }}>C6</GridCell>
              <GridIntersections finish="crosshair" />
            </Grid>
          </div>

          {/* Responsive GridMark reserving (2,2) below md and (4,2) at md+ without hardcoded px tables */}
          <div style={{ width: `${width}px` }}>
            <Grid data-testid="gi-resp-mark-grid" columns={3} rows={2}>
              {Array.from({ length: 6 }, (_, i) => (
                <GridCell key={i} style={{ height: "48px" }}>
                  M{i}
                </GridCell>
              ))}
              <GridMark x={{ base: 2, md: 4 }} y={2} finish="dots" />
              <GridIntersections finish="crosshair" />
            </Grid>
          </div>
        </div>
      )
    }

    const view = await render(<CutAndResponsiveMarkHarness />)
    const cutGrid = view.getByTestId("gi-cut-grid").element()
    const respGrid = view.getByTestId("gi-resp-mark-grid").element()
    const pointsOf = (grid: Element) =>
      queryAutoMarks(grid).map((m) => m.getAttribute("data-point"))

    await settleUntil(
      () =>
        queryAutoMarks(cutGrid).length === 11 &&
        !pointsOf(cutGrid).includes("2:1") &&
        !pointsOf(respGrid).includes("2:2") &&
        pointsOf(respGrid).includes("4:2"),
    )

    // Active solid cut clips vertical guide at colLine=2 in row 1 -> point "2:1" absent (11 marks)
    expect(pointsOf(cutGrid)).not.toContain("2:1")
    expect(queryAutoMarks(cutGrid)).toHaveLength(11)

    // Grid-level --grid-cut: none suspends cut -> point "2:1" restored (12 marks)
    await view.getByTestId("gi-toggle-grid-cut").click()
    await settleUntil(
      () =>
        queryAutoMarks(cutGrid).length === 12 &&
        pointsOf(cutGrid).includes("2:1"),
    )
    expect(pointsOf(cutGrid)).toContain("2:1")
    expect(queryAutoMarks(cutGrid)).toHaveLength(12)

    // Turn grid-level suspension off -> back to 11 marks
    await view.getByTestId("gi-toggle-grid-cut").click()
    await settleUntil(
      () =>
        queryAutoMarks(cutGrid).length === 11 &&
        !pointsOf(cutGrid).includes("2:1"),
    )
    expect(pointsOf(cutGrid)).not.toContain("2:1")
    expect(queryAutoMarks(cutGrid)).toHaveLength(11)

    // Per-cell --grid-cut-vertical: none suspends cut on that cell -> point "2:1" restored (12 marks)
    await view.getByTestId("gi-toggle-cell-cut").click()
    await settleUntil(
      () =>
        queryAutoMarks(cutGrid).length === 12 &&
        pointsOf(cutGrid).includes("2:1"),
    )
    expect(pointsOf(cutGrid)).toContain("2:1")
    expect(queryAutoMarks(cutGrid)).toHaveLength(12)

    // Responsive GridMark: below md (360px) reserves "2:2", leaves "4:2" automatic
    expect(pointsOf(respGrid)).not.toContain("2:2")
    expect(pointsOf(respGrid)).toContain("4:2")

    // Widen to 520px (>= md 448px): reserves "4:2", restores automatic mark at "2:2"
    await view.getByTestId("gi-set-wide").click()
    await settleUntil(
      () =>
        pointsOf(respGrid).includes("2:2") &&
        !pointsOf(respGrid).includes("4:2"),
    )
    expect(pointsOf(respGrid)).toContain("2:2")
    expect(pointsOf(respGrid)).not.toContain("4:2")

    // Return to 360px: restores reservation at "2:2"
    await view.getByTestId("gi-set-narrow").click()
    await settleUntil(
      () =>
        !pointsOf(respGrid).includes("2:2") &&
        pointsOf(respGrid).includes("4:2"),
    )
    expect(pointsOf(respGrid)).not.toContain("2:2")
    expect(pointsOf(respGrid)).toContain("4:2")
  })
})
