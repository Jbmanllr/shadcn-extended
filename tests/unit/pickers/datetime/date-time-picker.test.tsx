import { parseZonedDateTime } from "@internationalized/date"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  DateTimePicker,
  DateTimePickerOccurrence,
  DateTimePickerPanel,
} from "@/components/ui/shadcn-extended/date-time-picker"

describe("repeated appointment times", () => {
  const holiday = parseZonedDateTime("2026-10-25T02:30+01:00[Europe/Paris]")

  it("only offers offset choices for available dates and times", () => {
    const appointment = (minuteStep: number, closed = false) =>
      renderToString(
        <DateTimePicker
          locale="en-GB"
          timeZone="Europe/Paris"
          value={holiday}
          minuteStep={minuteStep}
          isDateUnavailable={() => closed}
        >
          <DateTimePickerPanel>
            <DateTimePickerOccurrence />
          </DateTimePickerPanel>
        </DateTimePicker>,
      )
    expect(appointment(30).match(/aria-pressed=/g)).toHaveLength(2)
    expect(appointment(60)).not.toContain("aria-pressed")
    expect(appointment(30, true)).not.toContain("aria-pressed")
  })
})
