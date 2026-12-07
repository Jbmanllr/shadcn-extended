import { createRef } from "react"
import { Field } from "@base-ui/react/field"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { Input } from "@/components/ui/input"
import {
  PickerCommittedFormProxy,
  PickerFieldBoundary,
  PickerFieldIsolation,
  PickerFormField,
  attachPickerFormResetListener,
  computeCommittedProxyValue,
  resolvePickerFormTarget,
  usePickerFieldContext,
  type PickerFieldContextValue,
} from "@/components/ui/picker-form-field"

describe("computeCommittedProxyValue", () => {
  it("computes single and multiple validation strings deterministically", () => {
    expect(computeCommittedProxyValue([], false)).toBe("")
    expect(computeCommittedProxyValue(["eu-west"], false)).toBe("eu-west")
    expect(computeCommittedProxyValue([], true)).toBe("")
    expect(computeCommittedProxyValue(["eu-west", "us-east"], true)).toBe(
      "eu-west,us-east",
    )
    expect(computeCommittedProxyValue([""], true)).toBe("1")
  })
})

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

describe("PickerFieldBoundary & PickerCommittedFormProxy", () => {
  it("bridges outer Field.Root name, disabled, invalid, and label while isolating inner controls when active", () => {
    let captured: PickerFieldContextValue | null = null

    function Probe() {
      captured = usePickerFieldContext()
      return <Input data-testid="isolated-inner" />
    }

    const html = renderToString(
      <Field.Root name="region" disabled invalid>
        <Field.Label>Region</Field.Label>
        <PickerFieldBoundary active={true} id="region-trigger" value="eu-west">
          {() => (
            <>
              <Probe />
              <PickerCommittedFormProxy values={["eu-west"]} required />
            </>
          )}
        </PickerFieldBoundary>
      </Field.Root>,
    )

    expect(captured).not.toBeNull()
    expect(captured!.active).toBe(true)
    expect(captured!.name).toBe("region")
    expect(captured!.disabled).toBe(true)
    expect(captured!.invalid).toBe(true)
    expect(captured!.controlId).toBe("region-trigger")

    // Inner isolated input must NOT steal Field.Root's name="region"
    expect(html).toMatch(/<input[^>]*data-testid="isolated-inner"[^>]*>/)
    const innerTag =
      html.match(/<input[^>]*data-testid="isolated-inner"[^>]*>/)?.[0] ?? ""
    expect(innerTag).not.toContain('name="region"')

    // Committed hidden input inherits Field.Root name="region" and disabled=""
    expect(html).toMatch(
      /<input[^>]*type="hidden"[^>]*name="region"[^>]*value="eu-west"[^>]*disabled=""|<input[^>]*type="hidden"[^>]*disabled=""[^>]*name="region"[^>]*value="eu-west"/,
    )
    // Validation proxy uses stock Input (sr-only, no duplicate name="region")
    const proxyTag =
      html.match(/<input[^>]*data-slot="picker-form-field"[^>]*>/)?.[0] ?? ""
    expect(proxyTag).toContain("sr-only")
    expect(proxyTag).not.toContain('name="region"')
    expect(proxyTag).toContain('value="eu-west"')
  })

  it("emits multiple hidden inputs for multiple=true without attaching name to the comma-joined validation Input", () => {
    const html = renderToString(
      <Field.Root name="tags">
        <PickerFieldBoundary active={true} value="alpha,beta">
          {() => (
            <PickerCommittedFormProxy
              multiple
              values={["alpha", "beta"]}
              required
            />
          )}
        </PickerFieldBoundary>
      </Field.Root>,
    )

    const hiddenMatches =
      html.match(/<input[^>]*type="hidden"[^>]*name="tags"[^>]*>/g) ?? []
    expect(hiddenMatches).toHaveLength(2)
    expect(hiddenMatches[0]).toContain('value="alpha"')
    expect(hiddenMatches[1]).toContain('value="beta"')

    const proxyTag =
      html.match(/<input[^>]*data-slot="picker-form-field"[^>]*>/)?.[0] ?? ""
    expect(proxyTag).toContain('value="alpha,beta"')
    expect(proxyTag).not.toContain('name="tags"')
  })

  it("passes inactive context directly without mounting Field.Control when active=false", () => {
    let captured: PickerFieldContextValue | null = null

    function Probe() {
      captured = usePickerFieldContext()
      return <span data-probe="ok" />
    }

    const html = renderToString(
      <Field.Root name="region" disabled>
        <PickerFieldBoundary active={false} value="">
          {() => <Probe />}
        </PickerFieldBoundary>
      </Field.Root>,
    )

    expect(html).toContain('data-probe="ok"')
    expect(captured).not.toBeNull()
    expect(captured!.active).toBe(false)
    expect(captured!.name).toBeUndefined()
    expect(captured!.disabled).toBe(false)
  })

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

  it("overrides stock Input width, height, border, and padding on both sr-only proxies to prevent horizontal overflow", () => {
    const html = renderToString(
      <>
        <PickerFormField
          name="start"
          value="09:00"
          dataSlot="single-proxy-test"
        />
        <PickerCommittedFormProxy
          name="region"
          values={["eu-west"]}
          dataSlot="committed-proxy-test"
        />
      </>,
    )

    for (const slot of ["single-proxy-test", "committed-proxy-test"]) {
      const tag =
        html.match(new RegExp(`<input[^>]*data-slot="${slot}"[^>]*>`))?.[0] ??
        ""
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
    }
  })

  it("bridges Field.Root name, disabled, and invalid into single-proxy PickerFormField while preventing dual-proxy name collisions", () => {
    // 1. Inside active PickerFieldBoundary: single-proxy PickerFormField inherits name, disabled, invalid
    const singleBoundHtml = renderToString(
      <Field.Root name="meeting" disabled invalid>
        <PickerFieldBoundary active={true} value="09:00">
          <PickerFormField value="09:00" inheritFieldName />
        </PickerFieldBoundary>
      </Field.Root>,
    )
    const singleProxyTag =
      singleBoundHtml.match(
        /<input[^>]*data-slot="picker-form-field"[^>]*>/,
      )?.[0] ?? ""
    expect(singleProxyTag).toContain('name="meeting"')
    expect(singleProxyTag).toContain('disabled=""')
    expect(singleProxyTag).toContain('aria-invalid="true"')
    expect(singleProxyTag).toContain('data-invalid=""')

    // 2. Dual-proxy opt-out (inheritFieldName={false}) inside active PickerFieldBoundary:
    // inherits disabled & invalid, NEVER steals Field.Root name="range"
    const dualBoundHtml = renderToString(
      <Field.Root name="range" disabled invalid>
        <PickerFieldBoundary active={true} value="">
          <PickerFormField
            value="09:00"
            inheritFieldName={false}
            dataSlot="dual-from"
          />
          <PickerFormField
            value="17:00"
            inheritFieldName={false}
            dataSlot="dual-to"
          />
        </PickerFieldBoundary>
      </Field.Root>,
    )
    for (const slot of ["dual-from", "dual-to"]) {
      const tag =
        dualBoundHtml.match(
          new RegExp(`<input[^>]*data-slot="${slot}"[^>]*>`),
        )?.[0] ?? ""
      expect(tag).toContain('disabled=""')
      expect(tag).toContain('aria-invalid="true"')
      expect(tag).not.toContain('name="range"')
    }

    // 3. Dual-proxy opt-out directly inside Field.Root (without PickerFieldBoundary):
    // NEVER duplicates name="range" onto unnamed proxies
    const dualDirectHtml = renderToString(
      <Field.Root name="range">
        <PickerFormField
          value="09:00"
          inheritFieldName={false}
          dataSlot="dual-direct-from"
        />
        <PickerFormField
          value="17:00"
          inheritFieldName={false}
          dataSlot="dual-direct-to"
        />
      </Field.Root>,
    )
    expect(dualDirectHtml).not.toContain('name="range"')
  })

  it("emits zero sr-only input nodes when unowned while preserving direct Field.Root inheritance and explicit ownership triggers", () => {
    const internalProxyRef = createRef<HTMLInputElement>()
    const consumerInputRef = createRef<HTMLInputElement>()

    // Unowned single proxy (even with disabled or internal proxyRef) emits zero <input>
    expect(
      renderToString(
        <PickerFormField value="09:00" disabled proxyRef={internalProxyRef} />,
      ),
    ).not.toContain("<input")

    // Unowned dual proxy (inheritFieldName={false}) emits zero <input> even inside Field.Root
    expect(
      renderToString(
        <Field.Root name="range" invalid disabled>
          <PickerFormField
            value="09:00"
            inheritFieldName={false}
            proxyRef={internalProxyRef}
          />
        </Field.Root>,
      ),
    ).not.toContain("<input")

    // Direct Field.Root name + invalid inheritance on single proxy
    const directInvalidHtml = renderToString(
      <Field.Root name="meetingTime" invalid>
        <PickerFormField value="09:00" proxyRef={internalProxyRef} />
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

    // Explicit consumer inputRef, required, form, or hasPartialValidityNeed still mount proxy
    expect(
      renderToString(
        <PickerFormField value="09:00" inputRef={consumerInputRef} />,
      ),
    ).toContain('data-slot="picker-form-field"')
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
          hasPartialValidityNeed
        />,
      ),
    ).toContain('data-slot="picker-form-field"')
  })
})

