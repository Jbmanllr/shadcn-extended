import { Fragment, useState, type CSSProperties } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"

import cornerMarksManifest from "../../../registry/shadcn/ui/layout/corner-marks.manifest.json"
import gridManifest from "../../../registry/shadcn/ui/layout/grid/grid.manifest.json"
import patternsManifest from "../../../registry/shadcn/styles/patterns.manifest.json"
import { serializeManifestCssTree } from "../../../scripts/lib/css-syntax.mjs"
import { runAxe } from "../../setup/axe"
import {
  expectFocusRingUnclipped,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"
import { createLayoutRuntimeCounter } from "../../setup/layout-runtime-counter"

afterEach(async () => {
  document.documentElement.classList.remove("dark")
  document.documentElement.dir = ""
  await resetEmulation()
})

function centerOf(el: Element): { readonly x: number; readonly y: number } {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

function buildScriptsDisabledMarkSrcDoc(): string {
  const markup = renderToStaticMarkup(
    <div style={{ width: "360px", padding: "24px" }}>
      <Grid id="ssr-tie-3" columns={3} rows={2} cornerMarks="crop">
        <GridCell style={{ height: "40px" }}>1</GridCell>
        <GridCell style={{ height: "40px" }}>2</GridCell>
        <GridCell style={{ height: "40px" }}>3</GridCell>
        <GridCell style={{ height: "40px" }}>4</GridCell>
        <GridCell style={{ height: "40px" }}>5</GridCell>
        <GridCell style={{ height: "40px" }}>6</GridCell>
        <GridMark id="ssr-dot" x={4} y={1} finish="dots" />
        <GridMark id="ssr-cross" x="end" y={1} finish="crosshair" />
        <GridMark id="ssr-custom" x={2} y={2}>
          <span style={{ display: "block", width: "10px", height: "10px" }}>
            *
          </span>
        </GridMark>
      </Grid>

      <Grid
        id="ssr-implicit"
        columns={1}
        guides={false}
        cornerMarks="crosshair"
        style={{ marginTop: "24px" }}
      >
        <GridCell rowStart={1} style={{ height: "40px" }}>
          A
        </GridCell>
        <GridCell rowStart={1} style={{ height: "40px" }}>
          B
        </GridCell>
        <GridMark id="ssr-imp-2" x={2} y={1} finish="dots" />
        <GridMark id="ssr-imp-3" x={3} y={1} finish="dots" />
      </Grid>

      <Grid
        id="ssr-collapsed"
        columns={3}
        rows={1}
        style={{
          marginTop: "24px",
          gridTemplateColumns: "0px 120px 120px",
        }}
      >
        <GridCell style={{ height: "40px" }} />
        <GridCell style={{ height: "40px" }}>Two</GridCell>
        <GridCell style={{ height: "40px" }}>Three</GridCell>
        <GridMark id="ssr-col-2" x={2} y={1} finish="dots" />
        <GridMark id="ssr-col-missing" x={5} y={1} finish="dots" />
      </Grid>
    </div>,
  )

  const css = [
    serializeManifestCssTree(patternsManifest.css as Record<string, unknown>),
    serializeManifestCssTree(
      cornerMarksManifest.css as Record<string, unknown>,
    ),
    serializeManifestCssTree(gridManifest.css as Record<string, unknown>),
  ].join("\n")

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  :root {
    --background: rgb(255, 255, 255);
    --foreground: rgb(20, 20, 20);
    --border: rgb(200, 200, 200);
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--background); color: var(--foreground); font: 12px/1.2 sans-serif; }
  ${css}
</style>
</head>
<body>
  <script>window.__MARK_SCRIPT_RAN = true;</script>
  ${markup}
</body>
</html>`
}

describe("GridMark browser runtime", () => {
  it("keeps end at the last native line across span, guide and visibility changes", async () => {
    const sample = (guides: boolean) => (
      <div data-testid="flow" style={{ width: 350 }}>
        <Grid
          columns={2}
          guides={guides}
          style={{ height: 320, gridAutoRows: "40px" }}
        >
          <GridCell rowSpan={5} />
          <GridCell />
          <GridCell />
          <GridMark x={1} y="end" data-testid="tall-end" />
        </Grid>
        <Grid
          columns={2}
          guides={guides}
          style={{ height: 300, gap: 12, gridAutoRows: "40px" }}
        >
          {Array.from({ length: 4 }, (_, i) => (
            <GridCell key={i} colSpan={{ base: 1, md: 2 }} />
          ))}
          <GridMark x={1} y="end" data-testid="span-end" />
        </Grid>
      </div>
    )
    const screen = await render(sample(false))
    for (const guides of [false, true, false]) {
      await screen.rerender(sample(guides))
      const flow = screen.getByTestId("flow").element() as HTMLElement
      const tall = flow.firstElementChild!
      const grid = flow.querySelectorAll('[data-slot="grid"]')[1]
      const end = (id: string, host: Element) =>
        centerOf(screen.getByTestId(id).element()).y -
        host.getBoundingClientRect().top
      expect.soft(end("tall-end", tall)).toBe(200)
      for (const width of [447, 448, 449, 448, 447]) {
        flow.style.width = width + "px"
        expect.soft(end("span-end", grid)).toBe(width < 448 ? 92 : 196)
      }
    }
  })

  it("keeps end on the accumulated visible spans when a later row is hidden", async () => {
    const sample = (guides: boolean, extra: boolean) => (
      <Grid
        columns={1}
        guides={guides}
        style={{ height: 200, gridAutoRows: "10px" }}
      >
        <GridCell rowSpan={3} />
        <GridCell data-testid="last-cell" rowSpan={3} />
        <GridCell rowStart={10} style={{ display: "none" }} />
        <GridMark x={1} y="end" data-testid="last-mark" />
        {extra && <GridMark x={2} y={7} />}
      </Grid>
    )
    const view = await render(sample(false, false))
    for (const guides of [false, true]) {
      for (const extra of [false, true, false]) {
        await view.rerender(sample(guides, extra))
        const last = view
          .getByTestId("last-cell")
          .element()
          .getBoundingClientRect()
        expect
          .soft(centerOf(view.getByTestId("last-mark").element()).y)
          .toBe(last.bottom)
      }
    }
  })

  it("checks a one-row cursor advance between tall cells pinned to different columns", async () => {
    const view = await render(
      <Grid
        columns={2}
        guides={false}
        style={{ height: 200, gridAutoRows: "10px" }}
      >
        <GridCell colStart={2} rowSpan={5} />
        <GridCell colStart={1} rowSpan={5} style={{ height: 5 }} />
        <GridMark x={1} y="end" data-testid="shifted" />
      </Grid>,
    )
    const mark = view.getByTestId("shifted").element()
    expect(
      centerOf(mark).y - mark.parentElement!.getBoundingClientRect().top,
    ).toBe(60)
  })

  it("uses native lines for tall stacks even when content is shorter than its span", async () => {
    function Group() {
      return (
        <>
          <GridCell />
          <GridCell />
        </>
      )
    }
    const view = await render(
      <>
        {[1, 2].map((columns) => (
          <Grid
            key={columns}
            columns={columns}
            guides={false}
            style={{ height: 500, gridAutoRows: "10px", rowGap: 2 }}
          >
            {Array.from({ length: 5 }, (_, i) => (
              <GridCell key={i} rowSpan={2 ** i} style={{ height: 2 }} />
            ))}
            <Group />
            <GridMark x={1} y="end" data-testid={`tall-${columns}`} />
          </Grid>
        ))}
      </>,
    )
    for (const [columns, expected] of [
      [1, 394],
      [2, 250],
    ]) {
      const mark = view.getByTestId(`tall-${columns}`).element()
      expect
        .soft(
          centerOf(mark).y - mark.parentElement!.getBoundingClientRect().top,
        )
        .toBe(expected)
    }
  })

  it("follows the last implicit row when a component returns several cells with spare block space", async () => {
    function Cards() {
      return Array.from({ length: 5 }, (_, i) => (
        <GridCell key={i} data-testid={`card-${i}`} />
      ))
    }
    const screen = await render(
      <Grid
        columns={2}
        style={{ width: 300, height: 300, gridAutoRows: "40px", gap: 12 }}
      >
        <Cards />
        <GridMark x={1} y="end" data-testid="last" />
      </Grid>,
    )
    expect(centerOf(screen.getByTestId("last").element()).y).toBeCloseTo(
      screen.getByTestId("card-4").element().getBoundingClientRect().bottom,
    )
  })

  it("follows responsive implicit rows without guides or a matching numeric mark", async () => {
    const screen = await render(
      <div style={{ width: 500 }} data-testid="flow">
        <Grid
          columns={{ base: 1, md: 2 }}
          guides={false}
          style={{ height: 400, gridAutoRows: "40px" }}
        >
          {Array.from({ length: 5 }, (_, i) => (
            <GridCell key={i} data-testid={`card-${i}`} />
          ))}
          <GridMark x={1} y="end" data-testid="last" />
        </Grid>
      </div>,
    )
    for (const width of [500, 300]) {
      const flow = screen.getByTestId("flow").element() as HTMLElement
      flow.style.width = width + "px"
      expect(centerOf(screen.getByTestId("last").element()).y).toBeCloseTo(
        screen.getByTestId("card-4").element().getBoundingClientRect().bottom,
      )
    }
  })

  it("uses the last implicit line when the tracks leave empty space before the edge", async () => {
    const screen = await render(
      <div style={{ width: 500 }}>
        <Grid
          columns={1}
          style={{ width: 300, height: 300, gridAutoRows: "40px" }}
        >
          <GridCell />
          <GridCell data-testid="last-row" />
          <GridMark x={1} y={3} data-testid="row-number" />
          <GridMark x={1} y="end" data-testid="row-end" />
        </Grid>
        <Grid
          columns={1}
          guides={false}
          style={{
            width: 300,
            height: 300,
            gridAutoRows: "40px",
            gridAutoColumns: "60px",
            padding: "5% 10%",
            gap: 12,
          }}
        >
          <GridCell rowStart={1} />
          <GridCell rowStart={1} data-testid="last-col" />
          <GridMark x="end" y="end" data-testid="corner-end" />
          <GridMark x={3} y={2} data-testid="corner-number" />
        </Grid>
      </div>,
    )
    const lastRow = screen
      .getByTestId("last-row")
      .element()
      .getBoundingClientRect()
    const lastCol = screen
      .getByTestId("last-col")
      .element()
      .getBoundingClientRect()
    expect(centerOf(screen.getByTestId("row-number").element()).y).toBeCloseTo(
      lastRow.bottom,
    )
    expect(
      screen.getByTestId("row-end").element().getBoundingClientRect().width,
    ).toBe(0)
    const corner = centerOf(screen.getByTestId("corner-end").element())
    expect(corner.x).toBeCloseTo(lastCol.right)
    expect(corner.y).toBeCloseTo(lastCol.bottom)
    expect(
      screen.getByTestId("corner-number").element().getBoundingClientRect()
        .width,
    ).toBe(0)
  })

  it("uses the last track line for percentage padding relative to a wider parent", async () => {
    const screen = await render(
      <div style={{ width: 500 }}>
        <Grid
          columns={2}
          rows={2}
          style={{ width: 300, height: 180, padding: "3% 10% 5% 2%", gap: 8 }}
        >
          <GridCell colStart={2} rowStart={2} data-testid="last" />
          <GridMark x="end" y="end" data-testid="logical" />
          <GridMark x={3} y={3} data-testid="numeric" />
        </Grid>
      </div>,
    )
    const last = screen.getByTestId("last").element().getBoundingClientRect()
    const center = centerOf(screen.getByTestId("logical").element())
    expect(center.x).toBeCloseTo(last.right)
    expect(center.y).toBeCloseTo(last.bottom)
    expect(
      screen.getByTestId("numeric").element().getBoundingClientRect().width,
    ).toBe(0)
  })

  it("centers symbols according to CSS direction independently of the page language", async () => {
    const screen = await render(
      <Grid
        columns={2}
        rows={1}
        lang="en"
        style={{ direction: "rtl", width: 310, gap: 14 }}
      >
        <GridCell data-testid="first">First</GridCell>
        <GridMark x={1} y={1} data-testid="edge" />
        <GridMark x={2} y={1} data-testid="custom">
          <span style={{ width: 18, height: 12 }} />
        </GridMark>
      </Grid>,
    )
    const first = screen.getByTestId("first").element().getBoundingClientRect()
    expect(centerOf(screen.getByTestId("edge").element()).x).toBeCloseTo(
      first.right,
    )
    expect(centerOf(screen.getByTestId("custom").element()).x).toBeCloseTo(
      first.left - 7,
    )
  })

  it("respects independent symbol sizes and collapses both dimensions of every losing mark", async () => {
    const screen = await render(
      <Grid
        columns={2}
        rows={2}
        style={
          {
            width: 300,
            height: 120,
            "--mark-size": "15px",
            "--mark-dot-size": "7px",
          } as CSSProperties
        }
        data-testid="sizing"
      >
        <GridMark x={1} y={1} />
        <GridMark x={1} y={1} finish="dots" />
        <GridMark x={2} y={2} finish="dots" />
        <GridMark x={2} y={2} />
        <GridMark x={1} y={2} style={{ width: 22 }} />
        <GridMark x={1} y={2} style={{ width: 22, height: 20 }} />
        <GridMark x={2} y={1}>
          <span style={{ width: 16, height: 10 }} />
        </GridMark>
      </Grid>,
    )
    const marks = screen
      .getByTestId("sizing")
      .element()
      .querySelectorAll('[data-slot="grid-mark"]')
    expect(
      Array.from(marks, (mark) => {
        const { width, height } = mark.getBoundingClientRect()
        return [width, height]
      }),
    ).toEqual([
      [15, 15],
      [0, 0],
      [7, 7],
      [0, 0],
      [22, 15],
      [0, 0],
      [16, 10],
    ])
  })

  it("keeps the first declaration at a collapsed point and releases the others on expansion", async () => {
    const dot = <GridMark x={2} y={2} finish="dots" />
    const screen = await render(
      <Grid
        columns={3}
        rows={2}
        style={{ width: 0, height: 120 }}
        cornerMarks="crop"
        data-testid="collapsed"
      >
        {dot}
        <GridMark x={1} y={2} />
        <GridMark x={3} y={2} />
        {dot}
      </Grid>,
    )
    const grid = screen.getByTestId("collapsed").element() as HTMLElement
    const widths = () =>
      Array.from(
        grid.querySelectorAll('[data-slot="grid-mark"]'),
        (m) => m.getBoundingClientRect().width,
      )
    expect(widths()).toEqual([6, 0, 0, 0])
    grid.style.width = "300px"
    grid.style.gridTemplateColumns = "0px 150px 150px"
    expect(widths()).toEqual([6, 0, 12, 0])
    grid.style.gridTemplateColumns = ""
    expect(widths()).toEqual([6, 12, 12, 0])
  })

  it.each([false, true])(
    "places all 100 distinct marks and resolves responsive ties (reverse=%s)",
    async (reverse) => {
      const marks = Array.from({ length: 100 }, (_, i) => (
        <GridMark key={i} x={(i % 10) + 1} y={Math.floor(i / 10) + 1} />
      ))
      const moving = (
        <GridMark
          key="moving"
          x={{ base: 10, md: 2 }}
          y={{ base: 10, md: 2 }}
        />
      )
      const mixed = [...marks.slice(0, 99), moving]
      const screen = await render(
        <>
          <Grid
            columns={10}
            rows={10}
            style={{ width: 500, height: 500 }}
            data-testid="many"
          >
            {reverse ? marks.reverse() : marks}
          </Grid>
          <Grid
            columns={10}
            rows={10}
            style={{ width: 400, height: 400 }}
            data-testid="mixed"
          >
            {reverse ? mixed.reverse() : mixed}
          </Grid>
        </>,
      )
      const symbols = (id: string) =>
        Array.from(
          screen
            .getByTestId(id)
            .element()
            .querySelectorAll('[data-slot="grid-mark"]'),
        )
      const grid = screen.getByTestId("many").element().getBoundingClientRect()
      const points = symbols("many")
      expect(points).toHaveLength(100)
      if (reverse) points.reverse()
      for (const [i, mark] of points.entries()) {
        expect(mark.getBoundingClientRect().width).toBeGreaterThan(0)
        expect(centerOf(mark).x).toBeCloseTo(grid.left + (i % 10) * 50)
        expect(centerOf(mark).y).toBeCloseTo(grid.top + Math.floor(i / 10) * 50)
      }
      const mixedGrid = screen.getByTestId("mixed").element() as HTMLElement
      const dynamic = symbols("mixed")
      if (reverse) dynamic.reverse()
      for (const width of [400, 500, 400]) {
        mixedGrid.style.width = width + "px"
        const hidden = dynamic.flatMap((m, i) =>
          m.getBoundingClientRect().width ? [] : [i],
        )
        expect(hidden).toEqual(width === 500 ? [reverse ? 11 : 99] : [])
      }
    },
  )

  it("keeps the first applicable mark on a zero-height responsive grid", async () => {
    const screen = await render(
      <div style={{ width: 500 }} data-testid="host">
        <Grid columns={1} rows={{ base: 1, md: 3 }} style={{ height: 0 }}>
          <GridMark x={1} y={{ base: 5, md: 4 }} data-testid="first" />
          <GridMark x={1} y="end" data-testid="second" />
        </Grid>
      </div>,
    )
    const widths = () =>
      ["first", "second"].map(
        (id) => screen.getByTestId(id).element().getBoundingClientRect().width,
      )
    expect(widths()).toEqual([12, 0])
    const host = screen.getByTestId("host").element() as HTMLElement
    host.style.width = "300px"
    expect(widths()).toEqual([0, 12])
  })

  it("preserves JSX order when 100 marks move at different thresholds and collapse", async () => {
    const tiers = ["sm", "md", "lg"] as const
    const screen = await render(
      <Grid
        columns={10}
        rows={10}
        data-testid="dense"
        style={{ width: 300, height: 500 }}
      >
        {Array.from({ length: 100 }, (_, i) => {
          const destination = (i * 37 + 9) % 100
          return (
            <GridMark
              key={i}
              x={{ base: (i % 10) + 1, [tiers[i % 3]]: (destination % 10) + 1 }}
              y={{
                base: Math.floor(i / 10) + 1,
                [tiers[Math.floor(i / 3) % 3]]:
                  Math.floor(destination / 10) + 1,
              }}
            />
          )
        })}
      </Grid>,
    )
    const grid = screen.getByTestId("dense").element() as HTMLElement
    const marks = [...grid.querySelectorAll('[data-slot="grid-mark"]')]
    expect(marks).toHaveLength(100)
    for (const width of [300, 400, 500, 600, 0, 500]) {
      grid.style.width = width + "px"
      const seen = new Set<string>()
      const visible: number[] = []
      const winners: number[] = []
      marks.forEach((mark, i) => {
        const { x, y } = centerOf(mark)
        const key = x + "," + y
        if (!seen.has(key)) winners.push(i)
        seen.add(key)
        if (mark.getBoundingClientRect().width) visible.push(i)
      })
      expect(visible).toEqual(winners)
      if (width === 0 || width === 600 || width === 300)
        expect(visible).toHaveLength(width === 0 ? 10 : 100)
    }
  })

  it("skips even an untyped focusable mark and its custom symbol when tabbing", async () => {
    const screen = await render(
      <Grid columns={2} rows={1}>
        <GridCell>
          <input aria-label="Before" />
        </GridCell>
        <GridMark x={2} y={1} {...({ tabIndex: 0, inert: false } as object)}>
          <span tabIndex={0}>+</span>
        </GridMark>
        <GridCell>
          <input aria-label="After" />
        </GridCell>
      </Grid>,
    )
    const before = screen
      .getByRole("textbox", { name: "Before" })
      .element() as HTMLElement
    const after = screen.getByRole("textbox", { name: "After" }).element()
    before.focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(after)
  })

  it("places crosshair, dots, and custom symbols on real CSS lines including (4, 3) on 3x2, fractional unequal gutters, dashed guides, padding, nesting, collapsed tracks, and RTL", async () => {
    function PlacementHarness() {
      const [dir, setDir] = useState<"ltr" | "rtl">("ltr")
      const [clicks, setClicks] = useState(0)

      return (
        <div dir={dir} className="overflow-hidden p-8">
          <button
            type="button"
            data-testid="toggle-dir"
            onClick={() => setDir((d) => (d === "ltr" ? "rtl" : "ltr"))}
          >
            Toggle dir
          </button>
          <span data-testid="click-count">{clicks}</span>

          {/* Marked 3x2 grid with fractional unequal gaps & dashed guides */}
          <div style={{ width: "331px", marginTop: "16px" }}>
            <Grid
              data-testid="marked-grid"
              columns={3}
              rows={2}
              style={
                {
                  columnGap: "15.5px",
                  rowGap: "9.5px",
                  "--guide-style": "dashed",
                  "--mark-color": "rgb(15, 23, 42)",
                } as CSSProperties
              }
            >
              <GridCell data-testid="c1" style={{ height: "48px" }}>
                <a
                  href="#under-mark"
                  data-testid="under-link"
                  onClick={(e) => {
                    e.preventDefault()
                    setClicks((n) => n + 1)
                  }}
                  className="inline-block p-2 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Open
                </a>
              </GridCell>
              <GridCell data-testid="c2" style={{ height: "48px" }}>
                Two
              </GridCell>
              <GridCell data-testid="c3" style={{ height: "48px" }}>
                Three
              </GridCell>
              <GridCell data-testid="c4" style={{ height: "48px" }}>
                Four
              </GridCell>
              <GridCell data-testid="c5" style={{ height: "48px" }}>
                Five
              </GridCell>
              <GridCell data-testid="c6" style={{ height: "48px" }}>
                Six
              </GridCell>

              <GridMark data-testid="m-far" x={4} y={3} />
              <GridMark
                data-testid="m-center-dot"
                x={2}
                y={2}
                finish="dots"
                style={
                  {
                    "--mark-dot-size": "10px",
                    "--mark-stroke": "4px",
                    "--mark-color": "rgb(220, 38, 38)",
                  } as CSSProperties
                }
              />
              <GridMark data-testid="m-origin" x="start" y="start">
                <svg
                  data-testid="m-custom-svg"
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  aria-hidden="true"
                >
                  <circle cx="7" cy="7" r="5" fill="currentColor" />
                </svg>
              </GridMark>
              <GridMark data-testid="m-missing" x={5} y={2} finish="dots" />
            </Grid>
          </div>

          {/* Unmarked control with identical geometry */}
          <div style={{ width: "331px", marginTop: "16px" }}>
            <Grid
              data-testid="control-grid"
              columns={3}
              rows={2}
              style={{ columnGap: "15.5px", rowGap: "9.5px" }}
            >
              <GridCell data-testid="ctrl-c1" style={{ height: "48px" }}>
                One
              </GridCell>
              <GridCell style={{ height: "48px" }}>Two</GridCell>
              <GridCell style={{ height: "48px" }}>Three</GridCell>
              <GridCell style={{ height: "48px" }}>Four</GridCell>
              <GridCell style={{ height: "48px" }}>Five</GridCell>
              <GridCell data-testid="ctrl-c6" style={{ height: "48px" }}>
                Six
              </GridCell>
            </Grid>
          </div>

          {/* Collapsed first column & padded nested grid */}
          <div style={{ width: "260px", marginTop: "16px" }}>
            <Grid
              data-testid="collapsed-grid"
              columns={3}
              rows={1}
              style={{ gridTemplateColumns: "0px 130px 130px" }}
            >
              <GridCell style={{ height: "40px" }} />
              <GridCell style={{ height: "40px" }}>B</GridCell>
              <GridCell style={{ height: "40px" }}>C</GridCell>
              <GridMark data-testid="m-collapsed-2" x={2} y={1} finish="dots" />
              <GridMark
                data-testid="m-collapsed-missing"
                x={5}
                y={1}
                finish="dots"
              />
            </Grid>
          </div>

          <div style={{ width: "280px", marginTop: "16px" }}>
            <Grid data-testid="outer-padded" columns={2} className="p-4">
              <GridCell>
                <Grid data-testid="inner-nested" columns={2} rows={1}>
                  <GridCell style={{ height: "36px" }}>N1</GridCell>
                  <GridCell style={{ height: "36px" }}>N2</GridCell>
                  <GridMark data-testid="m-nested" x={2} y={1} finish="dots" />
                </Grid>
              </GridCell>
              <GridCell style={{ height: "36px" }}>O2</GridCell>
              <GridMark data-testid="m-outer" x={3} y={2} />
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<PlacementHarness />)
    await nextFrames(2)

    const gridEl = screen.getByTestId("marked-grid").element()
    const ctrlEl = screen.getByTestId("control-grid").element()
    const gridRect = gridEl.getBoundingClientRect()
    const ctrlRect = ctrlEl.getBoundingClientRect()

    // Marks never add tracks, shift cells, or create page/extra overflow beyond centered 6px edge overhang
    expect(gridRect.width).toBeCloseTo(ctrlRect.width, 1)
    expect(gridRect.height).toBeCloseTo(ctrlRect.height, 1)
    expect(gridEl.scrollWidth).toBeLessThanOrEqual(gridEl.clientWidth + 6)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )

    // Cross at (4, 3) on 3x2 sits at far bottom-right corner with default 12px size
    const farMark = screen.getByTestId("m-far").element()
    const farRect = farMark.getBoundingClientRect()
    const farCenter = centerOf(farMark)
    expect(farRect.width).toBeCloseTo(12, 0)
    expect(farRect.height).toBeCloseTo(12, 0)
    expect(farCenter.x).toBeCloseTo(gridRect.right, 0)
    expect(farCenter.y).toBeCloseTo(gridRect.bottom, 0)

    // Dot at (2, 2) centers in fractional unequal gutters & honors independent --mark-dot-size (10px)
    const c1Rect = screen.getByTestId("c1").element().getBoundingClientRect()
    const c2Rect = screen.getByTestId("c2").element().getBoundingClientRect()
    const c4Rect = screen.getByTestId("c4").element().getBoundingClientRect()
    const dotMark = screen.getByTestId("m-center-dot").element()
    const dotRect = dotMark.getBoundingClientRect()
    const dotCenter = centerOf(dotMark)
    expect(dotRect.width).toBeCloseTo(10, 0)
    expect(dotRect.height).toBeCloseTo(10, 0)
    expect(dotCenter.x).toBeCloseTo((c1Rect.right + c2Rect.left) / 2, 0)
    expect(dotCenter.y).toBeCloseTo((c1Rect.bottom + c4Rect.top) / 2, 0)

    // Missing line (5, 2) collapses cleanly to 0x0
    const missingRect = screen
      .getByTestId("m-missing")
      .element()
      .getBoundingClientRect()
    expect(missingRect.width).toBe(0)
    expect(missingRect.height).toBe(0)

    // Collapsed track keeps line 2 visible while line 5 stays 0x0
    expect(
      screen.getByTestId("m-collapsed-2").element().getBoundingClientRect()
        .width,
    ).toBeGreaterThan(0)
    expect(
      screen
        .getByTestId("m-collapsed-missing")
        .element()
        .getBoundingClientRect().width,
    ).toBe(0)

    // Nested grid resolves marks independently from outer padded grid
    const innerRect = screen
      .getByTestId("inner-nested")
      .element()
      .getBoundingClientRect()
    const nestedCenter = centerOf(screen.getByTestId("m-nested").element())
    expect(nestedCenter.x).toBeCloseTo(innerRect.left + innerRect.width / 2, 0)

    // Link underneath custom origin mark remains clickable and focus ring stays clear
    const linkEl = screen.getByTestId("under-link").element() as HTMLElement
    await userEvent.click(linkEl)
    expect(screen.getByTestId("click-count").element().textContent).toBe("1")
    linkEl.focus()
    expectFocusRingUnclipped(linkEl)

    // Marks stay aria-hidden and outside tab order; axe passes
    for (const mark of Array.from(
      document.querySelectorAll('[data-slot="grid-mark"]'),
    )) {
      expect(mark.getAttribute("aria-hidden")).toBe("true")
      expect(mark.getAttribute("tabindex")).toBeNull()
    }
    const axeResults = await runAxe(gridEl)
    expect(axeResults.violations).toEqual([])

    // RTL mirrors horizontal mark coordinates: (4, 3) moves to left edge, origin to right edge
    await userEvent.click(screen.getByTestId("toggle-dir"))
    await nextFrames(2)
    const rtlGridRect = gridEl.getBoundingClientRect()
    const rtlFarCenter = centerOf(farMark)
    const rtlOriginCenter = centerOf(screen.getByTestId("m-origin").element())
    expect(rtlFarCenter.x).toBeCloseTo(rtlGridRect.left, 0)
    expect(rtlOriginCenter.x).toBeCloseTo(rtlGridRect.right, 0)
  })

  it.each(["ltr", "rtl"] as const)(
    "resolves padded endpoints against the last tracks in %s",
    async (dir) => {
      const screen = await render(
        <Grid
          dir={dir}
          columns={2}
          rows={2}
          cornerMarks="crop"
          style={{
            width: 300,
            height: 240,
            padding: "8px 24px 20px 12px",
            gap: "8.5px 14px",
          }}
        >
          <GridCell colStart={2} rowStart={2} data-testid="last" />
          <GridMark x="end" y={2} data-testid="logical" />
          <GridMark x={3} y={2} data-testid="numeric-loser" />
          <GridMark x={3} y={3} data-testid="numeric" />
          <GridMark x="end" y="end" data-testid="logical-loser" />
        </Grid>,
      )
      const last = screen.getByTestId("last").element().getBoundingClientRect()
      const end = dir === "ltr" ? last.right : last.left
      const logical = centerOf(screen.getByTestId("logical").element())
      const numeric = centerOf(screen.getByTestId("numeric").element())
      expect(logical.x).toBeCloseTo(end)
      expect(logical.y).toBeCloseTo(last.top - 4.25)
      expect(numeric.x).toBeCloseTo(end)
      expect(numeric.y).toBeCloseTo(last.bottom)
      for (const id of ["numeric-loser", "logical-loser"]) {
        expect(
          screen.getByTestId(id).element().getBoundingClientRect().width,
        ).toBe(0)
      }
    },
  )

  it("resolves implicit-track corner priority in LTR and RTL when pinning and releasing a second card on row 1", async () => {
    function ImplicitHarness() {
      const [pinSecond, setPinSecond] = useState(true)
      const [dir, setDir] = useState<"ltr" | "rtl">("ltr")
      const [mode, setMode] = useState<"line2" | "line3" | "end">("line2")

      return (
        <div dir={dir} className="overflow-hidden p-8">
          <button
            type="button"
            data-testid="toggle-pin"
            onClick={() => setPinSecond((v) => !v)}
          >
            Pin
          </button>
          <button
            type="button"
            data-testid="toggle-dir"
            onClick={() => setDir((d) => (d === "ltr" ? "rtl" : "ltr"))}
          >
            Dir
          </button>
          <button
            type="button"
            data-testid="mode-2"
            onClick={() => setMode("line2")}
          >
            Line 2
          </button>
          <button
            type="button"
            data-testid="mode-3"
            onClick={() => setMode("line3")}
          >
            Line 3
          </button>
          <button
            type="button"
            data-testid="mode-end"
            onClick={() => setMode("end")}
          >
            End
          </button>

          <div style={{ width: "300px", marginTop: "16px" }}>
            <Grid
              data-testid="implicit-grid"
              columns={1}
              guides={false}
              cornerMarks="crosshair"
              style={{ columnGap: "14.5px", rowGap: "10px" }}
            >
              <GridCell rowStart={1} style={{ height: "40px" }}>
                Card A
              </GridCell>
              <GridCell
                rowStart={pinSecond ? 1 : "auto"}
                style={{ height: "40px" }}
              >
                Card B
              </GridCell>
              {mode === "line2" ? (
                <GridMark data-testid="active-mark" x={2} y={1} finish="dots" />
              ) : null}
              {mode === "line3" ? (
                <GridMark data-testid="active-mark" x={3} y={1} finish="dots" />
              ) : null}
              {mode === "end" ? (
                <GridMark
                  data-testid="active-mark"
                  x="end"
                  y={1}
                  finish="dots"
                />
              ) : null}
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<ImplicitHarness />)
    await nextFrames(2)

    const gridEl = screen.getByTestId("implicit-grid").element()
    const checkCornerSeHidden = () => {
      const cm = gridEl.querySelector('[data-slot="corner-marks"]')!
      return (
        getComputedStyle(cm).getPropertyValue("--_corner-start-end").trim() ===
        "transparent"
      )
    }

    for (const direction of ["ltr", "rtl"] as const) {
      if (direction === "rtl") {
        await userEvent.click(screen.getByTestId("toggle-dir"))
        await nextFrames(2)
      }

      // Pinned (2 columns: 1 declared + 1 implicit)
      await userEvent.click(screen.getByTestId("mode-2"))
      await nextFrames(2)
      const pinnedGridRect = gridEl.getBoundingClientRect()
      const line2Mark = screen.getByTestId("active-mark").element()
      const line2Center = centerOf(line2Mark)
      expect(line2Mark.getBoundingClientRect().width).toBeGreaterThan(0)
      expect(line2Center.x).toBeGreaterThan(pinnedGridRect.left + 10)
      expect(line2Center.x).toBeLessThan(pinnedGridRect.right - 10)
      expect(checkCornerSeHidden()).toBe(false)

      await userEvent.click(screen.getByTestId("mode-3"))
      await nextFrames(2)
      const line3Mark = screen.getByTestId("active-mark").element()
      expect(line3Mark.getBoundingClientRect().width).toBeGreaterThan(0)
      expect(checkCornerSeHidden()).toBe(true)

      await userEvent.click(screen.getByTestId("mode-end"))
      await nextFrames(2)
      expect(checkCornerSeHidden()).toBe(true)

      // Release second card's rowStart (back to 1 column)
      await userEvent.click(screen.getByTestId("toggle-pin"))
      await nextFrames(2)

      // `end` still tracks outer edge and suppresses corner
      const endCenter = centerOf(screen.getByTestId("active-mark").element())
      const releasedRect = gridEl.getBoundingClientRect()
      expect(endCenter.x).toBeCloseTo(
        direction === "ltr" ? releasedRect.right : releasedRect.left,
        0,
      )
      expect(checkCornerSeHidden()).toBe(true)

      // Line 2 now replaces the corner
      await userEvent.click(screen.getByTestId("mode-2"))
      await nextFrames(2)
      expect(
        screen.getByTestId("active-mark").element().getBoundingClientRect()
          .width,
      ).toBeGreaterThan(0)
      expect(checkCornerSeHidden()).toBe(true)

      // Line 3 disappears (0x0) and restores corner
      await userEvent.click(screen.getByTestId("mode-3"))
      await nextFrames(2)
      expect(
        screen.getByTestId("active-mark").element().getBoundingClientRect()
          .width,
      ).toBe(0)
      expect(checkCornerSeHidden()).toBe(false)

      // Re-pin before next direction loop
      await userEvent.click(screen.getByTestId("toggle-pin"))
      await nextFrames(2)
    }
  })

  it("resolves arbitrary JSX-order ties, CSS-hidden reservation, removal release, suppressed corners, and scripts-disabled first paint", async () => {
    function TieHarness() {
      const [cols, setCols] = useState(3)
      const [reversed, setReversed] = useState(false)
      const [hideWinnerCss, setHideWinnerCss] = useState(false)
      const [removeWinnerJsx, setRemoveWinnerJsx] = useState(false)

      const dot = (
        <GridMark
          key="dot"
          data-testid="tie-dot"
          x={4}
          y={1}
          finish="dots"
          className={hideWinnerCss ? "hidden" : undefined}
        />
      )
      const cross = (
        <GridMark
          key="cross"
          data-testid="tie-cross"
          x="end"
          y={1}
          finish="crosshair"
        />
      )

      return (
        <div className="p-8">
          <button type="button" data-testid="cols-2" onClick={() => setCols(2)}>
            2
          </button>
          <button type="button" data-testid="cols-3" onClick={() => setCols(3)}>
            3
          </button>
          <button type="button" data-testid="cols-4" onClick={() => setCols(4)}>
            4
          </button>
          <button
            type="button"
            data-testid="toggle-order"
            onClick={() => setReversed((v) => !v)}
          >
            Order
          </button>
          <button
            type="button"
            data-testid="toggle-css-hide"
            onClick={() => setHideWinnerCss((v) => !v)}
          >
            CSS Hide
          </button>
          <button
            type="button"
            data-testid="toggle-jsx-remove"
            onClick={() => setRemoveWinnerJsx((v) => !v)}
          >
            JSX Remove
          </button>

          <div style={{ width: "360px", marginTop: "16px" }}>
            <Grid
              data-testid="tie-grid"
              columns={cols}
              rows={2}
              cornerMarks="crop"
              className="[--corner-start-start:transparent]"
            >
              <GridCell style={{ height: "40px" }}>1</GridCell>
              <GridCell style={{ height: "40px" }}>2</GridCell>
              <GridCell style={{ height: "40px" }}>3</GridCell>
              <GridCell style={{ height: "40px" }}>4</GridCell>
              {reversed
                ? [cross, removeWinnerJsx ? null : dot]
                : [removeWinnerJsx ? null : dot, cross]}
              {/* Explicit mark still permitted on a CSS-suppressed corner */}
              <GridMark
                data-testid="suppressed-corner-mark"
                x="start"
                y="start"
                finish="dots"
              />
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<TieHarness />)
    await nextFrames(2)

    const widthOf = (id: string) =>
      screen.getByTestId(id).element().getBoundingClientRect().width

    // Explicit mark permitted on CSS-suppressed start-start corner
    expect(widthOf("suppressed-corner-mark")).toBeGreaterThan(0)

    // Order: dot(4, 1) before cross(end, 1) across 3 -> 4 -> 2 -> 3
    expect(widthOf("tie-dot")).toBeGreaterThan(0)
    expect(widthOf("tie-cross")).toBe(0)

    await userEvent.click(screen.getByTestId("cols-4"))
    await nextFrames(2)
    expect(widthOf("tie-dot")).toBeGreaterThan(0)
    expect(widthOf("tie-cross")).toBeGreaterThan(0)

    await userEvent.click(screen.getByTestId("cols-2"))
    await nextFrames(2)
    expect(widthOf("tie-dot")).toBe(0)
    expect(widthOf("tie-cross")).toBeGreaterThan(0)

    await userEvent.click(screen.getByTestId("cols-3"))
    await nextFrames(2)
    expect(widthOf("tie-dot")).toBeGreaterThan(0)
    expect(widthOf("tie-cross")).toBe(0)

    // CSS-hidden winner leaves a blank reserved point (cross stays 0)
    await userEvent.click(screen.getByTestId("toggle-css-hide"))
    await nextFrames(2)
    expect(widthOf("tie-dot")).toBe(0)
    expect(widthOf("tie-cross")).toBe(0)

    // JSX removal releases the point immediately so cross appears
    await userEvent.click(screen.getByTestId("toggle-jsx-remove"))
    await nextFrames(2)
    expect(widthOf("tie-cross")).toBeGreaterThan(0)

    // Restore dot and reverse JSX order: only ties change (at 3 cols cross wins; at 4 cols both appear)
    await userEvent.click(screen.getByTestId("toggle-css-hide"))
    await userEvent.click(screen.getByTestId("toggle-jsx-remove"))
    await userEvent.click(screen.getByTestId("toggle-order"))
    await nextFrames(2)
    expect(widthOf("tie-cross")).toBeGreaterThan(0)
    expect(widthOf("tie-dot")).toBe(0)

    await userEvent.click(screen.getByTestId("cols-4"))
    await nextFrames(2)
    expect(widthOf("tie-cross")).toBeGreaterThan(0)
    expect(widthOf("tie-dot")).toBeGreaterThan(0)

    // Scripts-disabled iframe verifies initial CSS paint without any client JS
    const iframe = document.createElement("iframe")
    iframe.setAttribute("sandbox", "allow-same-origin")
    iframe.style.width = "480px"
    iframe.style.height = "360px"
    document.body.appendChild(iframe)
    try {
      await new Promise<void>((resolve) => {
        iframe.addEventListener("load", () => resolve(), { once: true })
        iframe.srcdoc = buildScriptsDisabledMarkSrcDoc()
      })
      const doc = iframe.contentDocument!
      const win = iframe.contentWindow as Window & {
        __MARK_SCRIPT_RAN?: boolean
      }
      expect(win.__MARK_SCRIPT_RAN).toBeUndefined()
      expect(
        doc.getElementById("ssr-dot")!.getBoundingClientRect().width,
      ).toBeGreaterThan(0)
      expect(
        doc.getElementById("ssr-cross")!.getBoundingClientRect().width,
      ).toBe(0)
      expect(
        doc.getElementById("ssr-custom")!.getBoundingClientRect().width,
      ).toBeGreaterThan(0)
      expect(
        doc.getElementById("ssr-col-2")!.getBoundingClientRect().width,
      ).toBeGreaterThan(0)
      expect(
        doc.getElementById("ssr-col-missing")!.getBoundingClientRect().width,
      ).toBe(0)
    } finally {
      iframe.remove()
    }
  })

  it.each([
    { group: "flat", add: true },
    { group: "flat", add: false },
    { group: "nested", add: true },
    { group: "nested", add: false },
    { group: "root", add: true },
    { group: "root", add: false },
  ])(
    "preserves an edited field across competing marks (group=$group, add=$add)",
    async ({ group, add }) => {
      const fixture = (marked: boolean) => {
        const fields = [
          <GridCell key="field">
            <input aria-label="Draft" defaultValue="Note" />
          </GridCell>,
          <GridMark key="mark" id="persistent" x={2} y={2} />,
        ]
        const mark = <GridMark key="mark" id="toggle" x={2} y={2} />
        const children =
          group === "root"
            ? marked
              ? [fields, mark]
              : [fields]
            : [
                <Fragment key="priority">{marked && mark}</Fragment>,
                <Fragment key="fields">
                  {group === "nested" ? [fields] : fields}
                </Fragment>,
              ]
        return (
          <Grid columns={3} rows={2} style={{ width: 420, height: 160 }}>
            {children}
          </Grid>
        )
      }
      const markedWinner = group === "root" ? "persistent" : "toggle"
      const errors = vi.spyOn(console, "error")
      try {
        const view = await render(fixture(!add))
        const winner = () =>
          [...view.container.querySelectorAll('[data-slot="grid-mark"]')]
            .filter((mark) => mark.getBoundingClientRect().width > 0)
            .map((mark) => mark.id)
        expect(winner()).toEqual([add ? "persistent" : markedWinner])
        const field = view.container.querySelector("input")!
        field.focus()
        field.value = "edited draft"
        field.setSelectionRange(2, 6)

        await view.rerender(fixture(add))
        expect(winner()).toEqual([add ? markedWinner : "persistent"])
        const current = view.container.querySelector("input")!
        expect({
          sameNode: current === field,
          focused: document.activeElement === current,
          value: current.value,
          selection: [current.selectionStart, current.selectionEnd],
        }).toEqual({
          sameNode: true,
          focused: true,
          value: "edited draft",
          selection: [2, 6],
        })
        expect(errors).not.toHaveBeenCalled()
      } finally {
        errors.mockRestore()
      }
    },
  )

  it("moves responsive x/y in both modes, keeps keyed-fragment input identity on mark removal, and counts zero runtime reads/observers", async () => {
    const counter = createLayoutRuntimeCounter()
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      function ResponsiveAndKeyedHarness() {
        const [width, setWidth] = useState(320)
        const [showMark, setShowMark] = useState(true)
        const [markColor, setMarkColor] = useState("rgb(15, 23, 42)")

        return (
          <div className="p-6">
            <button
              type="button"
              data-testid="set-wide"
              onClick={() => setWidth(560)}
            >
              Wide
            </button>
            <button
              type="button"
              data-testid="set-narrow"
              onClick={() => setWidth(320)}
            >
              Narrow
            </button>
            <button
              type="button"
              data-testid="remove-mark"
              onClick={() => setShowMark(false)}
            >
              Remove mark
            </button>
            <button
              type="button"
              data-testid="recolor"
              onClick={() => setMarkColor("rgb(29, 78, 216)")}
            >
              Recolor
            </button>

            <div style={{ width: `${width}px`, marginTop: "12px" }}>
              <Grid
                data-testid="resp-grid"
                columns={4}
                rows={2}
                cornerMarks="crosshair"
                style={{ "--mark-color": markColor } as CSSProperties}
              >
                <Fragment key="marks">
                  {showMark ? (
                    <GridMark
                      key="item"
                      data-testid="resp-mark"
                      x={{ base: 2, md: 4 }}
                      y={{ base: 1, lg: "end" }}
                      finish="dots"
                    />
                  ) : null}
                </Fragment>
                <Fragment key="fields">
                  <GridCell key="item" className="p-2">
                    <input
                      data-testid="keyed-input"
                      aria-label="Keyed field"
                      defaultValue="hello"
                    />
                  </GridCell>
                </Fragment>
                <GridCell style={{ height: "40px" }}>2</GridCell>
                <GridCell style={{ height: "40px" }}>3</GridCell>
                <GridCell style={{ height: "40px" }}>4</GridCell>
              </Grid>
            </div>

            <div style={{ width: `${width}px`, marginTop: "12px" }}>
              <Grid
                data-testid="vp-grid"
                columns={4}
                rows={2}
                responsive="viewport"
              >
                <GridCell style={{ height: "36px" }}>V1</GridCell>
                <GridCell style={{ height: "36px" }}>V2</GridCell>
                <GridCell style={{ height: "36px" }}>V3</GridCell>
                <GridCell style={{ height: "36px" }}>V4</GridCell>
                <GridMark<"viewport">
                  data-testid="vp-mark"
                  x={{ base: 2, md: 4 }}
                  y={1}
                  finish="dots"
                />
              </Grid>
            </div>
          </div>
        )
      }

      const screen = await render(<ResponsiveAndKeyedHarness />)
      await nextFrames(2)

      // Responsive mark alone on fixed tracks adds 0 grid-scope wrappers
      const respGrid = screen.getByTestId("resp-grid").element()
      expect(respGrid.closest('[data-slot="grid-scope"]')).toBeNull()

      // Below md (320px < 448px): mark at x=2, y=1
      const narrowPos = counter.whilePaused(() => {
        const g = respGrid.getBoundingClientRect()
        const m = centerOf(screen.getByTestId("resp-mark").element())
        return {
          relX: (m.x - g.left) / g.width,
          relY: (m.y - g.top) / g.height,
        }
      })
      expect(narrowPos.relX).toBeCloseTo(0.25, 1)
      expect(narrowPos.relY).toBeCloseTo(0, 1)

      // Edit and select text in keyed fragment input
      const inputBefore = counter.whilePaused(() => {
        const el = screen
          .getByTestId("keyed-input")
          .element() as HTMLInputElement
        el.focus()
        el.value = "edited-value"
        el.setSelectionRange(2, 6)
        return el
      })

      // Widen above lg (560px >= 512px): mark moves to x=4, y=end
      await userEvent.click(screen.getByTestId("set-wide"))
      await nextFrames(2)
      const widePos = counter.whilePaused(() => {
        const g = respGrid.getBoundingClientRect()
        const m = centerOf(screen.getByTestId("resp-mark").element())
        return {
          relX: (m.x - g.left) / g.width,
          relY: (m.y - g.top) / g.height,
        }
      })
      expect(widePos.relX).toBeCloseTo(0.75, 1)
      expect(widePos.relY).toBeCloseTo(1, 1)

      // Recolor and remove the ONLY responsive mark: input DOM node, value, focus, and selection survive
      await userEvent.click(screen.getByTestId("recolor"))
      await userEvent.click(screen.getByTestId("remove-mark"))
      await nextFrames(2)

      counter.whilePaused(() => {
        const inputAfter = screen
          .getByTestId("keyed-input")
          .element() as HTMLInputElement
        expect(inputAfter).toBe(inputBefore)
        expect(inputAfter.value).toBe("edited-value")
        expect(inputAfter.selectionStart).toBe(2)
        expect(inputAfter.selectionEnd).toBe(6)
      })
      expect(errorSpy).not.toHaveBeenCalled()

      expect(counter.snapshot()).toEqual({
        geometryReads: 0,
        observers: 0,
        subscriptions: 0,
      })

      // Negative control
      respGrid.getBoundingClientRect()
      expect(counter.snapshot().geometryReads).toBeGreaterThanOrEqual(1)
    } finally {
      errorSpy.mockRestore()
      counter.restore()
    }
  })
})
