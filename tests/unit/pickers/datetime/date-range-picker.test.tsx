import { parseDate } from "@internationalized/date"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  DateRangePicker,
  DateRangePickerValue,
} from "@/components/ui/shadcn-extended/date-range-picker"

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
