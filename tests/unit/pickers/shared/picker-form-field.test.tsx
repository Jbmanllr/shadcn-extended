import { Field } from "@base-ui/react/field"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Input } from "@/components/ui/input"
import {
  PickerFieldIsolation,
  PickerFormField,
} from "@/components/ui/shadcn-extended/picker-form-field"

describe("PickerFieldIsolation", () => {
  it("isolates inner stock Input from outer Field.Root name and disabled without adding a wrapper DOM node", () => {
    const html = renderToString(
      <Field.Root name="region" disabled>
        <div data-wrapper="input-group">
          <PickerFieldIsolation>
            <Input data-testid="inner-search" />
          </PickerFieldIsolation>
        </div>
      </Field.Root>,
    )

    // Zero extra DOM wrapper between data-wrapper="input-group" and <input>
    expect(html).toMatch(/<div data-wrapper="input-group"><input /)
    const inputTag =
      html.match(/<input[^>]*data-testid="inner-search"[^>]*>/)?.[0] ?? ""
    expect(inputTag).not.toContain('name="region"')
    expect(inputTag).not.toContain('disabled=""')
    expect(inputTag).not.toContain("data-disabled")
  })
})

describe("PickerFormField", () => {
  it("renders PickerFormField using stock Input and preserves explicit name inside Field.Root", () => {
    const html = renderToString(
      <Field.Root name="range">
        <PickerFormField name="start" value="09:00" />
        <PickerFormField name="end" value="17:00" />
      </Field.Root>,
    )

    expect(html).toContain('name="start"')
    expect(html).toContain('name="end"')
    expect(html).toContain('data-slot="picker-form-field"')
  })

  it("preserves native validation and successful controls on read-only and required proxies", () => {
    const html = renderToString(
      <>
        <PickerFormField name="a" form="booking" value="09:00" required />
        <PickerFormField name="b" form="booking" value="17:00" readOnly />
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
    const html = renderToString(<PickerFormField name="start" value="09:00" />)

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
        <PickerFormField value="09:00" inheritFieldName={false} />
        <PickerFormField value="17:00" inheritFieldName={false} />
      </Field.Root>,
    )
    expect(dualDirectHtml).not.toContain('name="range"')
  })

  it("emits zero sr-only input nodes when unowned while preserving direct Field.Root inheritance and explicit ownership triggers", () => {
    // Unowned single proxy (even with disabled) emits zero <input>
    expect(
      renderToString(<PickerFormField value="09:00" disabled />),
    ).not.toContain("<input")

    // Unowned dual proxy (inheritFieldName={false}) emits zero <input> even inside Field.Root
    expect(
      renderToString(
        <Field.Root name="range" invalid disabled>
          <PickerFormField value="09:00" inheritFieldName={false} />
        </Field.Root>,
      ),
    ).not.toContain("<input")

    // Direct Field.Root name + invalid inheritance on single proxy
    const directInvalidHtml = renderToString(
      <Field.Root name="meetingTime" invalid>
        <PickerFormField value="09:00" />
      </Field.Root>,
    )
    const directInvalidTag =
      directInvalidHtml.match(
        /<input[^>]*data-slot="picker-form-field"[^>]*>/,
      )?.[0] ?? ""
    expect(directInvalidTag).toContain('name="meetingTime"')
    expect(directInvalidTag).toContain('aria-invalid="true"')
    expect(directInvalidTag).toContain('data-invalid=""')
    expect(directInvalidTag).toContain('value="09:00"')

    // Direct Field.Root disabled inheritance on single proxy
    const directDisabledHtml = renderToString(
      <Field.Root name="meetingTime" disabled>
        <PickerFormField value="09:00" />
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
      renderToString(<PickerFormField value="09:00" required />),
    ).toContain('data-slot="picker-form-field"')
    expect(
      renderToString(<PickerFormField value="09:00" form="f1" />),
    ).toContain('data-slot="picker-form-field"')
    expect(
      renderToString(
        <PickerFormField
          value=""
          inheritFieldName={false}
          error="Choose both times."
        />,
      ),
    ).toContain('data-slot="picker-form-field"')
  })
})
