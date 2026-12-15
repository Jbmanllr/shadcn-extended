import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { gzipSync } from "node:zlib"
import { createRef, Fragment } from "react"
import react from "@vitejs/plugin-react"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { build, type Plugin } from "vite"
import { describe, expect, it, vi } from "vitest"

import { Container } from "@/components/ui/shadcn-extended/container"
import {
  CORNER_MARKS_FINISHES,
  CornerMarks,
} from "@/components/ui/shadcn-extended/corner-marks"
import {
  GRID_BREAKPOINTS,
  Grid,
  GridCell,
  GridMark,
  type GridMarkCoord,
  type GridMarkProps,
} from "@/components/ui/shadcn-extended/grid"
import { Section } from "@/components/ui/shadcn-extended/section"

import cornerMarksManifest from "../../../registry/shadcn/ui/layout/corner-marks.manifest.json"
import gridManifest from "../../../registry/shadcn/ui/layout/grid/grid.manifest.json"
import { serializeManifestCssTree } from "../../../scripts/lib/css-syntax.mjs"
import { cornerMarkCeilings } from "../../../scripts/quality/limits"
import {
  validateManifestCssMirrorSync,
  validateNoStaticJsxInspection,
} from "../../../scripts/lib/governance-invariants.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { registryAliasPlugin } from "../../../scripts/lib/vite-aliases.mjs"
import {
  bundleFixture,
  findActiveModulesMatching,
} from "../../setup/rolldown-bundle-helper"

const GRID_DIR = path.join(ROOT_DIR, "registry/shadcn/ui/layout/grid")
const GRID_MANIFEST_REL = "registry/shadcn/ui/layout/grid/grid.manifest.json"

function countOpenTags(html: string): RegExpExecArray[] {
  const regex = /<([a-z][a-z0-9-]*)\b([^>]*)>/gi
  const results: RegExpExecArray[] = []
  let match = regex.exec(html)
  while (match !== null) {
    results.push(match)
    match = regex.exec(html)
  }
  return results
}

function measureMarkupElements(html: string) {
  const tags = countOpenTags(html)
  const countAttr = (pattern: RegExp) =>
    tags.filter((m) => pattern.test(m[2] ?? "")).length

  return {
    total: tags.length,
    grids: countAttr(/\bdata-slot="grid"/),
    scopes: countAttr(/\bdata-slot="grid-scope"/),
    cells: countAttr(/\bdata-slot="grid-cell"/),
    guides: countAttr(/\bdata-slot="grid-guide"/),
    gutters: countAttr(/\bdata-grid-gutter\b/),
    marks: countAttr(/\bdata-slot="grid-mark"/),
    markProbes: countAttr(/\bdata-grid-mark-probe=/),
    cornerMarks: countAttr(/\bdata-slot="corner-marks"/),
    cornerGates: countAttr(/\bdata-grid-corner-gate\b/),
    sections: countAttr(/\bdata-slot="section"/),
    containers: countAttr(/\bdata-slot="container"/),
  }
}

function minifyCssForBudget(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,>+~])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim()
}

async function buildProductionServerModule(
  entrySource: string,
): Promise<string> {
  const virtualId = "\0grid-marks-flight-entry.tsx"
  const virtualPlugin: Plugin = {
    name: "grid-marks-virtual-flight-entry",
    resolveId(id) {
      return id === virtualId ? id : null
    },
    load(id) {
      return id === virtualId ? entrySource : null
    },
  }
  const result = await build({
    configFile: false,
    mode: "production",
    logLevel: "silent",
    oxc: { jsx: { development: false } },
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    plugins: [registryAliasPlugin(), react(), virtualPlugin],
    build: {
      write: false,
      minify: false,
      target: "es2022",
      rolldownOptions: {
        input: virtualId,
        preserveEntrySignatures: "strict",
        external: ["react", "react-dom", "react/jsx-runtime", "cn"],
      },
    },
  })
  const outputs = Array.isArray(result) ? result : [result]
  const firstOutput = outputs[0]
  if (firstOutput === undefined || !("output" in firstOutput)) {
    throw new Error("Expected Vite/Rolldown build output")
  }
  const entryChunk = firstOutput.output.find(
    (entry) => entry.type === "chunk" && entry.isEntry,
  )
  if (!entryChunk || entryChunk.type !== "chunk") {
    throw new Error("Expected entry chunk")
  }
  return entryChunk.code
}

async function bundleMinifiedClientBytes(entrySource: string): Promise<number> {
  const virtualId = "\0grid-marks-client-bytes.tsx"
  const virtualPlugin: Plugin = {
    name: "grid-marks-client-bytes",
    resolveId(id) {
      return id === virtualId ? id : null
    },
    load(id) {
      return id === virtualId ? entrySource : null
    },
  }
  const result = await build({
    configFile: false,
    mode: "production",
    logLevel: "silent",
    oxc: { jsx: { development: false } },
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    plugins: [registryAliasPlugin(), react(), virtualPlugin],
    build: {
      write: false,
      minify: true,
      target: "es2022",
      rolldownOptions: {
        input: virtualId,
        external: ["react", "react-dom", "react/jsx-runtime", "cn"],
      },
    },
  })
  const outputs = Array.isArray(result) ? result : [result]
  const firstOutput = outputs[0]
  if (firstOutput === undefined || !("output" in firstOutput)) {
    throw new Error("Expected Vite/Rolldown build output")
  }
  const code = firstOutput.output
    .filter((entry) => entry.type === "chunk")
    .map((entry) => entry.code)
    .join("\n")
  return gzipSync(Buffer.from(code, "utf8"), { level: 9 }).length
}

