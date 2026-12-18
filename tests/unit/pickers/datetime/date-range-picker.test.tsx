// @vitest-environment jsdom
import { parseDate } from "@internationalized/date"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  DateRangePicker,
  DateRangePickerField,
  DateRangePickerPanel,
  DateRangePickerValue,
} from "@/components/ui/shadcn-extended/date-range-picker"
import { createTestRoot } from "../../../setup/react-client"

describe("date range label hydration", () => {
  const stay = { start: parseDate("2026-06-15"), end: parseDate("2026-06-19") }

  it("renders the same spaces around the range separator as the browser", () => {
    const html = renderToStaticMarkup(
      <DateRangePicker locale="en-US" value={stay}>
        <DateRangePickerValue />
      </DateRangePicker>,
    )
    expect(html).toContain("Jun 15 – 19, 2026")
  })

  it("leaves caller-provided typography unchanged", () => {
    const html = renderToStaticMarkup(
      <DateRangePicker locale="en-US" value={stay}>
        <DateRangePickerValue
          format={({ start, end }) => `${start.day}\u2009–\u2009${end.day}`}
        />
      </DateRangePicker>,
    )
    expect(html).toContain("15\u2009–\u200919")
  })
})

describe("DateRangePicker field validation ownership", () => {
  it("marks both start and end date fields invalid with a single alert for reversed and discontiguous ranges", () => {
    const reversedRoot = createTestRoot()
    reversedRoot.render(
      <DateRangePicker
        locale="en-US"
        value={{
          start: parseDate("2026-07-20"),
          end: parseDate("2026-07-10"),
        }}
      >
        <DateRangePickerPanel>
          <DateRangePickerField bound="start" />
          <DateRangePickerField bound="end" />
        </DateRangePickerPanel>
      </DateRangePicker>,
    )

    const reversedFields = reversedRoot.container.querySelectorAll<HTMLElement>(
      '[data-slot="date-field"]',
    )
    expect(reversedFields).toHaveLength(2)
    expect(reversedFields[0]?.hasAttribute("data-invalid")).toBe(true)
    expect(reversedFields[1]?.hasAttribute("data-invalid")).toBe(true)
    expect(
      reversedRoot.container.querySelectorAll('[slot="errorMessage"]'),
    ).toHaveLength(0)
    const reversedAlerts =
      reversedRoot.container.querySelectorAll('[role="alert"]')
    expect(reversedAlerts).toHaveLength(1)
    expect(reversedAlerts[0]?.textContent).toBe(
      "The end date must be on or after the start date.",
    )

    const discontiguousRoot = createTestRoot()
    discontiguousRoot.render(
      <DateRangePicker
        locale="en-US"
        value={{
          start: parseDate("2026-07-14"),
          end: parseDate("2026-07-16"),
        }}
        isDateUnavailable={(date) => date.day === 15}
      >
        <DateRangePickerPanel>
          <DateRangePickerField bound="start" />
          <DateRangePickerField bound="end" />
        </DateRangePickerPanel>
      </DateRangePicker>,
    )

    const discontiguousFields =
      discontiguousRoot.container.querySelectorAll<HTMLElement>(
        '[data-slot="date-field"]',
      )
    expect(discontiguousFields).toHaveLength(2)
    expect(discontiguousFields[0]?.hasAttribute("data-invalid")).toBe(true)
    expect(discontiguousFields[1]?.hasAttribute("data-invalid")).toBe(true)
    expect(
      discontiguousRoot.container.querySelectorAll('[slot="errorMessage"]'),
    ).toHaveLength(0)
    const discontiguousAlerts =
      discontiguousRoot.container.querySelectorAll('[role="alert"]')
    expect(discontiguousAlerts).toHaveLength(1)
    expect(discontiguousAlerts[0]?.textContent).toBe(
      "The range contains unavailable dates.",
    )
  })
})
