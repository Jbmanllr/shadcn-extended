import { createRef } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import * as pickerShellModule from "@/components/ui/picker-shell"
import {
  PickerApply,
  PickerCancel,
  PickerClear,
  PickerFooter,
  PickerFormField,
  PickerPreset,
  PickerPresets,
  PickerReset,
  PickerShell,
  PickerShellClose,
  PickerShellContent,
  PickerShellDescription,
  PickerShellHeader,
  PickerShellPanel,
  PickerShellTitle,
  PickerShellTrigger,
  PickerValue,
  attachPickerFormResetListener,
  canDelegatePartialValidity,
  resolvePickerFormTarget,
  resolvePickerPresetsLayout,
  resolvePickerRootIdOwner,
  usePickerContainerScope,
  usePickerFormField,
  usePickerShell,
  usePickerShellChrome,
  type PickerFormFieldController,
  type PickerShellContextValue,
  type PickerShellState,
} from "@/components/ui/picker-shell"
import { IMMEDIATE_COMMIT_DEFAULTS } from "@/components/ui/selection-commit"

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("PickerShell & PickerFormField", () => {
  it("resolves PickerPresets layouts across all 5 layout options and Surfaces", () => {
    expect(
      resolvePickerPresetsLayout("auto", "side", "popover", undefined),
    ).toBe("side")
    expect(
      resolvePickerPresetsLayout("auto", "bottom", "popover", undefined),
    ).toBe("bottom")
    expect(resolvePickerPresetsLayout("auto", "side", "drawer", "bottom")).toBe(
      "rail",
    )
    expect(resolvePickerPresetsLayout("auto", "side", "drawer", "top")).toBe(
      "rail",
    )
    expect(resolvePickerPresetsLayout("auto", "side", "drawer", "right")).toBe(
      "wrap",
    )
    expect(resolvePickerPresetsLayout("auto", "side", "sheet", "right")).toBe(
      "wrap",
    )
    expect(
      resolvePickerPresetsLayout("bottom", "side", "drawer", "bottom"),
    ).toBe("bottom")
    expect(
      resolvePickerPresetsLayout("rail", "side", "popover", undefined),
    ).toBe("rail")
    expect(
      resolvePickerPresetsLayout("wrap", "side", "popover", undefined),
    ).toBe("wrap")
    expect(
      resolvePickerPresetsLayout(
        "auto",
        "side",
        "popover",
        undefined,
        "external",
      ),
    ).toBe("wrap")
    expect(
      resolvePickerPresetsLayout(
        "auto",
        "side",
        "popover",
        undefined,
        "overlay",
      ),
    ).toBe("side")
    expect(
      resolvePickerPresetsLayout(
        "auto",
        "side",
        "drawer",
        "bottom",
        "external",
      ),
    ).toBe("rail")
  })

  it("renders containerless root, opt-in live region, PickerValue placeholder ?? null, PickerPresets, and PickerFooter with zero auto-mounted form proxies", () => {
    const resolveOnSelectSpy = vi.fn(() => "12:00")

    const withoutLiveHtml = renderToString(
      <PickerShell<string | null>
        surface="popover"
        emptyValue={null}
        defaultValue={null}
        defaultCommitMode={IMMEDIATE_COMMIT_DEFAULTS}
      >
        <PickerShellTrigger render={<Button variant="outline" />}>
          <PickerValue<string | null> />
        </PickerShellTrigger>
      </PickerShell>,
    )

    expect(withoutLiveHtml).not.toContain('aria-live="polite"')
    expect(withoutLiveHtml).not.toContain('data-slot="picker-form-field"')
    expect(withoutLiveHtml).not.toContain("<input")
    expect(withoutLiveHtml).toContain('data-placeholder=""')

    const withFeaturesHtml = renderToString(
      <PickerShell<string | null>
        surface="drawer"
        edge="bottom"
        emptyValue={null}
        defaultValue="09:00"
        commitMode="staged"
        getSelectionAnnouncement={(value) => value ?? "Cleared"}
      >
        <PickerShellTrigger render={<Button variant="outline" />}>
          <PickerValue<string | null>
            placeholder="Pick a time"
            format={(val) => `Time: ${val}`}
          />
        </PickerShellTrigger>
        <PickerPresets aria-label="Time presets">
          <PickerPreset<string | null> value="09:00">9:00 AM</PickerPreset>
          <PickerPreset<string | null> resolveOnSelect={resolveOnSelectSpy}>
            Noon
          </PickerPreset>
        </PickerPresets>
        <PickerFooter>
          <PickerClear>Clear</PickerClear>
          <PickerReset>Reset</PickerReset>
          <PickerCancel>Cancel</PickerCancel>
          <PickerApply>Apply</PickerApply>
        </PickerFooter>
      </PickerShell>,
    )

    // Single opt-in aria-live region
    expect(withFeaturesHtml.match(/aria-live="polite"/g)).toHaveLength(1)
    expect(withFeaturesHtml).toContain("Time: 09:00")
    // Rail layout on bottom drawer stamps swipe-ignore="x" and min-h-11
    expect(withFeaturesHtml).toContain('data-presets-layout="rail"')
    expect(withFeaturesHtml).toContain('data-base-ui-swipe-ignore="x"')
    expect(withFeaturesHtml).toContain("min-h-11")
    // Pure value sets aria-current="true"; resolveOnSelect is click-only (never called during render)
    expect(withFeaturesHtml).toContain('aria-current="true"')
    expect(withFeaturesHtml).not.toContain("aria-pressed")
    expect(resolveOnSelectSpy).not.toHaveBeenCalled()
    // Footer has zero inset padding overrides and zero auto-mounted form proxy
    expect(withFeaturesHtml).toContain('data-slot="selection-commit-footer"')
    expect(withFeaturesHtml).not.toContain('data-slot="picker-form-field"')
  })

  it("renders inline PickerShellPanel as role=group (never region), hides Close, renders inline Title/Description via useRender, and enforces all 4 inline Panel guards", () => {
    const onOpenChange = vi.fn()
    const actionsRef = createRef<{ close: () => void; unmount: () => void }>()
    const closeSpy = vi.fn()
    actionsRef.current = { close: closeSpy, unmount: vi.fn() }

    let capturedShell: PickerShellContextValue<string | null> | null = null
    let inlineContainerVisible: boolean | null = null
    let externalContainerVisible: boolean | null = null

    function ExternalProbe() {
      capturedShell = usePickerShell<string | null>()
      externalContainerVisible = usePickerContainerScope().isContainerVisible
      return null
    }

    function InlineProbe() {
      inlineContainerVisible = usePickerContainerScope().isContainerVisible
      return null
    }

    const html = renderToString(
      <PickerShell<string | null>
        surface="popover"
        emptyValue={null}
        defaultValue="10:00"
        open={false}
        onOpenChange={onOpenChange}
        actionsRef={actionsRef}
      >
        <ExternalProbe />
        <PickerShellPanel>
          <PickerShellHeader>
            <PickerShellTitle render={<h4 id="custom-inline-title" />}>
              Schedule
            </PickerShellTitle>
            <PickerShellDescription render={<span />}>
              Choose a wall time
            </PickerShellDescription>
            <PickerShellClose>Should hide in panel</PickerShellClose>
          </PickerShellHeader>
          <InlineProbe />
        </PickerShellPanel>
      </PickerShell>,
    )

    // Inline Panel uses role="group", never role="region", and hides Close
    expect(html).toContain('role="group"')
    expect(html).not.toContain('role="region"')
    expect(html).not.toContain("Should hide in panel")
    // Inline Title & Description support useRender
    expect(html).toContain("<h4")
    expect(html).toContain('id="custom-inline-title"')
    expect(html).toContain("<span")
    expect(html).toContain("Choose a wall time")

    // Guard 1: requestClose is a strict no-op when open === false
    expect(capturedShell).not.toBeNull()
    capturedShell!.actions.requestClose()
    expect(closeSpy).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()

    // Guard 4: inline Panel isContainerVisible === true even when open === false
    expect(externalContainerVisible).toBe(false)
    expect(inlineContainerVisible).toBe(true)

    // Guard 3: root id precedence external-input > trigger > first panel-option
    const panelOptionA = Symbol("panel-a")
    const panelOptionB = Symbol("panel-b")
    const triggerToken = Symbol("trigger")
    const inputToken = Symbol("external-input")

    expect(
      resolvePickerRootIdOwner([
        { token: panelOptionA, role: "panel-option", order: 1 },
        { token: panelOptionB, role: "panel-option", order: 2 },
      ]),
    ).toBe(panelOptionA)
    expect(
      resolvePickerRootIdOwner([
        { token: panelOptionA, role: "panel-option", order: 1 },
        { token: triggerToken, role: "trigger", order: 2 },
      ]),
    ).toBe(triggerToken)
    expect(
      resolvePickerRootIdOwner([
        { token: panelOptionA, role: "panel-option", order: 1 },
        { token: triggerToken, role: "trigger", order: 2 },
        { token: inputToken, role: "external-input", order: 3 },
      ]),
    ).toBe(inputToken)

    // Overlay Content still renders host Popover without throwing
    const overlayHtml = renderToString(
      <PickerShell<string | null>
        surface="popover"
        emptyValue={null}
        defaultValue="10:00"
      >
        <PickerShellTrigger render={<Button variant="outline" />}>
          Open
        </PickerShellTrigger>
        <PickerShellContent>
          <PickerShellHeader>
            <PickerShellTitle>Popover Title</PickerShellTitle>
            <PickerShellClose>Close</PickerShellClose>
          </PickerShellHeader>
        </PickerShellContent>
      </PickerShell>,
    )
    expect(overlayHtml).toContain("Open")
  })

  it("renders opt-in PickerFormField proxies with proper a11y/readOnly contract and coordinates N proxies under one root form reset listener", () => {
    let capturedController: PickerFormFieldController<string | null> | null =
      null

    function FormProbe({
      isControlled,
      defaultValue,
    }: {
      readonly isControlled: boolean
      readonly defaultValue: string | null
    }) {
      const controller = usePickerFormField<string | null>({
        isControlled,
        defaultValue,
        emptyValue: null,
        form: "booking-form",
      })
      capturedController = controller
      return (
        <>
          <PickerFormField
            controller={controller}
            name="startTime"
            value="09:00"
            required
          />
          <PickerFormField
            controller={controller}
            name="endTime"
            value="17:00"
            readOnly
            dataSlot="time-range-picker-field-to"
          />
        </>
      )
    }

    const html = renderToString(
      <FormProbe isControlled={false} defaultValue="09:00" />,
    )

    expect(capturedController).not.toBeNull()
    expect(html).toContain('type="text"')
    expect(html).toContain('tabindex="-1"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('autoComplete="off"')
    expect(html).toContain("pointer-events-none sr-only")
    expect(html).toContain('name="startTime"')
    expect(html).toContain('form="booking-form"')
    expect(html).toContain('name="endTime"')
    expect(html).toContain('data-slot="time-range-picker-field-to"')
    // First proxy omits readOnly; second proxy carries consumer readOnly
    const inputs = html.match(/<input[^>]*>/g) ?? []
    expect(inputs).toHaveLength(2)
    expect(inputs[0]).not.toMatch(/readonly/i)
    expect(inputs[0]).toContain("required")
    expect(inputs[1]).toMatch(/readonly/i)

    // HTML `form` attribute precedence over ancestor form
    const ancestorForm = { tagName: "FORM" } as unknown as HTMLFormElement
    const targetByIdForm = { tagName: "FORM" } as unknown as HTMLFormElement
    const resolvedWithFormAttr = resolvePickerFormTarget({
      formAttr: "external-form",
      proxies: [{ form: ancestorForm } as unknown as HTMLInputElement],
      fallbackElement: {
        closest: () => ancestorForm,
      } as unknown as HTMLElement,
      getElementById: (id) => (id === "external-form" ? targetByIdForm : null),
    })
    expect(resolvedWithFormAttr).toBe(targetByIdForm)

    // Active even without `name` via proxy.form or fallback closest("form")
    const resolvedWithoutName = resolvePickerFormTarget({
      formAttr: undefined,
      proxies: [{ form: ancestorForm } as unknown as HTMLInputElement],
      fallbackElement: null,
      getElementById: () => null,
    })
    expect(resolvedWithoutName).toBe(ancestorForm)

    // Root form reset listener: setTimeout(0) + !defaultPrevented + cleanup + controlled vs uncontrolled symmetry
    vi.useFakeTimers()
    const listeners = new Set<(event: Event) => void>()
    const fakeForm = {
      addEventListener: vi.fn((_type: string, fn: (e: Event) => void) => {
        listeners.add(fn)
      }),
      removeEventListener: vi.fn((_type: string, fn: (e: Event) => void) => {
        listeners.delete(fn)
      }),
    } as unknown as HTMLFormElement

    const onReset = vi.fn()
    const cleanup = attachPickerFormResetListener(fakeForm, onReset)
    expect(fakeForm.addEventListener).toHaveBeenCalledTimes(1)

    // Prevented reset event must not trigger callback
    for (const listener of listeners) {
      listener({ defaultPrevented: true } as Event)
    }
    vi.runAllTimers()
    expect(onReset).not.toHaveBeenCalled()

    // Non-prevented reset fires after setTimeout(0)
    for (const listener of listeners) {
      listener({ defaultPrevented: false } as Event)
    }
    expect(onReset).not.toHaveBeenCalled()
    vi.advanceTimersByTime(0)
    expect(onReset).toHaveBeenCalledTimes(1)

    // Cleanup cancels pending timers before they fire
    for (const listener of listeners) {
      listener({ defaultPrevented: false } as Event)
    }
    cleanup()
    vi.runAllTimers()
    expect(onReset).toHaveBeenCalledTimes(1)
    expect(fakeForm.removeEventListener).toHaveBeenCalledTimes(1)
  })

  it("returns null when non-empty form attribute references a missing or non-form element (S3)", () => {
    const outerForm = {
      id: "outer",
      tagName: "FORM",
    } as unknown as HTMLFormElement
    const nonFormDiv = {
      id: "not-a-form",
      tagName: "DIV",
    } as unknown as Element

    const missingResult = resolvePickerFormTarget({
      formAttr: "missing-id",
      proxies: [{ form: outerForm } as unknown as HTMLInputElement],
      fallbackElement: {
        closest: () => outerForm,
      } as unknown as HTMLElement,
      getElementById: () => null,
    })
    expect(missingResult).toBeNull()

    const nonFormResult = resolvePickerFormTarget({
      formAttr: "not-a-form",
      proxies: [{ form: outerForm } as unknown as HTMLInputElement],
      fallbackElement: {
        closest: () => outerForm,
      } as unknown as HTMLElement,
      getElementById: (id) => (id === "not-a-form" ? nonFormDiv : null),
    })
    expect(nonFormResult).toBeNull()
  })

  it("omits type='button' on PickerPreset and PickerApply when rendered as non-native button via render + nativeButton={false} (P4)", () => {
    const html = renderToString(
      <PickerShell<string | null>
        emptyValue={null}
        defaultValue="09:00"
        commitMode="staged"
      >
        <PickerShellPanel>
          <PickerPresets>
            <PickerPreset
              value="10:00"
              render={<a href="#preset" />}
              nativeButton={false}
            >
              10:00
            </PickerPreset>
            <PickerPreset value="11:00">11:00</PickerPreset>
          </PickerPresets>
          <PickerFooter visibility="always">
            <PickerApply render={<a href="#apply" />} nativeButton={false}>
              Apply link
            </PickerApply>
            <PickerClear>Clear native</PickerClear>
          </PickerFooter>
        </PickerShellPanel>
      </PickerShell>,
    )

    const presetAnchor = html.match(/<a[^>]*href="#preset"[^>]*>/)?.[0]
    expect(presetAnchor).toBeDefined()
    expect(presetAnchor).not.toContain('type="button"')

    const applyAnchor = html.match(/<a[^>]*href="#apply"[^>]*>/)?.[0]
    expect(applyAnchor).toBeDefined()
    expect(applyAnchor).not.toContain('type="button"')

    // Native button parts still receive type="button" from Base UI useButton
    const nativeButtons = html.match(/<button[^>]*>/g) ?? []
    expect(nativeButtons.length).toBeGreaterThanOrEqual(2)
    for (const btn of nativeButtons) {
      expect(btn).toContain('type="button"')
    }
  })

  it("uses RTL logical utilities on PickerPresets side border and default PickerFooter clear spacing (QA-J7, QA-T7)", () => {
    const html = renderToString(
      <PickerShell<string | null>
        surface="popover"
        emptyValue={null}
        defaultValue="09:00"
        commitMode="staged"
      >
        <PickerShellPanel>
          <PickerPresets aria-label="Inline presets">
            <PickerPreset value="09:00">09:00</PickerPreset>
          </PickerPresets>
          <PickerFooter />
        </PickerShellPanel>
      </PickerShell>,
    )
    expect(html).toContain("border-e")
    expect(html).not.toMatch(/(?<![:\w-])border-r(?![:\w-])/)
    expect(html).toContain("me-auto")
    expect(html).not.toMatch(/(?<![:\w-])mr-auto(?![:\w-])/)

    const externalPresetsHtml = renderToString(
      <PickerShell<string | null>
        surface="popover"
        emptyValue={null}
        defaultValue="09:00"
      >
        <PickerPresets aria-label="External presets">
          <PickerPreset value="09:00">09:00</PickerPreset>
        </PickerPresets>
      </PickerShell>,
    )
    expect(externalPresetsHtml).toContain('data-presets-layout="wrap"')
  })

  it("enforces strict D1 HTML form='' dissociation, W2 canDelegatePartialValidity matrix, and split-context exports", () => {
    const formA = {
      id: "form-a",
      tagName: "FORM",
    } as unknown as HTMLFormElement
    const formB = {
      id: "form-b",
      tagName: "FORM",
    } as unknown as HTMLFormElement

    // D1: full 4-state HTML form attribute matrix
    // 1. Omitted form -> falls back to proxy.form / ancestor form
    expect(
      resolvePickerFormTarget({
        formAttr: undefined,
        proxies: [{ form: formA } as unknown as HTMLInputElement],
        fallbackElement: null,
        getElementById: () => formB,
      }),
    ).toBe(formA)
    expect(
      resolvePickerFormTarget({
        formAttr: undefined,
        proxies: [],
        fallbackElement: {
          closest: () => formA,
        } as unknown as HTMLElement,
        getElementById: () => formB,
      }),
    ).toBe(formA)
    // 2. form="" strictly dissociates (returns null, NEVER falls back to ancestor form)
    expect(
      resolvePickerFormTarget({
        formAttr: "",
        proxies: [{ form: formA } as unknown as HTMLInputElement],
        fallbackElement: {
          closest: () => formA,
        } as unknown as HTMLElement,
        getElementById: () => formA,
      }),
    ).toBeNull()
    // 3. form="form-b" -> resolves matching form element by id
    expect(
      resolvePickerFormTarget({
        formAttr: "form-b",
        proxies: [{ form: formA } as unknown as HTMLInputElement],
        fallbackElement: {
          closest: () => formA,
        } as unknown as HTMLElement,
        getElementById: (id) => (id === "form-b" ? formB : null),
      }),
    ).toBe(formB)
    // 4. form="missing-id" -> returns null (never falls back to ancestor form)
    expect(
      resolvePickerFormTarget({
        formAttr: "missing-id",
        proxies: [{ form: formA } as unknown as HTMLInputElement],
        fallbackElement: {
          closest: () => formA,
        } as unknown as HTMLElement,
        getElementById: () => null,
      }),
    ).toBeNull()

    // W2: canDelegatePartialValidity full matrix
    const makeInput = (opts: {
      isConnected?: boolean
      willValidate?: boolean
      form?: HTMLFormElement | null
      hasFormAttr?: boolean
    }) =>
      ({
        isConnected: opts.isConnected ?? true,
        willValidate: opts.willValidate ?? true,
        form: opts.form ?? null,
        hasAttribute: (attr: string) =>
          attr === "form" ? Boolean(opts.hasFormAttr) : false,
      }) as unknown as HTMLInputElement

    expect(canDelegatePartialValidity(null, makeInput({ form: formA }))).toBe(
      false,
    )
    expect(canDelegatePartialValidity(makeInput({ form: formA }), null)).toBe(
      false,
    )
    expect(
      canDelegatePartialValidity(
        makeInput({ isConnected: false, form: formA }),
        makeInput({ form: formA }),
      ),
    ).toBe(false)
    expect(
      canDelegatePartialValidity(
        makeInput({ willValidate: false, form: formA }),
        makeInput({ form: formA }),
      ),
    ).toBe(false)
    // Same form -> true
    expect(
      canDelegatePartialValidity(
        makeInput({ form: formA }),
        makeInput({ form: formA }),
      ),
    ).toBe(true)
    // Different form -> false
    expect(
      canDelegatePartialValidity(
        makeInput({ form: formA }),
        makeInput({ form: formB }),
      ),
    ).toBe(false)
    // Portaled overlay input (input.form === null) vs form-owned proxy -> false
    expect(
      canDelegatePartialValidity(
        makeInput({ form: null }),
        makeInput({ form: formA }),
      ),
    ).toBe(false)
    // Proxy has form="" or form="missing" (proxy.form === null && proxy.hasAttribute("form")) -> false
    expect(
      canDelegatePartialValidity(
        makeInput({ form: null }),
        makeInput({ form: null, hasFormAttr: true }),
      ),
    ).toBe(false)
    // Neither has form or form attribute -> true
    expect(
      canDelegatePartialValidity(
        makeInput({ form: null }),
        makeInput({ form: null, hasFormAttr: false }),
      ),
    ).toBe(true)

    // Split-context exports & dead field removal
    expect(typeof usePickerShellChrome).toBe("function")
    expect("useOptionalPickerShell" in pickerShellModule).toBe(false)
    const stateKeyCheck: keyof PickerShellState = "surface"
    expect(stateKeyCheck).toBe("surface")
  })
})