describe("GridMark SSR contract, types, validation, and priority wiring", () => {
  it("reuses line measurements as fixed marks fill the grid beside a responsive mark and corners", () => {
    const renderMarks = (count: number) =>
      measureMarkupElements(
        renderToStaticMarkup(
          <Grid columns={10} rows={10} cornerMarks="dots">
            <GridMark x={{ base: 1, md: "end" }} y={1} />
            {Array.from({ length: count }, (_, i) => (
              <GridMark
                key={i}
                x={(i % 10) + 1}
                y={((i + Math.floor(i / 10)) % 10) + 1}
              />
            ))}
          </Grid>,
        ),
      )
    const diagonal = renderMarks(10)
    const full = renderMarks(100)
    expect(full.marks).toBe(101)
    expect(full.markProbes).toBe(diagonal.markProbes)
    expect(full.total - diagonal.total).toBe(90)
  })

  it("does not probe every empty row before an isolated cell with guides off", () => {
    const probes = (rowStart: number) =>
      measureMarkupElements(
        renderToStaticMarkup(
          <Grid columns={2} guides={false}>
            <GridCell colStart={1} rowStart={rowStart} />
            <GridMark x={1} y="end" />
          </Grid>,
        ),
      ).markProbes
    expect(probes(1000)).toEqual(probes(10))
  })

  it("scales end probes with possible boundaries instead of the height of two equal spans", () => {
    const probes = (span: number) =>
      measureMarkupElements(
        renderToStaticMarkup(
          <Grid columns={1} guides={false}>
            <GridCell rowSpan={span} />
            <GridCell rowSpan={span} />
            <GridMark x={1} y="end" />
          </Grid>,
        ),
      ).markProbes
    expect(probes(1000)).toEqual(probes(10))
  })

  it("ignores an unused guide hint when placing an end mark after grouped cells", () => {
    function Group() {
      return (
        <>
          <GridCell />
          <GridCell />
        </>
      )
    }
    const renderGroup = (guideRows?: number) =>
      renderToStaticMarkup(
        <Grid columns={2} guides={false} guideRows={guideRows}>
          <Group />
          <GridMark x={1} y="end" />
        </Grid>,
      )
    expect(renderGroup(1000).length).toBe(renderGroup().length)
  })

  it("checks a single end for a stack of visible full-width cells", () => {
    const probes = (count: number) =>
      measureMarkupElements(
        renderToStaticMarkup(
          <Grid columns={2} guides={false}>
            {Array.from({ length: count }, (_, i) => (
              <GridCell key={i} colSpan={2} rowSpan={2 ** (i + 2)} />
            ))}
            <GridMark x={1} y="end" />
          </Grid>,
        ),
      ).markProbes
    expect(probes(10)).toEqual(probes(2))
  })

  it("avoids a probe for every subset of tall auto-placed cells", () => {
    const probes = (count: number) =>
      measureMarkupElements(
        renderToStaticMarkup(
          <Grid columns={2} guides={false}>
            {Array.from({ length: count }, (_, i) => (
              <GridCell key={i} rowSpan={2 ** i} />
            ))}
            <GridMark x={1} y="end" />
          </Grid>,
        ),
      ).markProbes
    expect(probes(10)).toBeLessThanOrEqual(probes(5) * 2)
  })

  it("shares moving lines and keeps priority markup proportional as responsive rows fill", () => {
    const renderRows = (count: number) => {
      const html = renderToStaticMarkup(
        <Grid columns={10} rows={10} cornerMarks="dots">
          {Array.from({ length: count }, (_, i) => {
            const x = (i % 10) + 1
            const y = ((i + Math.floor(i / 10)) % 10) + 1
            return (
              <GridMark
                key={i}
                x={{ base: x, md: 11 - x }}
                y={{ base: y, md: 11 - y }}
              />
            )
          })}
        </Grid>,
      )
      return { bytes: Buffer.byteLength(html), ...measureMarkupElements(html) }
    }
    const diagonal = renderRows(10)
    const half = renderRows(50)
    const full = renderRows(100)
    expect(full.marks).toBe(100)
    expect.soft(full.total - diagonal.total).toBe(90)
    expect(full.bytes).toBeLessThan(half.bytes * 2.5)
  })

  it("bounds priority markup when different subsets move at three breakpoints", () => {
    const tiers = ["sm", "md", "lg"] as const
    const renderRows = (count: number) =>
      renderToStaticMarkup(
        <Grid columns={10} rows={10}>
          {Array.from({ length: count }, (_, i) => {
            const destination = (i * 37 + 9) % 100
            return (
              <GridMark
                key={i}
                x={{
                  base: (i % 10) + 1,
                  [tiers[i % 3]]: (destination % 10) + 1,
                }}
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
    expect(Buffer.byteLength(renderRows(100))).toBeLessThan(
      Buffer.byteLength(renderRows(50)) * 2.5,
    )
  })

  it("renders aria-hidden grid-mark span with default crosshair, dots, custom children, and spread protection", () => {
    const spanRef = createRef<HTMLSpanElement>()
    const forgedSpread: Record<string, unknown> = {
      "data-slot": "fake-mark",
      "data-finish": "dots",
      "aria-hidden": "false",
      tabIndex: 0,
      inert: false,
      render: "nope",
      asChild: true,
      __gridMarkBinding: { showExpr: "0" },
      "data-testid": "safe-mark",
      "data-category": "accent",
    }
    const narrowedSpread: { readonly id: string; readonly className?: string } =
      Object.assign(
        { id: "mark-narrow", className: "[--mark-color:var(--primary)]" },
        {
          "data-slot": "forged-narrow",
          "data-finish": "custom",
          "aria-hidden": "false",
        },
      )

    const html = renderToStaticMarkup(
      <Grid columns={3} rows={2}>
        <GridMark x={4} y={3} ref={spanRef} {...(forgedSpread as object)} />
        <GridMark x={2} y={2} finish="dots" {...narrowedSpread} />
        <GridMark x="start" y="end">
          <svg width="10" height="10" aria-hidden="true" />
        </GridMark>
      </Grid>,
    )

    expect(html).toContain('data-slot="grid-mark"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('data-finish="crosshair"')
    expect(html).toContain('data-finish="dots"')
    expect(html).toContain('data-finish="custom"')
    expect(html).toContain('data-testid="safe-mark"')
    expect(html).toContain('data-category="accent"')
    expect(html).toContain('id="mark-narrow"')
    expect(html).toContain("<svg")
    expect(html).not.toContain("fake-mark")
    expect(html).not.toContain("forged-narrow")
    expect(html).not.toContain('aria-hidden="false"')
    expect(html).not.toMatch(/tabindex=/i)
    expect(html).not.toContain("__gridMarkBinding")
    expect(html).not.toContain("asChild")
  })

  it("enforces responsive coordinate types, base requirement, registered keys, and explicit mode narrowing", () => {
    const containerKeys = Object.keys(GRID_BREAKPOINTS.container)
    const viewportKeys = Object.keys(GRID_BREAKPOINTS.viewport)
    expect(containerKeys).toEqual([
      "3xs",
      "2xs",
      "xs",
      "sm",
      "md",
      "lg",
      "xl",
      "2xl",
      "3xl",
      "4xl",
      "5xl",
      "6xl",
      "7xl",
    ])
    expect(viewportKeys).toEqual(["sm", "md", "lg", "xl", "2xl"])
    for (const key of containerKeys) {
      const entry =
        GRID_BREAKPOINTS.container[
          key as keyof typeof GRID_BREAKPOINTS.container
        ]
      expect(entry.markX).toContain(`@${key}/grid-space:`)
      expect(entry.markY).toContain(`@${key}/grid-space:`)
      expect(entry.cutV).toContain(`@${key}/grid-space:`)
      expect(entry.cutH).toContain(`@${key}/grid-space:`)
    }
    for (const key of viewportKeys) {
      const entry =
        GRID_BREAKPOINTS.viewport[key as keyof typeof GRID_BREAKPOINTS.viewport]
      expect(entry.markX).toContain(`${key}:`)
      expect(entry.markY).toContain(`${key}:`)
      expect(entry.cutV).toContain(`${key}:`)
      expect(entry.cutH).toContain(`${key}:`)
    }

    const scalarCoord: GridMarkCoord = "end"
    const unionMark: GridMarkProps = {
      x: { base: 2, "3xs": 1, md: 4, "7xl": "end" },
      y: { base: 1, lg: "end" },
    }
    const containerNarrowed: GridMarkProps<"container"> = {
      x: { base: 2, "3xs": 3, md: 4 },
      y: { base: "start", "6xl": "end" },
    }
    const viewportNarrowed: GridMarkProps<"viewport"> = {
      x: { base: 2, md: 4 },
      y: scalarCoord,
    }
    expect(unionMark.x).toBeDefined()
    expect(containerNarrowed.x).toBeDefined()
    expect(viewportNarrowed.x).toBeDefined()

    // Negative type assertions (never executed at runtime; verified by `pnpm typecheck`).
    const typeChecks = () => {
      // @ts-expect-error GridMark requires both x and y coordinates
      const missingY = <GridMark x={2} />
      // @ts-expect-error GridMark requires both x and y coordinates
      const missingX = <GridMark y={2} />
      // @ts-expect-error Responsive x requires base key
      const emptyX = <GridMark x={{}} y={1} />
      // @ts-expect-error Responsive y requires base key
      const noBaseY = <GridMark x={1} y={{ md: 2 }} />
      // @ts-expect-error Reject unknown breakpoint names
      const unknownKey = <GridMark x={{ base: 1, tablet: 2 }} y={1} />
      // @ts-expect-error Reject inline width keys such as 420px
      const inlineWidth = <GridMark x={{ base: 1, "420px": 2 }} y={1} />
      // @ts-expect-error Viewport mode GridMark rejects container-only key 3xs
      const vpKey = <GridMark<"viewport"> x={{ base: 1, "3xs": 2 }} y={1} />
      // @ts-expect-error GridMark finish only allows crosshair or dots
      const badFinish = <GridMark x={1} y={1} finish="crop" />
      // @ts-expect-error Reserved data-slot cannot be overridden
      const badSlot = <GridMark x={1} y={1} data-slot="custom" />
      // @ts-expect-error Reserved data-finish cannot be overridden
      const badDataFinish = <GridMark x={1} y={1} data-finish="dots" />
      // @ts-expect-error GridMark owns the sizing mode
      const badSizing = <GridMark x={1} y={1} data-grid-mark-sized="" />
      // @ts-expect-error Reserved aria-hidden cannot be overridden
      const badAria = <GridMark x={1} y={1} aria-hidden={false} />
      // @ts-expect-error Decorative marks cannot enter the tab order
      const badTabIndex = <GridMark x={1} y={1} tabIndex={0} />
      // @ts-expect-error V1 omits render prop on GridMark
      const badRender = <GridMark x={1} y={1} render={<div />} />
      // @ts-expect-error V1 omits asChild prop on GridMark
      const badAsChild = <GridMark x={1} y={1} asChild />
      return [
        missingY,
        missingX,
        emptyX,
        noBaseY,
        unknownKey,
        inlineWidth,
        vpKey,
        badFinish,
        badSlot,
        badDataFinish,
        badSizing,
        badAria,
        badTabIndex,
        badRender,
        badAsChild,
      ]
    }
    expect(typeof typeChecks).toBe("function")
  })

  it("warns only in development on invalid scalar/tier coordinates, hides mark, reserves nothing, and recovers at valid tiers", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const originalEnv = process.env.NODE_ENV
    try {
      const invalids: unknown[] = [
        0,
        -2,
        1.5,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        "middle",
      ]
      for (const bad of invalids) {
        warnSpy.mockClear()
        const html = renderToStaticMarkup(
          <Grid columns={3} rows={2} cornerMarks="crosshair">
            <GridMark x={bad as GridMarkCoord} y={1} />
          </Grid>,
        )
        expect(warnSpy).toHaveBeenCalled()
        expect(html).toContain("--_m-show:0")
        const counts = measureMarkupElements(html)
        // Always-invalid mark emits 0 probes and 0 corner gates (reserves nothing).
        expect(counts.markProbes).toBe(0)
        expect(counts.cornerGates).toBe(0)
        expect(counts.cornerMarks).toBe(1)
      }

      // Responsive recovery: invalid base recovers at md; unknown key warns and is ignored.
      warnSpy.mockClear()
      const recoverHtml = renderToStaticMarkup(
        <Grid columns={4} rows={2}>
          <GridMark
            x={
              {
                base: 0,
                sm: -1,
                md: 4,
                "420px": 2,
              } as unknown as GridMarkCoord
            }
            y={{ base: 1, lg: "end" }}
          />
        </Grid>,
      )
      expect(warnSpy).toHaveBeenCalled()
      expect(recoverHtml).toContain("--_mxk-base:0")
      expect(recoverHtml).toContain("--_mxk-c-md:3")
      expect(recoverHtml).toContain("--_mxc-c-md:4")
      expect(recoverHtml).toContain(
        "@md/grid-space:[--_mxc-cq:var(--_mxc-c-md)]",
      )
      expect(recoverHtml).toContain("md:[--_mxc-vp:var(--_mxc-v-md)]")
      expect(recoverHtml).not.toContain("420px")

      // Production mode silences dev warnings while still hiding invalid marks.
      process.env.NODE_ENV = "production"
      warnSpy.mockClear()
      const prodHtml = renderToStaticMarkup(
        <Grid columns={3} rows={2}>
          <GridMark x={0} y={Number.NaN} />
        </Grid>,
      )
      expect(warnSpy).not.toHaveBeenCalled()
      expect(prodHtml).toContain("--_m-show:0")
    } finally {
      process.env.NODE_ENV = originalEnv
      warnSpy.mockRestore()
    }
  })

  it("supports direct, array, map, and nested fragment declarations, orders probes ahead of marks, and gates CornerMarks cleanly", () => {
    const coords = [
      { id: "m1", x: 4 as const, y: 1 as const, finish: "dots" as const },
      {
        id: "m2",
        x: "end" as const,
        y: 1 as const,
        finish: "crosshair" as const,
      },
    ]

    const directHtml = renderToStaticMarkup(
      <Grid columns={3} rows={2} cornerMarks="crop">
        <GridMark x={4} y={1} finish="dots" />
        <GridMark x="end" y={1} finish="crosshair" />
      </Grid>,
    )
    const groupedHtml = renderToStaticMarkup(
      <Grid columns={3} rows={2} cornerMarks="crop">
        {[
          <Fragment key="outer">
            <Fragment>
              {coords.map((c) => (
                <GridMark key={c.id} x={c.x} y={c.y} finish={c.finish} />
              ))}
            </Fragment>
          </Fragment>,
        ]}
      </Grid>,
    )
    expect(groupedHtml).toBe(directHtml)

    // Probes must precede GridMark elements in DOM order for legal CSS Anchor Positioning.
    const firstProbeIdx = directHtml.indexOf('data-grid-mark-probe="')
    const firstMarkIdx = directHtml.indexOf('data-slot="grid-mark"')
    const cornerGateIdx = directHtml.indexOf("data-grid-corner-gate")
    expect(firstProbeIdx).toBeGreaterThan(-1)
    expect(firstMarkIdx).toBeGreaterThan(firstProbeIdx)
    expect(cornerGateIdx).toBeGreaterThan(firstMarkIdx)
    expect(directHtml).toContain("anchor-name:--_mp0")
    expect(directHtml).toContain("anchor-name:--_mp1")

    // CSS-hidden winner still emits its probe without `hidden`, reserving its point.
    const cssHiddenWinnerHtml = renderToStaticMarkup(
      <Grid columns={3} rows={2}>
        <GridMark x={2} y={2} finish="dots" className="hidden" />
        <GridMark x={2} y={2} finish="crosshair" />
      </Grid>,
    )
    const probeTags = countOpenTags(cssHiddenWinnerHtml).filter((m) =>
      /\bdata-grid-mark-probe=/.test(m[2] ?? ""),
    )
    expect(probeTags.length).toBeGreaterThanOrEqual(2)
    for (const tag of probeTags) {
      expect(tag[2]).not.toMatch(/\bclass="[^"]*\bhidden\b/)
    }

    // Separate keyed fragments reusing the same child key emit zero React key warnings
    // and preserve exact child references when removing the only responsive mark.
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const withResponsiveMark = renderToString(
        <Grid columns={3} rows={2}>
          <Fragment key="marks">
            <GridMark key="item" x={{ base: 2, md: 4 }} y={1} finish="dots" />
          </Fragment>
          <Fragment key="fields">
            <GridCell key="item">
              <input defaultValue="hello" />
            </GridCell>
          </Fragment>
        </Grid>,
      )
      const withoutMark = renderToString(
        <Grid columns={3} rows={2}>
          <Fragment key="marks">{null}</Fragment>
          <Fragment key="fields">
            <GridCell key="item">
              <input defaultValue="hello" />
            </GridCell>
          </Fragment>
        </Grid>,
      )
      expect(errorSpy).not.toHaveBeenCalled()
      expect(withResponsiveMark.startsWith("<div ")).toBe(true)
      expect(withoutMark.startsWith("<div ")).toBe(true)
      expect(withResponsiveMark).not.toContain('data-slot="grid-scope"')
      expect(withoutMark).not.toContain('data-slot="grid-scope"')
    } finally {
      errorSpy.mockRestore()
    }

    // Static logical corner claims suppress corners directly on 1 CornerMarks span (0 gates).
    const singleStaticCornerHtml = renderToStaticMarkup(
      <Grid columns={3} rows={2} cornerMarks="crop">
        <GridMark x="start" y="start" finish="dots" />
      </Grid>,
    )
    const singleCounts = measureMarkupElements(singleStaticCornerHtml)
    expect(singleCounts.cornerGates).toBe(0)
    expect(singleCounts.cornerMarks).toBe(1)
    expect(singleCounts.markProbes).toBe(0)
    expect(singleStaticCornerHtml).toContain(
      "--_corner-start-start:transparent",
    )

    // Claiming all 4 static corners omits CornerMarks completely.
    const allFourStaticHtml = renderToStaticMarkup(
      <Grid columns={3} rows={2} cornerMarks="crosshair">
        <GridMark x="start" y="start" />
        <GridMark x="end" y="start" />
        <GridMark x="start" y="end" />
        <GridMark x="end" y="end" />
      </Grid>,
    )
    expect(measureMarkupElements(allFourStaticHtml).cornerMarks).toBe(0)
    expect(measureMarkupElements(allFourStaticHtml).cornerGates).toBe(0)
  })

  it("enforces zero scope wrappers for marks, zero unused gutter refs, ADR-0035 3-host corner budgets, and 3-host page-edge budgets (with negative controls)", async () => {
    // 1. Responsive mark alone on fixed tracks adds 0 grid-scope wrappers and 0 duplicate sets.
    const responsiveMarkFixedTracksHtml = renderToStaticMarkup(
      <Grid columns={4} rows={2}>
        <GridCell>A</GridCell>
        <GridCell>B</GridCell>
        <GridMark x={{ base: 2, md: 4 }} y={{ base: 1, lg: "end" }} />
      </Grid>,
    )
    const respCounts = measureMarkupElements(responsiveMarkFixedTracksHtml)
    expect(respCounts.scopes).toBe(0)
    expect(respCounts.cells).toBe(2)
    expect(respCounts.marks).toBe(1)
    expect(responsiveMarkFixedTracksHtml).toContain("@container/grid-space")

    // Viewport mode responsive mark sets data-responsive="viewport" and adds 0 scopes.
    const viewportMarkHtml = renderToStaticMarkup(
      <Grid columns={4} rows={2} responsive="viewport">
        <GridMark<"viewport"> x={{ base: 2, md: 4 }} y={2} />
      </Grid>,
    )
    expect(measureMarkupElements(viewportMarkHtml).scopes).toBe(0)
    expect(viewportMarkHtml).toContain('data-responsive="viewport"')
    expect(viewportMarkHtml).not.toContain("@container/grid-space")

    // 2. Unused gutter ref check: 1x1 grid with guides=false + logical corner mark needs 0 gutters.
    const noGutterMarkHtml = renderToStaticMarkup(
      <Grid columns={1} guides={false}>
        <GridCell>Solo</GridCell>
        <GridMark x="start" y="end" />
      </Grid>,
    )
    expect(measureMarkupElements(noGutterMarkHtml).gutters).toBe(0)
    expect(measureMarkupElements(noGutterMarkHtml).marks).toBe(1)

    // 3. ADR-0035 3-host corner verification: >=3 standalone boxes, 3 Containers, 3 Grids (with & without marks).
    const threeHostsOffHtml = renderToStaticMarkup(
      <div>
        <div className="relative">Box 1</div>
        <div className="relative">Box 2</div>
        <div className="relative">Box 3</div>
        <Container>C1</Container>
        <Container rails>C2</Container>
        <Container rails="start">C3</Container>
        <Grid columns={2} frame={false}>
          <GridCell>G1</GridCell>
        </Grid>
        <Grid columns={2} frame="horizontal">
          <GridCell>G2</GridCell>
        </Grid>
        <Grid columns={2} frame="vertical">
          <GridCell>G3</GridCell>
        </Grid>
      </div>,
    )
    const offCounts = measureMarkupElements(threeHostsOffHtml)
    expect(offCounts.cornerMarks).toBe(0)
    expect(offCounts.marks).toBe(0)
    expect(offCounts.markProbes).toBe(0)
    expect(offCounts.scopes).toBe(0)

    const threeHostsOnHtml = renderToStaticMarkup(
      <div>
        <div className="relative">
          Box 1<CornerMarks finish="crosshair" />
        </div>
        <div className="relative">
          Box 2<CornerMarks finish="dots" />
        </div>
        <div className="relative">
          Box 3<CornerMarks finish="crop" />
        </div>
        <Container cornerMarks="crosshair">C1</Container>
        <Container rails cornerMarks="brackets">
          C2
        </Container>
        <Container
          rails
          cornerMarks="extend"
          className="[--corner-start-end:transparent]"
        >
          C3
        </Container>
        <Grid columns={2} cornerMarks="crosshair">
          <GridCell>G1</GridCell>
        </Grid>
        <Grid
          columns={2}
          cornerMarks="crop"
          className="[--corner-end-end:transparent]"
        >
          <GridCell>G2</GridCell>
        </Grid>
        <Grid columns={2} cornerMarks="dots" frame={false}>
          <GridCell>G3</GridCell>
        </Grid>
      </div>,
    )
    const onCounts = measureMarkupElements(threeHostsOnHtml)
    expect(onCounts.cornerMarks).toBe(9) // 1 element per enabled box across all 3 hosts (CM1 = 1, CM3 = 0)
    expect(onCounts.cornerGates).toBe(0)

    // Raw HTML bytes <= 96 B per default decoration across all 5 finishes (CM10)
    for (const finish of CORNER_MARKS_FINISHES) {
      for (const hostHtml of [
        renderToStaticMarkup(
          <div className="relative">
            <CornerMarks finish={finish} />
          </div>,
        ),
        renderToStaticMarkup(<Container cornerMarks={finish}>C</Container>),
        renderToStaticMarkup(
          <Grid columns={2} cornerMarks={finish}>
            <GridCell>G</GridCell>
          </Grid>,
        ),
      ]) {
        const match = hostHtml.match(
          /<span\b[^>]*data-slot="corner-marks"[^>]*><\/span>/,
        )
        expect(match).not.toBeNull()
        expect(Buffer.byteLength(match![0], "utf8")).toBeLessThanOrEqual(96)
      }
    }

    // Shared corner-marks CSS gzip-9 (CM8)
    const cornerCss = minifyCssForBudget(
      serializeManifestCssTree(
        cornerMarksManifest.css as Record<string, unknown>,
      ),
    )
    const cornerCssGzip9 = gzipSync(Buffer.from(cornerCss, "utf8"), {
      level: 9,
    }).length
    expect(cornerCssGzip9).toBeLessThanOrEqual(cornerMarkCeilings.CM8)

    // Direct client import JS delta <= 256 B gzip-9 with React external (CM9)
    const baselineClientBytes = await bundleMinifiedClientBytes(
      `export function Box() { return <div className="relative">Host</div> }`,
    )
    const cornerClientBytes = await bundleMinifiedClientBytes(
      `import { CornerMarks } from "@/components/ui/shadcn-extended/corner-marks"
export function Box() { return <div className="relative">Host<CornerMarks /></div> }`,
    )
    expect(cornerClientBytes - baselineClientBytes).toBeLessThanOrEqual(256)

    // 4. 3-host Page Edge verification: Section + Container + Grid separately & together (PE1 = 0, PE2 = 0)
    const composedPageHtml = renderToStaticMarkup(
      <Section as="div" rules>
        <Container rails>
          <Grid columns={3} frame={false}>
            <GridCell>A</GridCell>
            <GridCell>B</GridCell>
            <GridCell>C</GridCell>
          </Grid>
        </Container>
      </Section>,
    )
    const composedCounts = measureMarkupElements(composedPageHtml)
    expect(composedCounts.sections).toBe(1)
    expect(composedCounts.containers).toBe(1)
    expect(composedCounts.grids).toBe(1)
    expect(composedCounts.cells).toBe(3)
    expect(composedCounts.guides).toBe(2)
    expect(composedCounts.gutters).toBe(1)
    expect(composedCounts.total).toBe(
      composedCounts.sections +
        composedCounts.containers +
        composedCounts.grids +
        composedCounts.cells +
        composedCounts.guides +
        composedCounts.gutters,
    ) // 0 edge wrappers, 0 excluded-side elements!

    // Negative controls: +1 extra scope, +1 extra gutter, +1 extra corner span, +1 extra edge wrapper trip counters
    expect(
      measureMarkupElements(
        `<div data-slot="grid-scope">${responsiveMarkFixedTracksHtml}</div>`,
      ).scopes,
    ).toBe(1)
    expect(
      measureMarkupElements(
        noGutterMarkHtml.replace(
          "</div>",
          '<span aria-hidden="true" data-grid-gutter=""></span></div>',
        ),
      ).gutters,
    ).toBe(1)
    expect(
      measureMarkupElements(
        threeHostsOnHtml.replace(
          "</div>",
          '<span aria-hidden="true" data-slot="corner-marks" data-finish="dots"></span></div>',
        ),
      ).cornerMarks,
    ).toBe(10)
    expect(
      measureMarkupElements(`<div data-edge-wrap="">${composedPageHtml}</div>`)
        .total,
    ).toBe(composedCounts.total + 1)
  })

  it(
    "emits zero React Flight client references for Grid + GridMark + Section + Container against a positive client control, and keeps base grid detector-free",
    { timeout: 25_000 },
    async () => {
      // Governance & RSC purity across all files in registry/shadcn/ui/layout/grid/
      const gridFiles = fs
        .readdirSync(GRID_DIR)
        .filter((f) => /\.(ts|tsx)$/.test(f))
      expect(gridFiles).toContain("grid-marks.tsx")
      for (const file of gridFiles) {
        const relPath = `registry/shadcn/ui/layout/grid/${file}`
        const src = fs.readFileSync(path.join(GRID_DIR, file), "utf8")
        expect(src, `${file} must remain RSC-pure`).not.toMatch(
          /^\s*["']use client["']/m,
        )
        expect(
          validateNoStaticJsxInspection(src, relPath),
          `${file} must obey ADR-0013 static JSX ban`,
        ).toEqual([])
      }

      // Manifest CSS mirror sync in root and docs stylesheets
      const manifestEntry = [{ relPath: GRID_MANIFEST_REL, item: gridManifest }]
      const rootCss = fs.readFileSync(
        path.join(ROOT_DIR, "src/index.css"),
        "utf8",
      )
      const docsCss = fs.readFileSync(
        path.join(ROOT_DIR, "apps/docs/src/app.css"),
        "utf8",
      )
      expect(
        validateManifestCssMirrorSync(manifestEntry, rootCss, {
          indexCssPath: "src/index.css",
        }),
      ).toEqual([])
      expect(
        validateManifestCssMirrorSync(manifestEntry, docsCss, {
          indexCssPath: "apps/docs/src/app.css",
        }),
      ).toEqual([])

      // React Flight RSC stream check with positive client control
      const compiledCode = await buildProductionServerModule(
        `export { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"
export { Section } from "@/components/ui/shadcn-extended/section"
export { Container } from "@/components/ui/shadcn-extended/container"`,
      )
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "grid-marks-rsc-"))
      try {
        const serverMod = path.join(tempDir, "layout.cjs")
        const controlMod = path.join(tempDir, "layout-client-control.cjs")
        const runner = path.join(tempDir, "flight-check.cjs")
        const rootPackageJson = path.join(ROOT_DIR, "package.json")

        const cjsBody = [
          `const __req = require("node:module").createRequire(${JSON.stringify(rootPackageJson)});`,
          `const cn = (...args) => args.filter(Boolean).join(" ");`,
          compiledCode
            .replace(
              /import\s*\{([^}]+)\}\s*from\s*["']react\/jsx-runtime["'];?/g,
              (_, spec: string) =>
                `const {${spec.replace(/\bas\b/g, ":")}} = __req("react/jsx-runtime");`,
            )
            .replace(
              /import\s*\{([^}]+)\}\s*from\s*["']react["'];?/g,
              (_, spec: string) =>
                `const {${spec.replace(/\bas\b/g, ":")}} = __req("react");`,
            )
            .replace(/import\s*\{[^}]*\}\s*from\s*["']cn["'];?/g, "")
            .replace(/export\s*\{([^}]+)\};?/g, (_, spec: string) => {
              const entries = spec
                .split(",")
                .map((part) => part.trim())
                .filter(Boolean)
                .map((part) => {
                  const [local, exported] = part.split(/\s+as\s+/)
                  return `${exported ?? local}: ${local}`
                })
                .join(", ")
              return `module.exports = { ${entries} };`
            }),
        ].join("\n")

        fs.writeFileSync(serverMod, cjsBody, "utf8")
        fs.writeFileSync(controlMod, `"use client";\n${cjsBody}`, "utf8")

        const runnerCode = `
process.env.NODE_ENV = "production";
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const { buffer } = require("node:stream/consumers");
const rootRequire = createRequire(${JSON.stringify(rootPackageJson)});
rootRequire("react-server-dom-webpack/node-register")();
const { renderToReadableStream } = rootRequire("react-server-dom-webpack/server");
const { createElement: h } = rootRequire("react");
const { Grid, GridCell, GridMark, Section, Container } = require(${JSON.stringify(serverMod)});
const clientControl = require(${JSON.stringify(controlMod)});

async function measure(tree, manifest = {}) {
  const errors = [];
  const bytes = await buffer(
    renderToReadableStream(tree, manifest, {
      onError: (err) => errors.push(String(err)),
    }),
  );
  if (errors.length > 0) throw new Error(errors.join("; "));
  const text = bytes.toString("utf8");
  const refs = [...text.matchAll(/^[\\da-f]+:I(.+)$/gm)].length;
  return { refs, bytes: bytes.length };
}

(async () => {
  const serverTree = h(
    Section,
    { rules: true },
    h(
      Container,
      { rails: true, cornerMarks: "crosshair" },
      h(
        Grid,
        { columns: 3, rows: 2, frame: false, cornerMarks: "crop" },
        h(GridCell, { pattern: "hatched" }, "A"),
        h(GridCell, { colSpan: 2 }, "B"),
        h(GridMark, { x: 4, y: 1, finish: "dots" }),
        h(GridMark, { x: "end", y: 1 }),
        h(GridMark, { x: { base: 2, md: 4 }, y: { base: 1, lg: "end" } }),
      ),
    ),
  );
  const controlTree = h(
    clientControl.Grid,
    { columns: 2 },
    h(clientControl.GridMark, { x: 1, y: 1 }),
  );
  const manifest = {
    [pathToFileURL(require("node:fs").realpathSync(${JSON.stringify(controlMod)})).href]: {
      id: "grid-marks-client-control",
      chunks: ["1", "grid-marks-client-control.js"],
    },
  };
  const server = await measure(serverTree);
  const control = await measure(controlTree, manifest);
  process.stdout.write(JSON.stringify({ server, control }));
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
`
        fs.writeFileSync(runner, runnerCode, "utf8")
        const run = spawnSync(
          process.execPath,
          ["--conditions", "react-server", runner],
          { cwd: ROOT_DIR, encoding: "utf8" },
        )
        expect(run.status, run.stderr).toBe(0)
        const payload = JSON.parse(run.stdout) as {
          server: { refs: number; bytes: number }
          control: { refs: number; bytes: number }
        }
        expect(payload.server.refs).toBe(0)
        expect(payload.control.refs).toBeGreaterThanOrEqual(1)
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true })
      }
    },
  )

  it(
    "compares empty vs manually marked production hosts and Geist/Cove layouts across installed source, compressed HTML, shared/inline CSS, client JS, and live elements",
    { timeout: 25_000 },
    async () => {
      // 1. Installed source bytes for `grid` + its direct registry deps
      const gridSourceBytes = gridManifest.files.reduce(
        (sum, f) =>
          sum + fs.readFileSync(path.join(ROOT_DIR, f.path), "utf8").length,
        0,
      )
      const sharedGridCssMin = minifyCssForBudget(
        serializeManifestCssTree(gridManifest.css as Record<string, unknown>),
      )
      const sharedGridCssGzip9 = gzipSync(
        Buffer.from(sharedGridCssMin, "utf8"),
        { level: 9 },
      ).length

      // 2. Production Rolldown bundle comparison: empty host vs Grid with GridMark (zero detector)
      const emptyBundle = await bundleFixture(
        `export function EmptyHost() { return <main><div className="grid grid-cols-3" /></main> }`,
      )
      const markedBundle = await bundleFixture(`
import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"
export function MarkedHost() {
  return (
    <Grid columns={3} rows={2} cornerMarks="crosshair">
      <GridCell>1</GridCell>
      <GridCell>2</GridCell>
      <GridCell>3</GridCell>
      <GridCell>4</GridCell>
      <GridCell>5</GridCell>
      <GridCell>6</GridCell>
      <GridMark x={4} y={3} />
      <GridMark x={2} y={2} finish="dots" />
    </Grid>
  )
}
`)
      expect(
        findActiveModulesMatching(
          markedBundle,
          /(?:grid-intersections|section\.tsx$|container\.tsx$|@base-ui|lucide-react)/i,
        ),
      ).toEqual([])
      expect(markedBundle.code).not.toMatch(
        /ResizeObserver|MutationObserver|IntersectionObserver|matchMedia|getBoundingClientRect/,
      )

      const emptyClientGzip9 = gzipSync(Buffer.from(emptyBundle.code, "utf8"), {
        level: 9,
      }).length
      const markedClientGzip9 = gzipSync(
        Buffer.from(markedBundle.code, "utf8"),
        { level: 9 },
      ).length

      // 3. Rendered compressed HTML, inline style bytes, and live elements across Geist/Cove variants
      const emptyGridHtml = renderToStaticMarkup(<Grid columns={3} rows={2} />)
      const sixCellHtml = renderToStaticMarkup(
        <Grid columns={3} rows={2}>
          <GridCell>1</GridCell>
          <GridCell>2</GridCell>
          <GridCell>3</GridCell>
          <GridCell>4</GridCell>
          <GridCell>5</GridCell>
          <GridCell>6</GridCell>
        </Grid>,
      )
      const markedSixCellHtml = renderToStaticMarkup(
        <Grid columns={3} rows={2} cornerMarks="crop">
          <GridCell>1</GridCell>
          <GridCell>2</GridCell>
          <GridCell>3</GridCell>
          <GridCell>4</GridCell>
          <GridCell>5</GridCell>
          <GridCell>6</GridCell>
          <GridMark x={4} y={3} />
          <GridMark x={2} y={2} finish="dots" />
        </Grid>,
      )
      const coveBandsHtml = renderToStaticMarkup(
        <div>
          <Section as="div" rules="top">
            <Container rails cornerMarks="crosshair">
              <Grid columns={12} frame={false}>
                <GridCell colSpan={7}>Project</GridCell>
                <GridCell colSpan={5}>Preview</GridCell>
                <GridMark x={8} y="end" />
              </Grid>
            </Container>
          </Section>
          <Section as="div" rules="top">
            <Container rails>
              <Grid columns={12} frame={false}>
                <GridCell colSpan={4}>One</GridCell>
                <GridCell colSpan={4}>Two</GridCell>
                <GridCell colSpan={4}>Three</GridCell>
                <GridMark x={5} y="start" />
                <GridMark x={9} y="start" />
              </Grid>
            </Container>
          </Section>
          <Section as="div" rules="top">
            <Container rails>
              <Grid columns={12} frame={false}>
                <GridCell colSpan={2} pattern="hatched" />
                <GridCell colSpan={8}>Form</GridCell>
                <GridCell colSpan={2} pattern="hatched" />
              </Grid>
            </Container>
          </Section>
        </div>,
      )

      const measureHtml = (html: string) => {
        const inlineStyleBytes = [...html.matchAll(/style="([^"]*)"/g)].reduce(
          (sum, m) => sum + Buffer.byteLength(m[1] ?? "", "utf8"),
          0,
        )
        return {
          rawBytes: Buffer.byteLength(html, "utf8"),
          gzipBytes: gzipSync(Buffer.from(html, "utf8"), { level: 9 }).length,
          inlineStyleBytes,
          elements: measureMarkupElements(html),
        }
      }

      const emptyStats = measureHtml(emptyGridHtml)
      const sixCellStats = measureHtml(sixCellHtml)
      const markedStats = measureHtml(markedSixCellHtml)
      const coveStats = measureHtml(coveBandsHtml)

      // Separate shared vs per-Grid invariants
      expect(gridSourceBytes).toBeGreaterThan(0)
      expect(sharedGridCssGzip9).toBeGreaterThan(0)
      expect(sharedGridCssGzip9).toBeLessThan(4096)
      expect(markedClientGzip9).toBeGreaterThan(emptyClientGzip9)
      expect(emptyStats.elements.guides).toBe(3)
      expect(sixCellStats.elements.guides).toBe(3) // cells do not duplicate guides
      expect(markedStats.elements.marks).toBe(2)
      expect(markedStats.elements.cornerMarks).toBe(1)
      expect(markedStats.elements.scopes).toBe(0)
      expect(coveStats.elements.marks).toBe(3) // 3 interior marks at the first join (8 from 7/5 + 5, 9 from 4/4/4)
      expect(coveStats.elements.cornerMarks).toBe(1) // 1 Container owning rail marks
      expect(coveStats.elements.scopes).toBe(0)
    },
  )
})
