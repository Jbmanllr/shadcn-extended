import { act, createElement, createRef } from "react"
import { Field } from "@base-ui/react/field"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Input } from "@/components/ui/input"
import {
  PickerFieldIsolation,
  PickerFormField,
  attachPickerFormResetListener,
  resolvePickerFormTarget,
  usePickerFormField,
  type PickerFormFieldController,
} from "@/components/ui/picker-form-field"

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

  it("overrides stock Input width, height, border, and padding on sr-only proxy to prevent horizontal overflow", () => {
    const html = renderToString(
      <PickerFormField
        name="start"
        value="09:00"
        dataSlot="single-proxy-test"
      />,
    )

    const tag =
      html.match(/<input[^>]*data-slot="single-proxy-test"[^>]*>/)?.[0] ?? ""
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

  it("resolves explicit form='id' from mounted proxy.form and owning ShadowRoot/ownerDocument before global document", () => {
    const globalForm = {
      id: "booking",
      tagName: "FORM",
    } as unknown as HTMLFormElement
    const shadowForm = {
      id: "booking",
      tagName: "FORM",
    } as unknown as HTMLFormElement
    const iframeForm = {
      id: "booking",
      tagName: "FORM",
    } as unknown as HTMLFormElement

    vi.stubGlobal("document", {
      getElementById: (id: string) => (id === "booking" ? globalForm : null),
    })

    try {
      // 1. Mounted proxy.form wins over global document.getElementById("booking")
      const shadowRoot = {
        getElementById: (id: string) => (id === "booking" ? shadowForm : null),
      }
      const shadowProxy = {
        form: shadowForm,
        getAttribute: (name: string) => (name === "form" ? "booking" : null),
        getRootNode: () => shadowRoot,
        ownerDocument: globalThis.document,
      } as unknown as HTMLInputElement
      expect(
        resolvePickerFormTarget({
          formAttr: "booking",
          proxies: [shadowProxy],
        }),
      ).toBe(shadowForm)

      // 2. Proxy inside ShadowRoot where form="booking" is absent must NOT leak to global document
      const emptyShadowRoot = {
        getElementById: () => null,
      }
      const unownedShadowProxy = {
        form: null,
        isConnected: true,
        getAttribute: (name: string) => (name === "form" ? "booking" : null),
        getRootNode: () => emptyShadowRoot,
        ownerDocument: globalThis.document,
      } as unknown as HTMLInputElement
      expect(
        resolvePickerFormTarget({
          formAttr: "booking",
          proxies: [unownedShadowProxy],
        }),
      ).toBeNull()

      // 3. No proxy mounted yet, fallbackElement in another ownerDocument resolves from that document
      const iframeDoc = {
        getElementById: (id: string) => (id === "booking" ? iframeForm : null),
      }
      const iframeFallback = {
        getRootNode: () => iframeDoc,
        ownerDocument: iframeDoc,
      } as unknown as HTMLElement
      expect(
        resolvePickerFormTarget({
          formAttr: "booking",
          proxies: [],
          fallbackElement: iframeFallback,
        }),
      ).toBe(iframeForm)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe("usePickerFormField dynamic reset target lifecycle (F16)", () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = undefined
  })

  function createFakeEventRoot() {
    const listeners = new Map<string, Set<(event: Event) => void>>()
    const formsById = new Map<string, HTMLFormElement>()
    const root = {
      nodeType: 9,
      activeElement: null,
      getElementById: (id: string) => formsById.get(id) ?? null,
      addEventListener: vi.fn((type: string, fn: (event: Event) => void) => {
        let bucket = listeners.get(type)
        if (bucket === undefined) {
          bucket = new Set()
          listeners.set(type, bucket)
        }
        bucket.add(fn)
      }),
      removeEventListener: vi.fn((type: string, fn: (event: Event) => void) => {
        listeners.get(type)?.delete(fn)
      }),
      createElement: () => ({
        nodeType: 1,
        addEventListener() {},
        removeEventListener() {},
      }),
      dispatchReset(target: HTMLFormElement, defaultPrevented = false) {
        const event = { target, defaultPrevented } as unknown as Event
        for (const fn of [...(listeners.get("reset") ?? [])]) {
          fn(event)
        }
      },
      setFormById(id: string, formEl: HTMLFormElement | null) {
        if (formEl === null) {
          formsById.delete(id)
        } else {
          formsById.set(id, formEl)
        }
      },
      resetListenerCount() {
        return listeners.get("reset")?.size ?? 0
      },
    }
    return root
  }

  function installFakeReactDomHost(
    fakeDoc: ReturnType<typeof createFakeEventRoot>,
  ) {
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    const fakeWin = {
      document: fakeDoc,
      HTMLIFrameElement: class {},
      addEventListener() {},
      removeEventListener() {},
    }
    ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin
    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("document", fakeDoc)

    return {
      nodeType: 1,
      tagName: "DIV",
      namespaceURI: "http://www.w3.org/1999/xhtml",
      ownerDocument: fakeDoc,
      firstChild: null,
      childNodes: [],
      addEventListener() {},
      removeEventListener() {},
      appendChild() {},
      removeChild() {},
    } as unknown as HTMLElement
  }

  it("triggers reset when external <form id> mounts late or is replaced, honors defaultPrevented, and isolates owning ShadowRoot", async () => {
    vi.useFakeTimers()
    const fakeDoc = createFakeEventRoot()
    const rootContainer = installFakeReactDomHost(fakeDoc)

    const onFormReset = vi.fn()
    const resetCommittedValue = vi.fn()
    const discardPendingInputs = vi.fn()
    let controller: PickerFormFieldController<string> | null = null

    function Probe({ formAttr }: { readonly formAttr: string }) {
      controller = usePickerFormField<string>({
        form: formAttr,
        defaultValue: "09:00",
        resetCommittedValue,
        discardPendingInputs,
        onFormReset,
        getResetProxyValue: () => "09:00",
      })
      return null
    }

    const root = createRoot(rootContainer)
    const shadowRoot = createFakeEventRoot()
    let unregisterProxy: (() => void) | null = null
    try {
      await act(async () => {
        root.render(createElement(Probe, { formAttr: "booking" }))
      })

      let currentForm: HTMLFormElement | null = null
      const proxyInput = {
        tagName: "INPUT",
        value: "11:00",
        get form() {
          return currentForm
        },
        getAttribute: (name: string) => (name === "form" ? "booking" : null),
        getRootNode: () => fakeDoc,
        ownerDocument: fakeDoc,
      } as unknown as HTMLInputElement

      await act(async () => {
        unregisterProxy = controller!.registerProxy(proxyInput)
      })

      // 1. Late-mounted <form id="booking"> arrives AFTER picker mounted
      const formV1 = {
        id: "booking",
        tagName: "FORM",
      } as unknown as HTMLFormElement
      const unrelatedForm = {
        id: "other",
        tagName: "FORM",
      } as unknown as HTMLFormElement
      currentForm = formV1
      fakeDoc.setFormById("booking", formV1)
      fakeDoc.setFormById("other", unrelatedForm)

      // Unrelated form reset is ignored
      fakeDoc.dispatchReset(unrelatedForm)
      vi.advanceTimersByTime(0)
      expect(onFormReset).toHaveBeenCalledTimes(0)

      // Late-mounted target form reset triggers cleanly
      fakeDoc.dispatchReset(formV1)
      vi.advanceTimersByTime(0)
      expect(onFormReset).toHaveBeenCalledTimes(1)
      expect(resetCommittedValue).toHaveBeenCalledWith("09:00")
      expect(discardPendingInputs).toHaveBeenCalledTimes(1)
      expect(proxyInput.value).toBe("09:00")

      // 2. Replaced <form id="booking"> triggers cleanly while superseded formV1 is ignored
      proxyInput.value = "14:00"
      const formV2 = {
        id: "booking",
        tagName: "FORM",
      } as unknown as HTMLFormElement
      currentForm = formV2
      fakeDoc.setFormById("booking", formV2)

      fakeDoc.dispatchReset(formV1)
      vi.advanceTimersByTime(0)
      expect(onFormReset).toHaveBeenCalledTimes(1)

      // defaultPrevented skips reset
      fakeDoc.dispatchReset(formV2, true)
      vi.advanceTimersByTime(0)
      expect(onFormReset).toHaveBeenCalledTimes(1)

      fakeDoc.dispatchReset(formV2, false)
      vi.advanceTimersByTime(0)
      expect(onFormReset).toHaveBeenCalledTimes(2)
      expect(proxyInput.value).toBe("09:00")

      // 3. Moving proxy into a ShadowRoot reattaches listener onto that ShadowRoot
      const shadowForm = {
        id: "booking",
        tagName: "FORM",
      } as unknown as HTMLFormElement
      shadowRoot.setFormById("booking", shadowForm)
      const shadowProxy = {
        tagName: "INPUT",
        value: "16:00",
        form: shadowForm,
        getAttribute: (name: string) => (name === "form" ? "booking" : null),
        getRootNode: () => shadowRoot,
        ownerDocument: fakeDoc,
      } as unknown as HTMLInputElement

      await act(async () => {
        unregisterProxy?.()
        unregisterProxy = controller!.registerProxy(shadowProxy)
      })

      // Light-DOM document form reset must NOT fire for shadow-root picker
      fakeDoc.dispatchReset(formV2)
      vi.advanceTimersByTime(0)
      expect(onFormReset).toHaveBeenCalledTimes(2)

      // ShadowRoot form reset fires cleanly
      shadowRoot.dispatchReset(shadowForm)
      vi.advanceTimersByTime(0)
      expect(onFormReset).toHaveBeenCalledTimes(3)
      expect(shadowProxy.value).toBe("09:00")
    } finally {
      await act(async () => {
        unregisterProxy?.()
        root.unmount()
      })
    }
    expect(fakeDoc.resetListenerCount()).toBe(0)
    expect(shadowRoot.resetListenerCount()).toBe(0)
  })
})
