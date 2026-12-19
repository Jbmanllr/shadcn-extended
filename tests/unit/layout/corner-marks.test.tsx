import fs from "node:fs"
import path from "node:path"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  CORNER_MARKS_FINISHES,
  CornerMarks,
  type CornerMarksFinish,
} from "@/components/ui/shadcn-extended/corner-marks"
import { cornerMarkLimits } from "../../../scripts/quality/limits"
import {
  collectManifestCssSelectors,
  countCssSelectorOccurrences,
  normalizeCssFragment,
  serializeManifestCssTree,
} from "../../../scripts/lib/css-syntax.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import {
  measureFlight,
  countCornerMarkElements,
  compileCssGzip9Bytes,
  clientGzip9Bytes,
} from "../../setup/layout/production"

const MANIFEST_PATH = path.join(
  ROOT_DIR,
  "registry/shadcn/ui/layout/corner-marks.manifest.json",
)
const SOURCE_PATH = path.join(
  ROOT_DIR,
  "registry/shadcn/ui/layout/corner-marks.tsx",
)

describe("CornerMarks markup and budgets", () => {
  it("counts zero elements when omitted and one span when enabled across three boxes", () => {
    const omittedHtml = renderToStaticMarkup(
      <div>
        <button type="button" className="relative border">
          Plain one
        </button>
        <a href="#plain" className="relative border">
          Plain two
        </a>
        <div className="relative border">Plain three</div>
      </div>,
    )
    expect(countCornerMarkElements(omittedHtml)).toBe(cornerMarkLimits.CM2)

    const finishesToTest: readonly (CornerMarksFinish | undefined)[] = [
      undefined,
      "crosshair",
      "dots",
      "brackets",
      "extend",
      "crop",
    ]
    for (const finish of finishesToTest) {
      const boxHtml = renderToStaticMarkup(
        <div className="relative border">
          Host
          <CornerMarks finish={finish} />
        </div>,
      )
      expect(countCornerMarkElements(boxHtml)).toBe(cornerMarkLimits.CM1)
      expect(boxHtml).toContain(`data-finish="${finish ?? "crosshair"}"`)
      expect(boxHtml).toContain('aria-hidden="true"')
      expect(boxHtml).not.toContain("tabindex")
    }

    // Three installed boxes with marks and responsive logical suppression add zero extra spans
    const responsiveThreeHtml = renderToStaticMarkup(
      <div>
        <button type="button" className="relative border">
          Action
          <CornerMarks className="[--corner-start-end:transparent] md:[--corner-start-end:initial]" />
        </button>
        <a href="#docs" className="relative border">
          Guide
          <CornerMarks
            finish="crop"
            className="[--corner-end-start:transparent] lg:[--corner-end-start:initial]"
          />
        </a>
        <div className="relative border">
          Panel
          <CornerMarks
            finish="dots"
            className="text-primary [--corner-end-end:transparent]"
          />
        </div>
      </div>,
    )
    expect(countCornerMarkElements(responsiveThreeHtml)).toBe(
      3 * cornerMarkLimits.CM1 + cornerMarkLimits.CM3,
    )

    // Negative control: counter catches one deliberately added extra span
    const extraSpanHtml = renderToStaticMarkup(
      <div className="relative border">
        <CornerMarks />
        <span aria-hidden="true" data-slot="corner-marks" />
      </div>,
    )
    expect(countCornerMarkElements(extraSpanHtml)).toBe(
      cornerMarkLimits.CM1 + 1,
    )
    expect(countCornerMarkElements(extraSpanHtml)).toBeGreaterThan(
      cornerMarkLimits.CM1,
    )
  })

  it(
    "emits zero React Flight client references against a positive client control",
    { timeout: 15_000 },
    async () => {
      const source = fs.readFileSync(SOURCE_PATH, "utf8")
      expect(source).not.toMatch(/^\s*["']use client["']/m)

      const [off, on, control] = await measureFlight(
        `import { createElement as h } from "react"
import { CornerMarks, CORNER_MARKS_FINISHES } from "@/components/ui/shadcn-extended/corner-marks"
export { CornerMarks, CORNER_MARKS_FINISHES }

export function createTrees(clientControl) {
  const withoutMarks = h("main", null, [
    h("button", { key: "b1", type: "button" }, "One"),
    h("a", { key: "a1", href: "#one" }, "Two"),
    h("div", { key: "d1" }, "Three"),
  ]);
  const withMarks = h(
    "main",
    null,
    CORNER_MARKS_FINISHES.flatMap((finish) => [
      h("button", { key: finish + "-b", type: "button" }, "Action", h(CornerMarks, { finish })),
      h("a", { key: finish + "-a", href: "#" + finish }, "Link", h(CornerMarks, { finish })),
      h("div", { key: finish + "-d" }, "Panel", h(CornerMarks, { finish })),
    ]),
  );
  const controlTree = h(
    "button",
    { type: "button" },
    "Client control",
    h(clientControl.CornerMarks, { finish: "crosshair" }),
  );
  return { trees: [withoutMarks, withMarks], control: controlTree, controlId: "client-control" }
}`,
      )
      expect(off.bytes).toBeGreaterThan(0)
      expect(off.refs).toBe(cornerMarkLimits.CM5)
      expect(on.bytes).toBeGreaterThan(0)
      expect(on.refs).toBe(cornerMarkLimits.CM5)
      expect(on.refs === 0 ? 0 : on.bytes).toBeLessThanOrEqual(
        cornerMarkLimits.CM6,
      )
      expect(control.bytes).toBeGreaterThan(0)
      expect(control.refs).toBeGreaterThanOrEqual(cornerMarkLimits.CM5 + 1)
    },
  )

  it(
    "stays within gzip-9 CSS, direct client JS, and raw HTML byte budgets",
    { timeout: 20_000 },
    async () => {
      const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")) as {
        css: Record<string, unknown>
      }
      const serializedCss = serializeManifestCssTree(manifest.css)
      const sharedCssGzip9 = await compileCssGzip9Bytes(serializedCss)
      expect(sharedCssGzip9).toBeLessThanOrEqual(cornerMarkLimits.CM8)

      // Negative control: extra CSS rules trip the CSS byte ceiling check
      const bloatedCss = `${serializedCss}\n${Array.from(
        { length: 40 },
        (_, i) =>
          `.corner-marks-bloat-${i} { background-image: linear-gradient(${i}deg, #${(i + 10).toString(16)}2233, #4455${(i + 10).toString(16)}); transform: translate3d(${i}px, ${i * 2}px, ${i * 3}px); }`,
      ).join("\n")}`
      const bloatedCssGzip9 = await compileCssGzip9Bytes(bloatedCss)
      expect(bloatedCssGzip9).toBeGreaterThan(cornerMarkLimits.CM8)

      // Direct client import incremental JS delta (gzip-9, React & JSX runtime external)
      const plainGzip9 = await clientGzip9Bytes(`
export function PlainControl() {
  return (
    <button type="button" className="relative border">
      Save
    </button>
  )
}
`)
      const decoratedGzip9 = await clientGzip9Bytes(`
import { CornerMarks } from "@/components/ui/shadcn-extended/corner-marks"

export function DecoratedControl() {
  return (
    <button type="button" className="relative border">
      Save
      <CornerMarks finish="crosshair" />
    </button>
  )
}
`)
      const directClientDeltaGzip9 = decoratedGzip9 - plainGzip9
      expect(directClientDeltaGzip9).toBeLessThanOrEqual(cornerMarkLimits.CM9)

      // Negative control: extra client code trips the incremental JS delta counter
      const bloatedClientGzip9 = await clientGzip9Bytes(`
import { CornerMarks } from "@/components/ui/shadcn-extended/corner-marks"

const EXTRA_TABLE = ${JSON.stringify(
        Array.from(
          { length: 30 },
          (_, i) => `corner-marks-extra-payload-${i}-${i * 17}`,
        ),
      )}

export function DecoratedControl() {
  return (
    <button type="button" data-extra={EXTRA_TABLE.join("|")} className="relative border">
      Save
      <CornerMarks finish="crosshair" />
    </button>
  )
}
`)
      expect(bloatedClientGzip9 - plainGzip9).toBeGreaterThan(
        cornerMarkLimits.CM9,
      )

      // Raw default HTML bytes per finish without overrides or collisions
      const defaultRawBytes = Buffer.byteLength(
        renderToStaticMarkup(<CornerMarks />),
        "utf8",
      )
      expect(defaultRawBytes).toBeLessThanOrEqual(cornerMarkLimits.CM10)
      for (const finish of CORNER_MARKS_FINISHES) {
        const html = renderToStaticMarkup(<CornerMarks finish={finish} />)
        const rawBytes = Buffer.byteLength(html, "utf8")
        expect(rawBytes, `Raw HTML bytes for ${finish}`).toBeLessThanOrEqual(
          cornerMarkLimits.CM10,
        )
      }

      // Negative control: extra inline override markup exceeds the default byte budget
      const bloatedHtmlBytes = Buffer.byteLength(
        renderToStaticMarkup(
          <CornerMarks className="[--mark-color:var(--primary)] [--mark-size:16px] [--mark-stroke:2px]" />,
        ),
        "utf8",
      )
      expect(bloatedHtmlBytes).toBeGreaterThan(cornerMarkLimits.CM10)
    },
  )

  it("ships exactly one copy of the corner-marks CSS drawing rules in root and docs stylesheets", () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")) as {
      readonly css: Record<string, unknown>
    }
    const indexCss = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )
    const docsCss = fs.readFileSync(
      path.join(ROOT_DIR, "apps/docs/src/app.css"),
      "utf8",
    )

    // Exact rule multiplicity = 1 (catches duplicated CSS blocks before selector merging)
    const expectedSelectors = collectManifestCssSelectors(manifest.css)
    expect(expectedSelectors).toHaveLength(6)
    for (const [label, css] of [
      ["src/index.css", indexCss],
      ["apps/docs/src/app.css", docsCss],
    ] as const) {
      const counts = countCssSelectorOccurrences(css, expectedSelectors)
      for (const selector of expectedSelectors) {
        expect(
          counts.get(normalizeCssFragment(selector)),
          `${label} duplicate/missing selector ${selector}`,
        ).toBe(1)
      }
    }

    // Negative control: duplicated corner-marks CSS rule is caught
    const bracketsSelector =
      ':where([data-slot="corner-marks"][data-finish="brackets"])'
    const duplicatedCss = `${indexCss}\n@layer components {\n  ${bracketsSelector} { --_outer: 0px; }\n}\n`
    const dupCounts = countCssSelectorOccurrences(
      duplicatedCss,
      expectedSelectors,
    )
    expect(dupCounts.get(normalizeCssFragment(bracketsSelector))).toBe(2)
  })
})
