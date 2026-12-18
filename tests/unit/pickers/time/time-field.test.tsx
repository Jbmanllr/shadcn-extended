// @vitest-environment jsdom

import { Time } from "@internationalized/date"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  TimeField,
  type TimeFieldProps,
} from "@/components/ui/shadcn-extended/time-field"
import { createTestRoot } from "../../../setup/react-client"

function renderValidation(props: TimeFieldProps) {
  const root = createTestRoot()
  root.render(
    <TimeField
      locale="en-GB"
      hourCycle={24}
      validationBehavior="aria"
      {...props}
    />,
  )
  const field = root.container.querySelector<HTMLElement>(
    '[data-slot="time-field"]',
  )
  const error = root.container.querySelector('[slot="errorMessage"]')
  return {
    invalid: field?.hasAttribute("data-invalid") ?? false,
    errorText: error?.textContent ?? null,
  }
}

it("renders a stable space before the day period for hydration", () => {
  const template = document.createElement("template")
  template.innerHTML = renderToString(
    <TimeField locale="en-US" hourCycle={12} defaultValue={new Time(9, 30)} />,
  )

  // Ignore directionality marks while preserving the exact separator.
  expect(template.content.textContent?.replace(/\p{Cf}/gu, "")).toBe("9:30 AM")
})

describe("standalone TimeField validation rules", () => {
  it("validates minValue and maxValue bounds on same-day windows", () => {
    const rules = { minValue: new Time(9, 0), maxValue: new Time(17, 0) }
    expect(renderValidation({ ...rules, value: new Time(9, 0) })).toEqual({
      invalid: false,
      errorText: null,
    })
    expect(renderValidation({ ...rules, value: new Time(17, 0) })).toEqual({
      invalid: false,
      errorText: null,
    })
    expect(renderValidation({ ...rules, value: new Time(8, 59) }).invalid).toBe(
      true,
    )
    expect(renderValidation({ ...rules, value: new Time(17, 1) }).invalid).toBe(
      true,
    )
  })

  it("validates Overnight Window bounds and step anchoring across midnight", () => {
    const rules = {
      minValue: new Time(23, 45),
      maxValue: new Time(1, 0),
      minuteStep: 30,
    }
    expect(renderValidation({ ...rules, value: new Time(23, 45) })).toEqual({
      invalid: false,
      errorText: null,
    })
    expect(renderValidation({ ...rules, value: new Time(0, 15) })).toEqual({
      invalid: false,
      errorText: null,
    })
    expect(renderValidation({ ...rules, value: new Time(0, 30) })).toEqual({
      invalid: true,
      errorText: "Choose an available time.",
    })
    expect(renderValidation({ ...rules, value: new Time(1, 15) })).toEqual({
      invalid: true,
      errorText: "Choose an available time.",
    })
  })

  it("enforces minuteStep, rejects invalid step values, and respects isTimeUnavailable and custom validate", () => {
    expect(
      renderValidation({ minuteStep: 15, value: new Time(10, 30) }),
    ).toEqual({
      invalid: false,
      errorText: null,
    })
    expect(
      renderValidation({ minuteStep: 15, value: new Time(10, 10) }),
    ).toEqual({
      invalid: true,
      errorText: "Choose an available time.",
    })
    expect(renderValidation({ minuteStep: 0, value: new Time(10, 0) })).toEqual(
      {
        invalid: true,
        errorText: "Choose an available time.",
      },
    )
    expect(
      renderValidation({
        value: new Time(10, 30),
        isTimeUnavailable: (t) => t.hour === 10 && t.minute === 30,
      }),
    ).toEqual({
      invalid: true,
      errorText: "Choose an available time.",
    })
    expect(
      renderValidation({
        value: new Time(10, 30),
        minuteStep: 15,
        validate: () => "Custom policy message.",
      }),
    ).toEqual({
      invalid: true,
      errorText: "Custom policy message.",
    })
  })
})
