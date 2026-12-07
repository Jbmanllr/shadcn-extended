import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ResponsiveDatePickerDemo } from "../../../registry/base/examples/pickers/responsive-date-picker-demo"
import { ResponsiveDateRangePickerDemo } from "../../../registry/base/examples/pickers/responsive-date-range-picker-demo"
import { DateTimePickerDemo } from "../../../registry/base/examples/pickers/datetime/date-time-picker-demo"
import { ResponsiveDateTimePickerDemo } from "../../../registry/base/examples/pickers/datetime/responsive-date-time-picker-demo"
import { ResponsiveTimePickerDemo } from "../../../registry/base/examples/pickers/time/responsive-time-picker-demo"
import { ResponsiveTimeRangePickerDemo } from "../../../registry/base/examples/pickers/time/responsive-time-range-picker-demo"
import { TimePickerDemo } from "../../../registry/base/examples/pickers/time/time-picker-demo"
import { TimeRangePickerDemo } from "../../../registry/base/examples/pickers/time/time-range-picker-demo"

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

const RESPONSIVE_DEMO_FILES = [
  "registry/base/examples/pickers/responsive-date-picker-demo.tsx",
  "registry/base/examples/pickers/responsive-date-range-picker-demo.tsx",
  "registry/base/examples/pickers/time/responsive-time-picker-demo.tsx",
  "registry/base/examples/pickers/time/responsive-time-range-picker-demo.tsx",
  "registry/base/examples/pickers/datetime/responsive-date-time-picker-demo.tsx",
] as const

const ALL_DEMO_FILES = [
  ...RESPONSIVE_DEMO_FILES,
  "registry/base/examples/pickers/time/time-picker-demo.tsx",
  "registry/base/examples/pickers/time/time-range-picker-demo.tsx",
  "registry/base/examples/pickers/datetime/date-time-picker-demo.tsx",
] as const

describe("Temporal showcase demos (SSR & static invariants)", () => {
  it("adds aria-hidden='true' to decorative CalendarIcons in ResponsiveDatePickerDemo and ResponsiveDateRangePickerDemo", () => {
    for (const [relPath, Demo] of [
      [
        "registry/base/examples/pickers/responsive-date-picker-demo.tsx",
        ResponsiveDatePickerDemo,
      ],
      [
        "registry/base/examples/pickers/responsive-date-range-picker-demo.tsx",
        ResponsiveDateRangePickerDemo,
      ],
    ] as const) {
      const src = fs.readFileSync(path.resolve(relPath), "utf8")
      expect(src).toMatch(/<CalendarIcon[^>]*aria-hidden="true"/)
      const html = renderToString(<Demo />)
      const iconTag = html.match(/<svg[^>]*data-icon="inline-start"[^>]*>/)?.[0]
      expect(iconTag).toBeDefined()
      expect(iconTag).toContain('aria-hidden="true"')
    }
  })

  it("keeps all 8 temporal demo headings at h4+, zero data-testid, and zero manual dark: overrides", () => {
    for (const [name, Demo] of TEMPORAL_DEMO_COMPONENTS) {
      const html = renderToString(<Demo />)
      expect(html, `${name} must not emit h1/h2/h3`).not.toMatch(/<h[123]\b/)
      expect(html, `${name} must not emit data-testid`).not.toContain(
        "data-testid",
      )
    }

    for (const relPath of ALL_DEMO_FILES) {
      const src = fs.readFileSync(path.resolve(relPath), "utf8")
      expect(
        src,
        `${relPath} must not use manual dark: overrides (ADR-0015)`,
      ).not.toMatch(/\bdark:/)
    }
  })

  it("hoists module-level constants for drawerProps, commitMode, responsive, and isTimeDisabled across temporal demos", () => {
    for (const relPath of RESPONSIVE_DEMO_FILES) {
      const src = fs.readFileSync(path.resolve(relPath), "utf8")
      expect(src, `${relPath} has inline drawerProps`).not.toMatch(
        /drawerProps=\{\{/,
      )
      expect(src, `${relPath} has inline commitMode`).not.toMatch(
        /commitMode=\{\{/,
      )
      expect(src, `${relPath} has inline responsive`).not.toMatch(
        /responsive=\{\{/,
      )
    }

    const timeDemoSrc = fs.readFileSync(
      path.resolve("registry/base/examples/pickers/time/time-picker-demo.tsx"),
      "utf8",
    )
    expect(timeDemoSrc, "TimePickerDemo has inline isTimeDisabled").not.toMatch(
      /isTimeDisabled=\{\(/,
    )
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

  it("exercises dismissPolicy commit/prevent in ResponsiveTimePickerDemo and maxDurationSeconds in TimeRangePickerDemo", () => {
    const rtpHtml = renderToString(<ResponsiveTimePickerDemo />)
    expect(rtpHtml).toContain("Dismiss Policies")

    const rtpSrc = fs.readFileSync(
      path.resolve(
        "registry/base/examples/pickers/time/responsive-time-picker-demo.tsx",
      ),
      "utf8",
    )
    expect(rtpSrc).toContain('dismissPolicy="commit"')
    expect(rtpSrc).toContain('dismissPolicy="prevent"')

    const trpSrc = fs.readFileSync(
      path.resolve(
        "registry/base/examples/pickers/time/time-range-picker-demo.tsx",
      ),
      "utf8",
    )
    expect(trpSrc).toContain("maxDurationSeconds={")
  })
})
