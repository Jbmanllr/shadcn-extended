// @vitest-environment jsdom

import { Time } from "@internationalized/date"
import { renderToString } from "react-dom/server"
import { expect, it } from "vitest"

import { TimeField } from "@/components/ui/shadcn-extended/time-field"

it("renders a stable space before the day period for hydration", () => {
  const template = document.createElement("template")
  template.innerHTML = renderToString(
    <TimeField locale="en-US" hourCycle={12} defaultValue={new Time(9, 30)} />,
  )

  // Ignore directionality marks while preserving the exact separator.
  expect(template.content.textContent?.replace(/\p{Cf}/gu, "")).toBe("9:30 AM")
})