describe("resolvePickerFormTarget & attachPickerFormResetListener", () => {
  it("honors strict HTML form attribute dissociation (form='')", () => {
    const fakeForm = { tagName: "FORM" } as unknown as HTMLFormElement
    const fakeProxy = { form: fakeForm } as unknown as HTMLInputElement

    expect(
      resolvePickerFormTarget({
        formAttr: "",
        proxies: [fakeProxy],
      }),
    ).toBeNull()

    expect(
      resolvePickerFormTarget({
        formAttr: undefined,
        proxies: [fakeProxy],
      }),
    ).toBe(fakeForm)
  })

  it("defers reset callback via setTimeout(0) and skips when defaultPrevented", async () => {
    const listeners = new Map<string, (event: Event) => void>()
    const fakeForm = {
      addEventListener: (type: string, fn: (event: Event) => void) => {
        listeners.set(type, fn)
      },
      removeEventListener: (type: string) => {
        listeners.delete(type)
      },
    } as unknown as HTMLFormElement

    const onReset = vi.fn()
    const detach = attachPickerFormResetListener(fakeForm, onReset)

    listeners.get("reset")?.({ defaultPrevented: true } as Event)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(onReset).toHaveBeenCalledTimes(0)

    listeners.get("reset")?.({ defaultPrevented: false } as Event)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(onReset).toHaveBeenCalledTimes(1)

    detach()
    expect(listeners.size).toBe(0)
  })
})
