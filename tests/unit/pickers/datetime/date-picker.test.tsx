// @vitest-environment jsdom
import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import { DateField } from "@/components/ui/shadcn-extended/date-field"
import {
  DatePicker,
  DatePickerField,
  DatePickerPanel,
} from "@/components/ui/shadcn-extended/date-picker"
import { createTestRoot } from "../../../setup/react-client"

describe("DatePicker field validation ownership", () => {
  it("renders a single validation alert without duplicate React Aria field errors for unavailable or out-of-bounds dates", () => {
    const unavailableRoot = createTestRoot()
    unavailableRoot.render(
      <DatePicker
        locale="en-US"
        value={parseDate("2026-07-15")}
        isDateUnavailable={(date) => date.day === 15}
      >
        <DatePickerPanel>
          <DatePickerField aria-label="Delivery date" />
        </DatePickerPanel>
      </DatePicker>,
    )

    const unavailableField =
      unavailableRoot.container.querySelector<HTMLElement>(
        '[data-slot="date-field"]',
      )
    expect(unavailableField?.hasAttribute("data-invalid")).toBe(true)
    expect(
      unavailableRoot.container.querySelectorAll('[slot="errorMessage"]'),
    ).toHaveLength(0)
    const unavailableAlerts =
      unavailableRoot.container.querySelectorAll('[role="alert"]')
    expect(unavailableAlerts).toHaveLength(1)
    expect(unavailableAlerts[0]?.textContent).toBe("Choose an available date.")

    const outOfBoundsRoot = createTestRoot()
    outOfBoundsRoot.render(
      <DatePicker
        locale="en-US"
        value={parseDate("2026-07-10")}
        minValue={parseDate("2026-07-14")}
      >
        <DatePickerPanel>
          <DatePickerField aria-label="Bounded date" />
        </DatePickerPanel>
      </DatePicker>,
    )

    const boundedField = outOfBoundsRoot.container.querySelector<HTMLElement>(
      '[data-slot="date-field"]',
    )
    expect(boundedField?.hasAttribute("data-invalid")).toBe(true)
    expect(
      outOfBoundsRoot.container.querySelectorAll('[slot="errorMessage"]'),
    ).toHaveLength(0)
    const boundedAlerts =
      outOfBoundsRoot.container.querySelectorAll('[role="alert"]')
    expect(boundedAlerts).toHaveLength(1)
    expect(boundedAlerts[0]?.textContent).toBe("Choose an available date.")
  })

  it("keeps standalone DateField native React Aria validation intact", () => {
    const root = createTestRoot()
    root.render(
      <DateField
        locale="en-US"
        value={parseDate("2026-07-15")}
        isDateUnavailable={(date) => date.day === 15}
        validationBehavior="aria"
      />,
    )

    const field = root.container.querySelector<HTMLElement>(
      '[data-slot="date-field"]',
    )
    expect(field?.hasAttribute("data-invalid")).toBe(true)
    const errors = root.container.querySelectorAll('[slot="errorMessage"]')
    expect(errors).toHaveLength(1)
    expect(errors[0]?.textContent).toContain("unavailable")
  })
})
