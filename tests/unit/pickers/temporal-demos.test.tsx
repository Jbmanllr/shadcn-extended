import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { DateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-time-picker-demo"
import { TimePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-picker-demo"
import { TimeRangePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-range-picker-demo"

const TEMPORAL_DEMO_COMPONENTS = [
  ["TimePickerDemo", TimePickerDemo],
  ["TimeRangePickerDemo", TimeRangePickerDemo],
  ["DateTimePickerDemo", DateTimePickerDemo],
] as const

describe("Temporal showcase demos (SSR behavioral invariants)", () => {
  it("keeps all 3 temporal demo headings at h4+, emits zero data-testid, and renders deterministically across SSR passes", () => {
    for (const [name, Demo] of TEMPORAL_DEMO_COMPONENTS) {
      const firstPass = renderToString(<Demo />)
      const secondPass = renderToString(<Demo />)
      expect(firstPass, `${name} must not emit h1/h2/h3`).not.toMatch(
        /<h[123]\b/,
      )
      expect(firstPass, `${name} must not emit data-testid`).not.toContain(
        "data-testid",
      )
      expect(firstPass, `${name} SSR output must be deterministic`).toBe(
        secondPass,
      )
    }
  })

  it("exercises granularity hour/second, hourStep, disabledBehavior='focusable', custom TimePickerSlot render prop, and Base UI Field.Root in TimePickerDemo", () => {
    const html = renderToString(<TimePickerDemo />)

    // Focusable disabled 12:00 slot (aria-disabled="true" without HTML disabled attr)
    const noonSlot = html.match(
      /<button[^>]*data-slot="time-picker-slot"[^>]*data-slot-value="12:00"[^>]*>[\s\S]*?<\/button>/,
    )?.[0]
    expect(noonSlot).toBeDefined()
    expect(noonSlot).toContain('aria-disabled="true"')
    expect(noonSlot).not.toMatch(/\sdisabled(?:=|[\s/>])/)
    // Custom TimePickerSlot render prop content
    expect(noonSlot).toContain("Unavailable")

    // granularity="hour" + hourStep and granularity="second"
    expect(html).toContain("09:30:15")
    expect(html).toContain("08:00")

    // Base UI Field.Root propagates name="deliveryHour" onto TimePicker proxy input
    const fieldProxy = html.match(
      /<input[^>]*data-slot="time-picker-field"[^>]*name="deliveryHour"[^>]*>/,
    )?.[0]
    expect(fieldProxy).toBeDefined()
    expect(fieldProxy).toContain('value="08:00"')
  })

  it("exercises formValueFormat='iso-offset', defaultTime, and Base UI Field.Root in DateTimePickerDemo while preserving iso-utc", () => {
    const html = renderToString(<DateTimePickerDemo />)

    // Existing iso-utc submission preserved
    expect(html).toContain('name="publishAt"')
    expect(html).toContain('value="2026-06-18T18:00:00.000Z"')

    // Expanded iso-offset submission via Base UI Field.Root
    expect(html).toContain('name="publishOffsetAt"')
    expect(html).toContain('value="2026-06-18T14:00:00-04:00"')
  })

  it("renders dual form proxies plus bounded inline slots in TimeRangePickerDemo", () => {
    const trpHtml = renderToString(<TimeRangePickerDemo />).replaceAll(
      "<!-- -->",
      "",
    )
    const startProxy = trpHtml.match(
      /<input[^>]*data-slot="time-range-picker-field-from"[^>]*>/,
    )?.[0]
    const endProxy = trpHtml.match(
      /<input[^>]*data-slot="time-range-picker-field-to"[^>]*>/,
    )?.[0]
    expect(startProxy).toContain('name="shiftStart"')
    expect(startProxy).toContain('value="09:00"')
    expect(endProxy).toContain('name="shiftEnd"')
    expect(endProxy).toContain('value="10:00"')
    expect(trpHtml).toContain('data-slot-value="09:30"')
    expect(trpHtml).toContain('data-range-start=""')
    expect(trpHtml).toContain('data-range-end=""')
    expect(trpHtml).toContain("1 h 30 min")
    const terminalSlot = trpHtml.match(
      /<button[^>]*data-slot="time-range-picker-slot"[^>]*data-slot-value="14:30"[^>]*>/,
    )?.[0]
    expect(terminalSlot).toContain('data-disabled=""')
  })
})
