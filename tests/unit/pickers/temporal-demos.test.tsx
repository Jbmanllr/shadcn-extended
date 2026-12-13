import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { DateFieldDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-field-demo"
import { TimeFieldDemo } from "../../../registry/shadcn/examples/pickers/time/time-field-demo"
import { DatePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-picker-demo"
import { DateRangePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-range-picker-demo"
import { DateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-time-picker-demo"
import { TimePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-picker-demo"
import { TimeRangePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-range-picker-demo"

const TEMPORAL_DEMO_COMPONENTS = [
  ["DateFieldDemo", DateFieldDemo],
  ["TimeFieldDemo", TimeFieldDemo],
  ["DatePickerDemo", DatePickerDemo],
  ["DateRangePickerDemo", DateRangePickerDemo],
  ["TimePickerDemo", TimePickerDemo],
  ["TimeRangePickerDemo", TimeRangePickerDemo],
  ["DateTimePickerDemo", DateTimePickerDemo],
] as const

describe("Temporal showcase demos (SSR behavioral invariants)", () => {
  it("keeps all seven temporal demo headings at h4+, adds no application test IDs, and renders deterministically across SSR passes", () => {
    for (const [name, Demo] of TEMPORAL_DEMO_COMPONENTS) {
      const firstPass = renderToString(<Demo />)
      const secondPass = renderToString(<Demo />)
      expect(firstPass, `${name} must not emit h1/h2/h3`).not.toMatch(
        /<h[123]\b/,
      )
      // React Aria's HiddenDateInput includes its own identifier.
      expect(firstPass, name).not.toMatch(
        /data-testid=(?!"hidden-dateinput-container")/,
      )
      expect(firstPass, `${name} SSR output must be deterministic`).toBe(
        secondPass,
      )
    }
  })
})
