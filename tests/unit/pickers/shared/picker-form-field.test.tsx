import { act, createElement, createRef, type ChangeEvent } from "react"
import { Field } from "@base-ui/react/field"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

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
  usePickerFormField,
  type PickerFieldContextValue,
  type PickerFormFieldController,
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
    expect(captured!.touched).toBe(false)
    expect(captured!.dirty).toBe(false)
    expect(captured!.focused).toBe(false)
    expect(captured!.valid).toBeNull()
    expect(captured!.onFocus).toBeUndefined()
    expect(captured!.onBlur).toBeUndefined()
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

describe("PickerFieldBoundary focus/blur/state bridge (F11) & PickerCommittedFormProxy autofill (F12)", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = undefined
  })

  function installMinimalDomForBaseUiField() {
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    const createFakeElement = (tag: string) => {
      const attrs = new Map<string, string>()
      const el = {
        nodeType: 1,
        tagName: tag.toUpperCase(),
        namespaceURI: "http://www.w3.org/1999/xhtml",
        style: {} as Record<string, string>,
        firstChild: null,
        childNodes: [] as unknown[],
        ownerDocument: null as unknown,
        parentNode: null as unknown,
        setAttribute(name: string, val: string) {
          attrs.set(name, String(val))
        },
        removeAttribute(name: string) {
          attrs.delete(name)
        },
        getAttribute(name: string) {
          return attrs.get(name) ?? null
        },
        hasAttribute(name: string) {
          return attrs.has(name)
        },
        getRootNode() {
          return fakeDoc
        },
        addEventListener() {},
        removeEventListener() {},
        appendChild(child: { parentNode?: unknown }) {
          child.parentNode = el
          el.childNodes.push(child)
          return child
        },
        removeChild(child: { parentNode?: unknown }) {
          const idx = el.childNodes.indexOf(child)
          if (idx >= 0) el.childNodes.splice(idx, 1)
          child.parentNode = null
          return child
        },
        insertBefore(child: { parentNode?: unknown }) {
          child.parentNode = el
          el.childNodes.push(child)
          return child
        },
      }
      return el
    }

    const fakeDoc = {
      nodeType: 9,
      activeElement: null,
      createElement: (tag: string) => {
        const el = createFakeElement(tag)
        el.ownerDocument = fakeDoc
        return el
      },
      createTextNode: (text: string) => ({
        nodeType: 3,
        nodeValue: text,
        ownerDocument: fakeDoc,
      }),
      createComment: (text: string) => ({
        nodeType: 8,
        nodeValue: text,
        ownerDocument: fakeDoc,
      }),
      addEventListener() {},
      removeEventListener() {},
    }
    const fakeWin = {
      document: fakeDoc,
      HTMLIFrameElement: class {},
      addEventListener() {},
      removeEventListener() {},
    }
    ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin
    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("document", fakeDoc)

    return fakeDoc.createElement("div") as unknown as HTMLElement
  }

  it("exposes live touched/dirty/focused/valid state and bridges Field.Control focus/blur for validationMode='onBlur'", async () => {
    const rootContainer = installMinimalDomForBaseUiField()
    const validate = vi.fn((val: unknown) =>
      val === "" ? "Region is required" : null,
    )
    let latestCtx: PickerFieldContextValue | null = null

    function Probe() {
      latestCtx = usePickerFieldContext()
      return null
    }

    function Harness({
      value,
      dirty,
    }: {
      readonly value: string
      readonly dirty?: boolean | undefined
    }) {
      return (
        <Field.Root
          name="region"
          validationMode="onBlur"
          validate={validate}
          dirty={dirty}
        >
          <PickerFieldBoundary active={true} value={value}>
            <Probe />
          </PickerFieldBoundary>
        </Field.Root>
      )
    }

    const root = createRoot(rootContainer)
    try {
      await act(async () => {
        root.render(createElement(Harness, { value: "" }))
      })

      expect(latestCtx).not.toBeNull()
      expect(latestCtx!.active).toBe(true)
      expect(latestCtx!.touched).toBe(false)
      expect(latestCtx!.dirty).toBe(false)
      expect(latestCtx!.focused).toBe(false)
      expect(latestCtx!.valid).toBeNull()
      expect(latestCtx!.invalid).toBe(false)
      expect(typeof latestCtx!.onFocus).toBe("function")
      expect(typeof latestCtx!.onBlur).toBe("function")

      const initialOnFocus = latestCtx!.onFocus
      const initialOnBlur = latestCtx!.onBlur

      // Focusing visible trigger marks Field focused=true
      await act(async () => {
        latestCtx!.onFocus?.()
      })
      expect(latestCtx!.focused).toBe(true)
      expect(latestCtx!.touched).toBe(false)

      // Blurring marks Field touched=true, focused=false, and runs onBlur validation against committed value
      await act(async () => {
        latestCtx!.onBlur?.()
      })
      expect(latestCtx!.focused).toBe(false)
      expect(latestCtx!.touched).toBe(true)
      expect(validate).toHaveBeenCalledWith("", expect.any(Object))
      expect(latestCtx!.valid).toBe(false)
      expect(latestCtx!.invalid).toBe(true)

      // Updating committed value + Field dirty state preserves stable handler identities and re-validates cleanly on blur
      await act(async () => {
        root.render(createElement(Harness, { value: "eu-west", dirty: true }))
      })
      expect(latestCtx!.dirty).toBe(true)
      expect(latestCtx!.onFocus).toBe(initialOnFocus)
      expect(latestCtx!.onBlur).toBe(initialOnBlur)

      await act(async () => {
        latestCtx!.onBlur?.()
      })
      expect(validate).toHaveBeenLastCalledWith("eu-west", expect.any(Object))
      expect(latestCtx!.valid).toBe(true)
      expect(latestCtx!.invalid).toBe(false)

      // When a validation input ref is attached, onBlur reads its live DOM element value
      const attachedValidationInput = {
        value: "ap-south",
        willValidate: false,
        validity: { valid: true },
        validationMessage: "",
      } as unknown as HTMLInputElement
      const validationInputRef = latestCtx!.validationInputRef
      if (typeof validationInputRef === "function") {
        validationInputRef(attachedValidationInput)
      }
      await act(async () => {
        latestCtx!.onBlur?.()
      })
      expect(validate).toHaveBeenLastCalledWith("ap-south", expect.any(Object))
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("forwards autofill text change events on PickerCommittedFormProxy when single, enabled, and editable, and guards blocked states", async () => {
    const capturedOnChanges: Array<
      ((event: ChangeEvent<HTMLInputElement>) => void) | undefined
    > = []

    vi.resetModules()
    vi.doMock("@/components/ui/input", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/components/ui/input")>()
      return {
        ...actual,
        Input: (props: React.ComponentProps<typeof actual.Input>) => {
          capturedOnChanges.push(props.onChange)
          return actual.Input(props)
        },
      }
    })

    try {
      const {
        PickerCommittedFormProxy: IsolatedProxy,
        PickerFieldBoundary: IsolatedBoundary,
      } = await import("@/components/ui/picker-form-field")

      const makeChangeEvent = (
        value: string,
        opts?: { defaultPrevented?: boolean; nativeDefaultPrevented?: boolean },
      ) =>
        ({
          currentTarget: { value },
          defaultPrevented: opts?.defaultPrevented ?? false,
          nativeEvent: {
            defaultPrevented: opts?.nativeDefaultPrevented ?? false,
          },
        }) as unknown as ChangeEvent<HTMLInputElement>

      // 1. Single, enabled, editable -> invokes onAutofill with autofilled text and event
      const onAutofill = vi.fn()
      capturedOnChanges.length = 0
      renderToString(
        <IsolatedProxy
          name="country"
          autoComplete="country-name"
          values={["us"]}
          onAutofill={onAutofill}
        />,
      )
      expect(capturedOnChanges).toHaveLength(1)
      const okEvent = makeChangeEvent("France")
      capturedOnChanges[0]?.(okEvent)
      expect(onAutofill).toHaveBeenCalledTimes(1)
      expect(onAutofill).toHaveBeenCalledWith("France", okEvent)

      // Prevented native or synthetic change event is ignored
      capturedOnChanges[0]?.(
        makeChangeEvent("Germany", { nativeDefaultPrevented: true }),
      )
      capturedOnChanges[0]?.(
        makeChangeEvent("Spain", { defaultPrevented: true }),
      )
      expect(onAutofill).toHaveBeenCalledTimes(1)

      // 2. multiple=true ignores autofill
      capturedOnChanges.length = 0
      renderToString(
        <IsolatedProxy
          name="countries"
          multiple
          values={["us"]}
          onAutofill={onAutofill}
        />,
      )
      capturedOnChanges[0]?.(makeChangeEvent("France"))
      expect(onAutofill).toHaveBeenCalledTimes(1)

      // 3. readOnly=true ignores autofill
      capturedOnChanges.length = 0
      renderToString(
        <IsolatedProxy
          name="country"
          readOnly
          values={["us"]}
          onAutofill={onAutofill}
        />,
      )
      capturedOnChanges[0]?.(makeChangeEvent("France"))
      expect(onAutofill).toHaveBeenCalledTimes(1)

      // 4. disabled=true ignores autofill
      capturedOnChanges.length = 0
      renderToString(
        <IsolatedProxy
          name="country"
          disabled
          values={["us"]}
          onAutofill={onAutofill}
        />,
      )
      capturedOnChanges[0]?.(makeChangeEvent("France"))
      expect(onAutofill).toHaveBeenCalledTimes(1)

      // 5. Enclosing Field.Root disabled ignores autofill
      capturedOnChanges.length = 0
      renderToString(
        <Field.Root name="country" disabled>
          <IsolatedBoundary active={true} value="us">
            <IsolatedProxy values={["us"]} onAutofill={onAutofill} />
          </IsolatedBoundary>
        </Field.Root>,
      )
      capturedOnChanges[0]?.(makeChangeEvent("France"))
      expect(onAutofill).toHaveBeenCalledTimes(1)
    } finally {
      vi.doUnmock("@/components/ui/input")
      vi.resetModules()
    }
  })
})
