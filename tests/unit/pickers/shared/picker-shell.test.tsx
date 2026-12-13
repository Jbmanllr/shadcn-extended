import { Time } from "@internationalized/date"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerClear,
  TimePickerClose,
  TimePickerDescription,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerPanel,
  TimePickerReset,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/shadcn-extended/time-picker"

describe("picker composition", () => {
  it("keeps an inline panel a group and omits the popover close control", () => {
    const html = renderToStaticMarkup(
      <TimePicker>
        <TimePickerPanel role="region">
          <TimePickerHeader>
            <TimePickerTitle render={<h3 />}>Departure</TimePickerTitle>
            <TimePickerDescription>Local time</TimePickerDescription>
          </TimePickerHeader>
          <TimePickerClose>Close</TimePickerClose>
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(html).toContain('role="group"')
    expect(html).not.toContain('role="region"')
    expect(html).toMatch(/<h3[^>]*>Departure<\/h3>/)
    expect(html).toMatch(/<p[^>]*>Local time<\/p>/)
    expect(html).not.toContain("Close")
  })

  it("marks the required field and only puts aria-required on compatible trigger roles", () => {
    const trigger = (role?: "combobox", required?: boolean) =>
      renderToStaticMarkup(
        <TimePicker required>
          <TimePickerTrigger role={role} aria-required={required}>
            Pick
          </TimePickerTrigger>
        </TimePicker>,
      ).match(/<button[^>]*>/)?.[0]
    expect(trigger()).toContain('data-required=""')
    expect(trigger()).not.toContain("aria-required")
    expect(trigger("combobox")).toContain('aria-required="true"')
    expect(trigger("combobox", false)).toContain('aria-required="false"')
  })

  it("keeps explicit children and custom formatting ahead of the default label", () => {
    const html = renderToStaticMarkup(
      <TimePicker locale="en-GB" hourCycle={24} defaultValue={new Time(9)}>
        <TimePickerValue format={(time) => `Starts at ${time.hour}`} />
        <TimePickerValue format={() => "Unused"}>
          {(time) => (time?.hour === 9 ? "Morning" : "Later")}
        </TimePickerValue>
      </TimePicker>,
    )
    expect(html).toContain("Starts at 9")
    expect(html).toContain("Morning")
    expect(html).not.toContain("Unused")
  })

  it("shows a placeholder for an empty selection and only shows the default footer in staged mode", () => {
    const editor = (mode: "immediate" | "staged") =>
      renderToStaticMarkup(
        <TimePicker commitMode={mode}>
          <TimePickerValue placeholder="Choose a time" />
          <TimePickerFooter />
        </TimePicker>,
      )
    const immediate = editor("immediate")
    expect(immediate).toContain("Choose a time")
    expect(immediate).not.toContain("<button")
    const staged = editor("staged")
    expect(staged).toContain(">Clear</button>")
    expect(staged).toContain(">Apply</button>")
    expect(staged).toContain("me-auto")
  })

  it.each(["readOnly", "disabled"] as const)(
    "keeps %s action locks even with an explicit false override",
    (flag) => {
      const html = renderToStaticMarkup(
        <TimePicker
          {...{ [flag]: true }}
          defaultValue={new Time(10)}
          commitMode="staged"
        >
          <TimePickerFooter>
            <TimePickerApply disabled={false}>Save</TimePickerApply>
            <TimePickerClear disabled={false}>Remove</TimePickerClear>
            <TimePickerReset disabled={false}>Restore</TimePickerReset>
            <TimePickerCancel>Discard</TimePickerCancel>
          </TimePickerFooter>
        </TimePicker>,
      )
      for (const action of ["Save", "Remove", "Restore"]) {
        expect(html).toMatch(
          new RegExp(`<button[^>]* disabled=""[^>]*>${action}</button>`),
        )
      }
      expect(html).toMatch(/<button(?![^>]* disabled=)[^>]*>Discard<\/button>/)
    },
  )

  it("preserves non-native action rendering without button-only attributes", () => {
    const html = renderToStaticMarkup(
      <TimePicker commitMode="staged">
        <TimePickerApply render={<div />} nativeButton={false}>
          Save
        </TimePickerApply>
      </TimePicker>,
    )
    expect(html).toMatch(/<div[^>]*role="button"[^>]*>Save<\/div>/)
    expect(html).not.toContain('type="button"')
  })
})
