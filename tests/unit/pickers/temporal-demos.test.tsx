import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ResponsiveDatePickerDemo } from "../../../registry/shadcn/examples/pickers/responsive-date-picker-demo"
import { ResponsiveDateRangePickerDemo } from "../../../registry/shadcn/examples/pickers/responsive-date-range-picker-demo"
import { DateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-time-picker-demo"
import { ResponsiveDateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/responsive-date-time-picker-demo"
import { ResponsiveTimePickerDemo } from "../../../registry/shadcn/examples/pickers/time/responsive-time-picker-demo"
import { ResponsiveTimeRangePickerDemo } from "../../../registry/shadcn/examples/pickers/time/responsive-time-range-picker-demo"
import { TimePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-picker-demo"
import { TimeRangePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-range-picker-demo"

const TEMPORAL_DEMO_COMPONENTS = [
  ["ResponsiveDatePickerDemo", ResponsiveDatePickerDemo],
  ["ResponsiveDateRangePickerDemo", ResponsiveDateRangePickerDemo],
  ["TimePickerDemo", TimePickerDemo],
  ["ResponsiveTimePickerDemo", ResponsiveTimePickerDemo],
  ["TimeRangePickerDemo", TimeRangePickerDemo],
  ["ResponsiveTimeRangePickerDemo", ResponsiveTimeRangePickerDemo],
  ["DateTimePickerDemo", DateTimePickerDemo],
  ["ResponsiveDateTimePickerDemo", ResponsiveDateTimePickerDemo],
] as const

describe("Temporal showcase demos (SSR behavioral invariants)", () => {
  it("adds aria-hidden='true' to decorative CalendarIcons in ResponsiveDatePickerDemo and ResponsiveDateRangePickerDemo", () => {
    for (const Demo of [
      ResponsiveDatePickerDemo,
      ResponsiveDateRangePickerDemo,
    ] as const) {
      const html = renderToString(<Demo />)
      const iconTag = html.match(/<svg[^>]*data-icon="inline-start"[^>]*>/)?.[0]
      expect(iconTag).toBeDefined()
      expect(iconTag).toContain('aria-hidden="true"')
    }
  })

  it("keeps all 8 temporal demo headings at h4+, emits zero data-testid, and renders deterministically across SSR passes", () => {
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

  it("renders staged dismiss-policy pickers in ResponsiveTimePickerDemo and dual form proxies plus bounded inline slots in TimeRangePickerDemo", () => {
    const rtpHtml = renderToString(<ResponsiveTimePickerDemo />).replaceAll(
      "<!-- -->",
      "",
    )
    expect(rtpHtml).toContain("Staged Dismiss Policies")
    expect(rtpHtml).toContain("commit: 11:00")
    expect(rtpHtml).toContain("prevent: 15:30")
    const rtpTriggerValues = Array.from(
      rtpHtml.matchAll(
        /<span[^>]*data-slot="time-picker-value"[^>]*>([^<]+)<\/span>/g,
      ),
      (m) => m[1],
    )
    expect(rtpTriggerValues).toContain("11:00")
    expect(rtpTriggerValues).toContain("15:30")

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
