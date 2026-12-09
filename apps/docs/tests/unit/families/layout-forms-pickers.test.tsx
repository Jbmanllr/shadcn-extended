import { createElement } from "react"
import { describe, expect, it } from "vitest"

import FormsFamilyPage from "../../../src/families/pages/forms"
import LayoutFamilyPage, {
  DirectionShowcase,
} from "../../../src/families/pages/layout"
import PickersFamilyPage from "../../../src/families/pages/pickers"
import {
  assertValidHeadingHierarchy,
  extractNavAriaLabels,
  findDuplicateIds,
  renderFamilyPage,
} from "./test-helpers"

const LAYOUT_EXTENDED_SLUGS = ["adaptive", "by-input"] as const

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
  "systheme-combobox",
  "systheme-command",
  "systheme-command-dialog",
  "systheme-date-picker",
  "systheme-date-range-picker",
  "systheme-date-time-picker",
  "systheme-faceted-filter",
  "systheme-filters",
  "systheme-select",
  "systheme-time-picker",
  "systheme-time-range-picker",
  "time-picker",
  "time-range-picker",
] as const

const PICKERS_STOCK_SLUGS = [
  "calendar",
  "combobox",
  "native-select",
  "select",
] as const

describe("Layout family showcase page (/families/layout)", () => {
  it("renders all 2 extended layout demos and 8 stock layout primitives live with anchors, unique IDs, valid headings, and Base UI guardrails", async () => {
    const html = await renderFamilyPage(
      createElement(LayoutFamilyPage),
      "/families/layout",
    )

    for (const slug of LAYOUT_EXTENDED_SLUGS) {
      expect(html).toContain(`id="${slug}"`)
      expect(html).toContain(`data-family-card="${slug}"`)
      expect(html).toContain(`data-extended-demo="${slug}-demo"`)
    }

    for (const slug of LAYOUT_STOCK_SLUGS) {
      expect(html).toContain(`id="${slug}"`)
      expect(html).toContain(`data-family-card="${slug}"`)
    }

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

    expect(findDuplicateIds(html)).toEqual([])
    assertValidHeadingHierarchy(html, {
      allowH1: false,
      label: "LayoutFamilyPage",
    })
  })

  it("propagates LTR and RTL through DirectionProvider in DirectionShowcase", async () => {
    const ltrHtml = await renderFamilyPage(
      createElement(DirectionShowcase, { defaultDirection: "ltr" }),
      "/families/layout",
    )
    expect(ltrHtml).toContain('data-direction-surface="ltr"')
    expect(ltrHtml).toContain('dir="ltr"')
    expect(ltrHtml).toContain("LTR")

    const rtlHtml = await renderFamilyPage(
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
    const html = await renderFamilyPage(
      createElement(FormsFamilyPage),
      "/families/forms",
    )

    for (const slug of FORMS_STOCK_SLUGS) {
      expect(html).toContain(`id="${slug}"`)
      expect(html).toContain(`data-family-card="${slug}"`)
    }

    expect(html).toContain('data-slot="button"')
    expect(html).toContain('data-slot="spinner"')
    expect(html).toContain('data-icon="inline-start"')

    expect(html).toContain('data-slot="button-group"')
    expect(html).toContain('data-slot="button-group-text"')
    expect(html).toContain('data-slot="button-group-separator"')

    expect(html).toContain('data-slot="checkbox"')

    expect(html).toContain('data-slot="field-group"')
    expect(html).toContain('data-slot="field"')
    expect(html).toContain('data-slot="field-label"')
    expect(html).toContain('data-slot="field-description"')
    expect(html).toContain('data-slot="field-error"')
    expect(html).toContain('data-invalid="true"')
    expect(html).toContain('aria-invalid="true"')

    expect(html).toContain('data-slot="input"')
    expect(html).toContain('data-slot="input-group"')
    expect(html).toContain('data-slot="input-group-control"')
    expect(html).toContain('data-slot="input-group-addon"')

    expect(html).toContain('data-slot="input-otp"')
    expect(html).toContain('data-slot="input-otp-group"')
    expect(html).toContain('data-slot="input-otp-separator"')
    expect(html.match(/data-slot="input-otp-slot"/g) ?? []).toHaveLength(6)

    expect(html).toContain('data-slot="label"')

    expect(html).toContain('data-slot="field-set"')
    expect(html).toContain('data-slot="field-legend"')
    expect(html).toContain('data-slot="radio-group"')
    expect(html).toContain('data-slot="radio-group-item"')

    expect(html).toContain('data-slot="slider"')
    expect(html).toContain('data-slot="slider-track"')
    expect(html).toContain('data-slot="slider-thumb"')
    expect(html).toContain("64%")

    expect(html).toContain('data-slot="switch"')
    expect(html).toContain('data-slot="switch-thumb"')
    expect(html).toContain('data-slot="textarea"')
    expect(html).toContain('data-slot="toggle"')
    expect(html).toContain('data-slot="toggle-group"')
    expect(html).toContain('data-slot="toggle-group-item"')

    expect(findDuplicateIds(html)).toEqual([])
    assertValidHeadingHierarchy(html, {
      allowH1: false,
      label: "FormsFamilyPage",
    })
  })
})

describe("Pickers & Filters family showcase page (/families/pickers)", () => {
  it(
    "renders all 15 extended demos and 4 stock pickers live with anchors, unique IDs, valid headings, and unique landmarks",
    { timeout: 15_000 },
    async () => {
      const html = await renderFamilyPage(
        createElement(PickersFamilyPage),
        "/families/pickers",
      )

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

      expect(html).toContain('data-slot="calendar"')
      expect(html).toContain('role="combobox"')
      expect(html).toContain('data-slot="combobox-trigger"')
      expect(html).toContain('data-slot="native-select"')
      expect(html).toContain('data-slot="native-select-optgroup"')
      expect(html).toContain('data-slot="native-select-option"')
      expect(html).toContain('data-slot="select-trigger"')
      expect(html).toContain('data-slot="select-value"')

      const navLabels = extractNavAriaLabels(html).filter(
        (label) => label.length > 0,
      )
      for (const label of navLabels) {
        expect(label).not.toBe("Primary")
      }
      expect(new Set(navLabels).size).toBe(navLabels.length)

      expect(findDuplicateIds(html)).toEqual([])
      assertValidHeadingHierarchy(html, {
        allowH1: false,
        label: "PickersFamilyPage",
      })
    },
  )
})
