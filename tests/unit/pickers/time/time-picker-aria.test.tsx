// @vitest-environment jsdom
import { describe, expect, it } from "vitest"

import {
  DateTimePicker,
  DateTimePickerPanel,
  DateTimePickerTrigger,
} from "@/components/ui/shadcn-extended/date-time-picker"
import {
  TimePicker,
  TimePickerPanel,
  TimePickerTrigger,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerPanel,
  TimeRangePickerTrigger,
} from "@/components/ui/shadcn-extended/time-range-picker"
import { createTestRoot } from "../../../setup/react-client"

describe.each([
  ["TimePicker", TimePicker, TimePickerPanel, TimePickerTrigger],
  [
    "TimeRangePicker",
    TimeRangePicker,
    TimeRangePickerPanel,
    TimeRangePickerTrigger,
  ],
  [
    "DateTimePicker",
    DateTimePicker,
    DateTimePickerPanel,
    DateTimePickerTrigger,
  ],
] as const)("%s label forwarding", (_, Root, Panel, Trigger) => {
  it("reserves the root label for mounted triggers and keeps explicit panel attributes", async () => {
    function picker(
      triggers: number,
      panelLabel?: string,
      labelledBy?: string,
    ) {
      return (
        <>
          <h2 id="heading">Schedule</h2>
          <p id="hint">Pick a start time.</p>
          <p id="inline-hint">Use the arrow keys.</p>
          <Root
            aria-label="Schedule"
            aria-labelledby={labelledBy}
            aria-describedby="hint"
          >
            {triggers > 0 && (
              <Trigger id="first" data-testid="first">
                Schedule
              </Trigger>
            )}
            {triggers > 1 && (
              <Trigger id="second" aria-label="Other" data-testid="second">
                Other
              </Trigger>
            )}
            <Panel
              data-testid="panel"
              aria-label={panelLabel}
              aria-describedby="inline-hint"
            />
          </Root>
        </>
      )
    }

    const env = createTestRoot()
    await env.render(picker(2))
    const panel = env.container.querySelector<HTMLElement>(
      '[data-testid="panel"]',
    )!
    const first = env.container.querySelector<HTMLElement>(
      '[data-testid="first"]',
    )!
    const second = env.container.querySelector<HTMLElement>(
      '[data-testid="second"]',
    )!
    expect(first.getAttribute("aria-label")).toBe("Schedule")
    expect(first.getAttribute("aria-describedby")).toBe("hint")
    expect(second.getAttribute("aria-label")).toBe("Other")
    expect(panel.getAttribute("aria-label")).toBeNull()
    expect(panel.getAttribute("aria-describedby")).toBe("inline-hint")

    await env.render(picker(1))
    expect(panel.getAttribute("aria-label")).toBeNull()
    await env.render(picker(1, "Inline"))
    expect(panel.getAttribute("aria-label")).toBe("Inline")
    await env.render(picker(0))
    expect(panel.getAttribute("aria-label")).toBe("Schedule")
    await env.render(picker(1))
    expect(panel.getAttribute("aria-label")).toBeNull()
    await env.render(picker(0, undefined, "heading"))
    expect(panel.getAttribute("aria-labelledby")).toBe("heading")
  })
})
