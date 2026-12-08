import fs from "node:fs"
import path from "node:path"
import { createElement, type ReactElement } from "react"
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter } from "react-router"
import { describe, expect, it } from "vitest"

import { FamilyShowcaseProvider } from "../../../src/families/family-section"
import FormsFamilyPage from "../../../src/families/pages/forms"
import LayoutFamilyPage, {
  DirectionShowcase,
} from "../../../src/families/pages/layout"
import PickersFamilyPage from "../../../src/families/pages/pickers"

const FAMILY_PAGES_DIR = path.resolve(
  import.meta.dirname,
  "../../../src/families/pages",
)

const LAYOUT_STOCK_SLUGS = [
  "accordion",
  "aspect-ratio",
  "card",
  "collapsible",
  "direction",
  "resizable",
  "scroll-area",
  "separator",
] as const

const FORMS_STOCK_SLUGS = [
  "button",
  "button-group",
  "checkbox",
  "field",
  "input",
  "input-group",
  "input-otp",
  "label",
  "radio-group",
  "slider",
  "switch",
  "textarea",
  "toggle",
  "toggle-group",
] as const

const PICKERS_EXTENDED_SLUGS = [
  "date-time-picker",
  "faceted-filter",
  "responsive-combobox",
  "responsive-command",
  "responsive-command-dialog",
  "responsive-date-picker",
  "responsive-date-range-picker",
  "responsive-date-time-picker",
  "responsive-faceted-filter",
  "responsive-filters",
  "responsive-select",
  "responsive-time-picker",
  "responsive-time-range-picker",
  "time-picker",
  "time-range-picker",
] as const

const PICKERS_STOCK_SLUGS = [
  "calendar",
  "combobox",
  "native-select",
  "select",
] as const

async function renderFamilyElement(
  element: ReactElement,
  route: string,
): Promise<string> {
  const tree = createElement(
    MemoryRouter,
    { initialEntries: [route] },
    createElement(
      FamilyShowcaseProvider,
      { pm: "pnpm", setPm: () => {} },
      element,
    ),
  )

  // First pass resolves any React.lazy() boundaries; second pass renders the settled in-place tree.
  const warmup = await renderToReadableStream(tree)
  await warmup.allReady
  await new Response(warmup).text()

  return renderToStaticMarkup(tree)
}

function collectDuplicateIds(html: string): string[] {
  const counts = new Map<string, number>()
  for (const match of html.matchAll(/\bid="([^"]+)"/g)) {
    const id = match[1]
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([id]) => id)
}

function extractHeadingLevels(html: string): number[] {
  return [...html.matchAll(/<h([1-6])\b/g)].map((match) => Number(match[1]))
}

function assertValidFamilyHeadingHierarchy(html: string, label: string): void {
  const levels = extractHeadingLevels(html)
  expect(levels.length, `${label} must render headings`).toBeGreaterThan(0)
  expect(
    levels,
    `${label} must not emit <h1> (owned by route shell)`,
  ).not.toContain(1)
  expect(levels[0], `${label} must start with <h2>`).toBe(2)

  // Starting from the route shell's <h1>, no heading may skip a level.
  let previous = 1
  for (const level of levels) {
    expect(
      level,
      `${label} heading <h${level}> skipped a level after <h${previous}>`,
    ).toBeLessThanOrEqual(previous + 1)
    previous = level
  }
}

