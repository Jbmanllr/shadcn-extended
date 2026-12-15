import { Field } from "@base-ui/react/field"
import { Time } from "@internationalized/date"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { TemporalPicker } from "@/components/ui/shadcn-extended/temporal-picker"
import { TimePicker } from "@/components/ui/shadcn-extended/time-picker"
import { TimeRangePicker } from "@/components/ui/shadcn-extended/time-range-picker"

describe("TemporalPicker Field.Root isolation", () => {
  it("isolates explicit picker names from outer Field.Root name and disabled without adding a wrapper DOM node", () => {
    const html = renderToString(
      <Field.Root name="region" disabled>
        <div data-wrapper="input-group">
          <TimePicker name="explicit" defaultValue={new Time(9)} />
        </div>
      </Field.Root>,
    )

    expect(html).toMatch(/<div data-wrapper="input-group"><input /)
    const inputTag =
      html.match(/<input[^>]*data-slot="picker-form-field"[^>]*>/)?.[0] ?? ""
    expect(inputTag).toContain('name="explicit"')
    expect(inputTag).not.toContain('name="region"')
    expect(inputTag).not.toContain('disabled=""')
    expect(inputTag).not.toContain("data-disabled")
  })
})

describe("TemporalPicker form proxy", () => {
  it("renders PickerFormField using stock Input and preserves explicit range names inside Field.Root", () => {
    const html = renderToString(
      <Field.Root name="range">
        <TimeRangePicker
          startName="start"
          endName="end"
          defaultValue={{ start: new Time(9), end: new Time(17) }}
        />
      </Field.Root>,
    )

    expect(html).toContain('name="start"')
    expect(html).toContain('name="end"')
    expect(html).toContain('data-slot="picker-form-field"')
  })

  it("preserves native validation and successful controls on read-only and required proxies", () => {
    const html = renderToString(
      <>
        <TimePicker
          name="a"
          form="booking"
          defaultValue={new Time(9)}
          required
        />
        <TimePicker
          name="b"
          form="booking"
          defaultValue={new Time(17)}
          readOnly
        />
      </>,
    )
    const inputs = html.match(/<input[^>]*>/g) ?? []
    expect(inputs).toHaveLength(2)
    for (const tag of inputs) {
      expect(tag).toContain('type="text"')
      expect(tag).toContain('tabindex="-1"')
      expect(tag).toContain('aria-hidden="true"')
      expect(tag).toContain('autoComplete="off"')
      expect(tag).toContain('form="booking"')
    }
    expect(inputs[0]).toContain("required")
    expect(inputs[0]).not.toMatch(/readonly/i)
    expect(inputs[1]).toMatch(/readonly/i)
  })

  it("overrides stock Input width, height, border, and padding on sr-only proxy to prevent horizontal overflow", () => {
    const html = renderToString(
      <TimePicker name="start" defaultValue={new Time(9)} />,
    )

    const tag =
      html.match(/<input[^>]*data-slot="picker-form-field"[^>]*>/)?.[0] ?? ""
    expect(tag).toBeTruthy()
    expect(tag).toContain("pointer-events-none")
    expect(tag).toContain("sr-only")
    expect(tag).toContain("top-0")
    expect(tag).toContain("left-0")
    expect(tag).toContain("size-px")
    expect(tag).toContain("border-0")
    expect(tag).toContain("p-0")
    expect(tag).not.toMatch(/\bw-full\b/)
    expect(tag).not.toMatch(/\bh-8\b/)
    expect(tag).not.toMatch(/\bpx-2\.5\b/)
    expect(tag).not.toMatch(/\bpy-1\b/)
  })

  it("prevents dual-proxy name collisions directly inside Field.Root", () => {
    const dualDirectHtml = renderToString(
      <Field.Root name="range">
        <TimeRangePicker
          defaultValue={{ start: new Time(9), end: new Time(17) }}
        />
      </Field.Root>,
    )
    expect(dualDirectHtml).not.toContain('name="range"')
  })

  it("emits zero sr-only input nodes when unowned while preserving direct Field.Root inheritance and explicit ownership triggers", () => {
    // Unowned single proxy (even with disabled) emits zero <input>
    expect(
      renderToString(<TimePicker defaultValue={new Time(9)} disabled />),
    ).not.toContain("<input")

    // Unowned dual proxy emits zero <input> even inside Field.Root
    expect(
      renderToString(
        <Field.Root name="range" invalid disabled>
          <TimeRangePicker
            defaultValue={{ start: new Time(9), end: new Time(17) }}
          />
        </Field.Root>,
      ),
    ).not.toContain("<input")

    const directInvalidHtml = renderToString(
      <Field.Root name="meetingTime" invalid>
        <TimePicker defaultValue={new Time(9)} />
      </Field.Root>,
    )
    const directInvalidTag =
      directInvalidHtml.match(
        /<input[^>]*data-slot="picker-form-field"[^>]*>/,
      )?.[0] ?? ""
    expect(directInvalidTag).toContain('name="meetingTime"')
    expect(directInvalidTag).toContain('aria-invalid="true"')
    expect(directInvalidTag).toContain('data-invalid=""')
    expect(directInvalidTag).toContain('value="09:00:00"')

    const directDisabledHtml = renderToString(
      <Field.Root name="meetingTime" disabled>
        <TimePicker defaultValue={new Time(9)} />
      </Field.Root>,
    )
    const directDisabledTag =
      directDisabledHtml.match(
        /<input[^>]*data-slot="picker-form-field"[^>]*>/,
      )?.[0] ?? ""
    expect(directDisabledTag).toContain('name="meetingTime"')
    expect(directDisabledTag).toContain('disabled=""')
    expect(directDisabledTag).toContain('data-disabled=""')

    expect(
      renderToString(<TimePicker defaultValue={new Time(9)} required />),
    ).toContain('data-slot="picker-form-field"')
    expect(
      renderToString(<TimePicker defaultValue={new Time(9)} form="f1" />),
    ).toContain('data-slot="picker-form-field"')
    expect(
      renderToString(
        <TemporalPicker<Time, Time | null>
          slot="time-range-picker"
          toDraft={(v) => v}
          resolve={() => ({ value: null, error: "Choose both times." })}
          format={(v) => v.toString()}
          serialize={() => ["", ""] as const}
        />,
      ),
    ).toContain('data-slot="picker-form-field"')
  })
})
