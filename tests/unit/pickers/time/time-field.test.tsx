// @vitest-environment jsdom

import { Time } from "@internationalized/date"
import { renderToString } from "react-dom/server"
import { expect, it } from "vitest"

import {
  elapsedTime as fieldElapsedTime,
  isTimeAllowed as fieldIsTimeAllowed,
  TimeField,
  timeToMs as fieldTimeToMs,
  type TimeConstraint,
} from "@/components/ui/shadcn-extended/time-field"
import {
  elapsedTime as modelElapsedTime,
  isTimeAllowed as modelIsTimeAllowed,
  timeToMs as modelTimeToMs,
} from "@/components/ui/shadcn-extended/time-picker-model"

it("renders a stable space before the day period for hydration", () => {
  const template = document.createElement("template")
  template.innerHTML = renderToString(
    <TimeField locale="en-US" hourCycle={12} defaultValue={new Time(9, 30)} />,
  )

  // Ignore directionality marks while preserving the exact separator.
  expect(template.content.textContent?.replace(/\p{Cf}/gu, "")).toBe("9:30 AM")
})

it("keeps standalone time-field Wall Time rules aligned with pure time-picker-model", () => {
  const times = [
    new Time(0, 0),
    new Time(0, 15),
    new Time(0, 30),
    new Time(9, 0),
    new Time(9, 15, 30, 1),
    new Time(10, 30),
    new Time(23, 45),
  ]
  const ruleSets: readonly TimeConstraint[] = [
    {},
    { minValue: new Time(9, 0), maxValue: new Time(17, 0), minuteStep: 15 },
    { minValue: new Time(23, 45), maxValue: new Time(1, 0), minuteStep: 30 },
    {
      minValue: new Time(8, 0),
      maxValue: new Time(12, 0),
      allowedIntervals: [
        {
          startMs: modelTimeToMs(new Time(9, 0)),
          endMs: modelTimeToMs(new Time(10, 30)),
        },
      ],
      isTimeUnavailable: (t) => t.hour === 10 && t.minute === 30,
    },
  ]

  for (const time of times) {
    expect(fieldTimeToMs(time)).toBe(modelTimeToMs(time))
    for (const end of times) {
      expect(fieldElapsedTime(time, end)).toBe(modelElapsedTime(time, end))
    }
    for (const rules of ruleSets) {
      expect(fieldIsTimeAllowed(time, rules)).toBe(
        modelIsTimeAllowed(time, rules),
      )
    }
  }
})