function assertAcyclicFamilyImports(fileName: string): void {
  const source = fs.readFileSync(path.join(FAMILY_PAGES_DIR, fileName), "utf8")
  const lineCount = source.split("\n").length
  expect(lineCount, `${fileName} must stay under 1,500 lines`).toBeLessThan(
    1500,
  )
  expect(
    source,
    `${fileName} must not import from apps/docs/src/{lib,components,build,routes}`,
  ).not.toMatch(/from\s+["'](?:\.\.\/)+(?:lib|components|build|routes)\//)
}

describe("Layout family showcase page (/families/layout)", () => {
  it("renders all 8 stock layout primitives live with anchors, unique IDs, valid headings, and Base UI guardrails", async () => {
    const html = await renderFamilyElement(
      createElement(LayoutFamilyPage),
      "/families/layout",
    )

    // Replaces stub listing with live interactive showcases
    expect(html).not.toContain("View upstream docs")
    expect(html).not.toContain("Open API reference")

    for (const slug of LAYOUT_STOCK_SLUGS) {
      expect(html).toContain(`id="${slug}"`)
      expect(html).toContain(`data-family-card="${slug}"`)
    }

    // Live Base UI & stock layout slots
    expect(html).toContain('data-slot="accordion"')
    expect(html).toContain('data-slot="accordion-trigger"')
    expect(html).toContain("data-disabled:pointer-events-none")
    expect(html).toContain("data-disabled:opacity-50")

    expect(html).toContain('data-slot="aspect-ratio"')

    expect(html).toContain('data-slot="card"')
    expect(html).toContain('data-slot="card-header"')
    expect(html).toContain('data-slot="card-title"')
    expect(html).toContain('data-slot="card-description"')
    expect(html).toContain('data-slot="card-content"')
    expect(html).toContain('data-slot="card-footer"')

    expect(html).toContain('data-slot="collapsible"')
    expect(html).toContain('data-slot="collapsible-trigger"')

    expect(html).toContain('data-slot="toggle-group"')
    expect(html).toContain('data-direction-surface="ltr"')

    expect(html).toContain('data-slot="resizable-panel-group"')
    expect(html).toContain('data-slot="resizable-panel"')
    expect(html).toContain('data-slot="resizable-handle"')

    expect(html).toContain('data-slot="scroll-area"')
    expect(html).toContain('data-slot="scroll-area-viewport"')

    expect(html).toContain('data-slot="separator"')
    expect(html).toContain('data-orientation="vertical"')

    expect(collectDuplicateIds(html)).toEqual([])
    assertValidFamilyHeadingHierarchy(html, "LayoutFamilyPage")
    assertAcyclicFamilyImports("layout.tsx")
  })

  it("propagates LTR and RTL through DirectionProvider in DirectionShowcase", async () => {
    const ltrHtml = await renderFamilyElement(
      createElement(DirectionShowcase, { defaultDirection: "ltr" }),
      "/families/layout",
    )
    expect(ltrHtml).toContain('data-direction-surface="ltr"')
    expect(ltrHtml).toContain('dir="ltr"')
    expect(ltrHtml).toContain("LTR")

    const rtlHtml = await renderFamilyElement(
      createElement(DirectionShowcase, { defaultDirection: "rtl" }),
      "/families/layout",
    )
    expect(rtlHtml).toContain('data-direction-surface="rtl"')
    expect(rtlHtml).toContain('dir="rtl"')
    expect(rtlHtml).toContain("RTL")
  })
})

describe("Forms family showcase page (/families/forms)", () => {
  it("renders all 14 stock form primitives live with anchors, idiomatic Field composition, unique IDs, and valid headings", async () => {
    const html = await renderFamilyElement(
      createElement(FormsFamilyPage),
      "/families/forms",
    )

    expect(html).not.toContain("View upstream docs")
    expect(html).not.toContain("Open API reference")

    for (const slug of FORMS_STOCK_SLUGS) {
      expect(html).toContain(`id="${slug}"`)
      expect(html).toContain(`data-family-card="${slug}"`)
    }

    // Button variants, sizes, and Spinner loading state
    expect(html).toContain('data-slot="button"')
    expect(html).toContain('data-slot="spinner"')
    expect(html).toContain('data-icon="inline-start"')

    // Button Group
    expect(html).toContain('data-slot="button-group"')
    expect(html).toContain('data-slot="button-group-text"')
    expect(html).toContain('data-slot="button-group-separator"')

    // Checkbox + Field composition
    expect(html).toContain('data-slot="checkbox"')

    // Field with FieldGroup, FieldLabel, FieldDescription, FieldError, and invalid state
    expect(html).toContain('data-slot="field-group"')
    expect(html).toContain('data-slot="field"')
    expect(html).toContain('data-slot="field-label"')
    expect(html).toContain('data-slot="field-description"')
    expect(html).toContain('data-slot="field-error"')
    expect(html).toContain('data-invalid="true"')
    expect(html).toContain('aria-invalid="true"')

    // Input & Input Group (InputGroupInput / InputGroupTextarea + InputGroupAddon)
    expect(html).toContain('data-slot="input"')
    expect(html).toContain('data-slot="input-group"')
    expect(html).toContain('data-slot="input-group-control"')
    expect(html).toContain('data-slot="input-group-addon"')

    // 6-digit Input OTP
    expect(html).toContain('data-slot="input-otp"')
    expect(html).toContain('data-slot="input-otp-group"')
    expect(html).toContain('data-slot="input-otp-separator"')
    expect(html.match(/data-slot="input-otp-slot"/g) ?? []).toHaveLength(6)

    // Standalone Label
    expect(html).toContain('data-slot="label"')

    // Radio Group inside FieldSet + FieldLegend
    expect(html).toContain('data-slot="field-set"')
    expect(html).toContain('data-slot="field-legend"')
    expect(html).toContain('data-slot="radio-group"')
    expect(html).toContain('data-slot="radio-group-item"')

    // Visibly mounted Slider with numeric readout
    expect(html).toContain('data-slot="slider"')
    expect(html).toContain('data-slot="slider-track"')
    expect(html).toContain('data-slot="slider-thumb"')
    expect(html).toContain("64%")

    // Switch, Textarea, Toggle, ToggleGroup
    expect(html).toContain('data-slot="switch"')
    expect(html).toContain('data-slot="switch-thumb"')
    expect(html).toContain('data-slot="textarea"')
    expect(html).toContain('data-slot="toggle"')
    expect(html).toContain('data-slot="toggle-group"')
    expect(html).toContain('data-slot="toggle-group-item"')

    expect(collectDuplicateIds(html)).toEqual([])
    assertValidFamilyHeadingHierarchy(html, "FormsFamilyPage")
    assertAcyclicFamilyImports("forms.tsx")
  })
})

describe("Pickers & Filters family showcase page (/families/pickers)", () => {
  it(
    "renders all 15 extended demos and 4 stock pickers live with anchors, unique IDs, valid headings, and unique landmarks",
    { timeout: 15_000 },
    async () => {
      const html = await renderFamilyElement(
        createElement(PickersFamilyPage),
        "/families/pickers",
      )

      expect(html).not.toContain("View upstream docs")
      expect(html).not.toContain("Open API reference")
      expect(html).not.toContain("Loading interactive demo")

      expect(html).toContain("Extended Components")
      expect(html).toContain("Stock shadcn/ui Components")

      for (const slug of PICKERS_EXTENDED_SLUGS) {
        expect(html).toContain(`id="${slug}"`)
        expect(html).toContain(`data-family-card="${slug}"`)
        expect(html).toContain(`data-extended-demo="${slug}-demo"`)
      }

      for (const slug of PICKERS_STOCK_SLUGS) {
        expect(html).toContain(`id="${slug}"`)
        expect(html).toContain(`data-family-card="${slug}"`)
      }

      // Live stock pickers
      expect(html).toContain('data-slot="calendar"')
      expect(html).toContain('role="combobox"')
      expect(html).toContain('data-slot="combobox-trigger"')
      expect(html).toContain('data-slot="native-select"')
      expect(html).toContain('data-slot="native-select-optgroup"')
      expect(html).toContain('data-slot="native-select-option"')
      expect(html).toContain('data-slot="select-trigger"')
      expect(html).toContain('data-slot="select-value"')

      // Any <nav> inside showcases must carry a unique aria-label (never "Primary")
      const navLabels: string[] = []
      for (const match of html.matchAll(/<nav\b([^>]*)>/g)) {
        const attrs = match[1]
        const label = /\baria-label="([^"]+)"/.exec(attrs)?.[1]
        if (label) {
          expect(label).not.toBe("Primary")
          navLabels.push(label)
        }
      }
      expect(new Set(navLabels).size).toBe(navLabels.length)

      expect(collectDuplicateIds(html)).toEqual([])
      assertValidFamilyHeadingHierarchy(html, "PickersFamilyPage")
      assertAcyclicFamilyImports("pickers.tsx")
    },
  )
})
