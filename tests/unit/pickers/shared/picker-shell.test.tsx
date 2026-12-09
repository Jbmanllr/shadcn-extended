import { createRef } from "react"
import { Field } from "@base-ui/react/field"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { withMockedPopoverContent } from "../../../setup/popover-content-mock"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PickerFieldIsolation as FormFieldPickerFieldIsolation } from "@/components/ui/picker-form-field"
import * as pickerShellModule from "@/components/ui/picker-shell"
import {
  PickerApply,
  PickerCancel,
  PickerClear,
  PickerFieldIsolation,
  PickerFooter,
  PickerFormField,
  PickerNow,
  PickerPreset,
  PickerPresets,
  PickerReset,
  PickerShell,
  PickerShellClose,
  PickerShellContent,
  PickerShellDescription,
  PickerShellFamilyProvider,
  PickerShellHeader,
  PickerShellPanel,
  PickerShellTitle,
  PickerShellTrigger,
  PickerTriggerButton,
  PickerValue,
  resolveTriggerAriaRequired,
  attachPickerFormResetListener,
  canDelegatePartialValidity,
  isAriaInvalidActive,
  makeSyntheticOpenDetails,
  resolvePickerFormTarget,
  resolvePickerPresetsLayout,
  resolvePickerRootIdOwner,
  usePickerContainerScope,
  usePickerFormField,
  usePickerShell,
  usePickerShellChrome,
  type PickerFormFieldController,
  type PickerShellActionsHandle,
  type PickerShellContextValue,
  type PickerShellOverlayRenderProps,
  type PickerShellState,
} from "@/components/ui/picker-shell"
import { IMMEDIATE_COMMIT_DEFAULTS } from "@/components/ui/selection-commit"
import {
  areOverlayOptionsEqual,
  createTimeViewInitialFocusTarget,
  getTimeViewFocusSelectors,
  useStabilizedOverlayOptions,
  useStabilizedResponsiveInput,
} from "@/lib/picker-overlay-helpers"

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
    // Ownerless inputs (both form === null) have no shared <form> aggregating validity -> false (CODING_STANDARDS §8)
    expect(
      canDelegatePartialValidity(
        makeInput({ form: null }),
        makeInput({ form: null, hasFormAttr: false }),
      ),
    ).toBe(false)

    // Split-context exports & dead field removal
    expect(typeof usePickerShellChrome).toBe("function")
    expect("useOptionalPickerShell" in pickerShellModule).toBe(false)
    expect("usePickerHasOverlayContent" in pickerShellModule).toBe(false)
    expect("preventPendingInputBlurMouseDown" in pickerShellModule).toBe(false)
    const stateKeyCheck: keyof PickerShellState = "surface"
    expect(stateKeyCheck).toBe("surface")
  })

  it("sets gap-0 alongside w-auto p-0 on PickerShellContent and omits px-3 override on adapted PickerPreset", async () => {
    // 1. Adapted PickerPreset keeps WCAG min-h-11 without overriding stock Button px-*
    const presetHtml = renderToString(
      <PickerShell<string | null>
        surface="drawer"
        edge="bottom"
        emptyValue={null}
        defaultValue="09:00"
      >
        <PickerPresets>
          <PickerPreset value="09:00">9 AM</PickerPreset>
        </PickerPresets>
      </PickerShell>,
    )
    const presetBtn = presetHtml.match(
      /<button[^>]*data-slot="picker-preset"[^>]*>/,
    )?.[0]
    expect(presetBtn).toBeDefined()
    expect(presetBtn).toContain("min-h-11")
    expect(presetBtn).not.toMatch(/(?<![:\w-])px-3(?![:\w-])/)

    // 2. PickerShellContent passes gap-0 alongside w-auto p-0 to stock PopoverContent
    const capturedClassNames: Array<string | undefined> = []
    vi.resetModules()
    vi.doMock("@/components/ui/popover", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/components/ui/popover")>()
      return {
        ...actual,
        PopoverContent: (
          props: React.ComponentProps<typeof actual.PopoverContent>,
        ) => {
          if (typeof props.className === "string") {
            capturedClassNames.push(props.className)
          }
          return actual.PopoverContent(props)
        },
      }
    })
    try {
      const {
        PickerShell: IsolatedPickerShell,
        PickerShellContent: IsolatedPickerShellContent,
      } = await import("@/components/ui/picker-shell")
      renderToString(
        <IsolatedPickerShell<string | null>
          surface="popover"
          emptyValue={null}
          defaultValue="09:00"
          defaultOpen
        >
          <IsolatedPickerShellContent>Body</IsolatedPickerShellContent>
        </IsolatedPickerShell>,
      )
      expect(capturedClassNames).toHaveLength(1)
      expect(capturedClassNames[0]).toContain("gap-0")
      expect(capturedClassNames[0]).toContain("p-0")
      expect(capturedClassNames[0]).toContain("w-auto")
    } finally {
      vi.doUnmock("@/components/ui/popover")
      vi.resetModules()
    }
  })

  it("propagates PickerShellFamilyProvider metadata across PickerNow, inline chrome, and commit actions, and checks isAriaInvalidActive", () => {
    expect(isAriaInvalidActive(true)).toBe(true)
    expect(isAriaInvalidActive("true")).toBe(true)
    expect(isAriaInvalidActive("grammar")).toBe(true)
    expect(isAriaInvalidActive("spelling")).toBe(true)
    expect(isAriaInvalidActive(false)).toBe(false)
    expect(isAriaInvalidActive("false")).toBe(false)
    expect(isAriaInvalidActive(undefined)).toBe(false)

    const html = renderToString(
      <PickerShell<string | null>
        surface="drawer"
        edge="bottom"
        commitMode="staged"
        emptyValue={null}
        defaultValue="09:00"
      >
        <PickerShellFamilyProvider
          family={{
            slotPrefix: "demo-picker",
            partAttrName: "data-demo-picker-part",
            labels: {
              now: "Right now",
              apply: "Save",
              clear: "Empty",
              cancel: "Dismiss",
            },
          }}
        >
          <PickerShellPanel>
            <PickerShellHeader>
              <PickerShellTitle>Heading</PickerShellTitle>
              <PickerShellDescription>Helper</PickerShellDescription>
            </PickerShellHeader>
            <PickerNow />
            <PickerNow
              render={<span data-kind="non-button" />}
              nativeButton={false}
            />
            <PickerFooter>
              <PickerCancel />
              <PickerClear />
              <PickerApply />
            </PickerFooter>
          </PickerShellPanel>
        </PickerShellFamilyProvider>
      </PickerShell>,
    )

    expect(html).toContain('data-slot="demo-picker-panel"')
    expect(html).toContain('data-slot="demo-picker-header"')
    expect(html).toContain('data-demo-picker-part="title"')
    expect(html).toContain('data-demo-picker-part="description"')
    const nowBtn = html.match(
      /<button[^>]*data-slot="demo-picker-now"[^>]*>/,
    )?.[0]
    expect(nowBtn).toContain('type="button"')
    expect(nowBtn).toContain("min-h-11")
    expect(nowBtn).not.toMatch(/(?<![:\w-])px-3(?![:\w-])/)
    expect(nowBtn).toContain('data-selection-commit-discard-input=""')
    const spanNow = html.match(/<span[^>]*data-kind="non-button"[^>]*>/)?.[0]
    expect(spanNow).toBeDefined()
    expect(spanNow).not.toContain("type=")
    expect(html).toContain("Right now")
    expect(html).toContain("Save")
    expect(html).toContain("Empty")
    expect(html).toContain("Dismiss")
  })

  it("populates full Base UI PopoverRootChangeEventDetails fields in makeSyntheticOpenDetails with Event fallback", () => {
    const details = makeSyntheticOpenDetails()

    expect(details.reason).toBe("none")
    expect(details.event).toBeInstanceOf(Event)
    expect(details.event.type).toBe("none")
    expect(Object.hasOwn(details, "trigger")).toBe(true)
    expect(details.trigger).toBeUndefined()
    expect(details.isCanceled).toBe(false)
    details.cancel()
    expect(details.isCanceled).toBe(true)
    expect(details.isPropagationAllowed).toBe(false)
    details.allowPropagation()
    expect(details.isPropagationAllowed).toBe(true)
    expect(typeof details.preventUnmountOnClose).toBe("function")
    expect(() => details.preventUnmountOnClose()).not.toThrow()

    vi.stubGlobal("Event", undefined)
    try {
      const fallbackDetails = makeSyntheticOpenDetails()
      expect(fallbackDetails.event).toEqual({ type: "none" })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("preserves Base UI function-form className on PickerTriggerButton and PickerShellContent without cn() silent drop", async () => {
    const triggerStates: Array<{ open: boolean; disabled: boolean }> = []
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const triggerClassName = (state: {
      readonly open: boolean
      readonly disabled: boolean
    }) => {
      triggerStates.push({ open: state.open, disabled: state.disabled })
      return state.disabled ? "tracking-widest" : "tracking-tight"
    }
    const triggerHtml = renderToString(
      <PickerShell<string | null>
        surface="popover"
        emptyValue={null}
        defaultValue="09:00"
        defaultOpen
      >
        <PickerTriggerButton disabled className={triggerClassName}>
          Pick
        </PickerTriggerButton>
      </PickerShell>,
    )
    expect(triggerStates.length).toBeGreaterThan(0)
    expect(triggerStates[0]).toEqual({ open: false, disabled: true })
    expect(triggerHtml).toContain("justify-start")
    expect(triggerHtml).toContain("tabular-nums")
    expect(triggerHtml).toContain("tracking-widest")

    await withMockedPopoverContent(async ({ renderedPopups, capturedRefs }) => {
      const {
        PickerShell: IsolatedShell,
        PickerShellContent: IsolatedContent,
      } = await import("@/components/ui/picker-shell")
      const contentRef = createRef<HTMLDivElement>()
      const elRef = createRef<HTMLElement>()
      renderToString(
        <IsolatedShell<string | null>
          surface="popover"
          emptyValue={null}
          defaultValue="09:00"
          defaultOpen
        >
          <IsolatedContent
            className={(state) =>
              state.open && state.side === "bottom" ? "p-4 popup-fn-open" : ""
            }
          >
            Body
          </IsolatedContent>
          <IsolatedContent
            ref={contentRef}
            render={<section ref={elRef} className="tracking-wide" />}
            className={(state) => (state.open ? "italic" : "")}
          >
            Body
          </IsolatedContent>
          <IsolatedContent
            render={(renderProps, state) => (
              <article {...renderProps} data-align={state.align} />
            )}
            className={(state) => (state.open ? "underline" : "")}
          >
            Body
          </IsolatedContent>
        </IsolatedShell>,
      )
      expect(renderedPopups).toHaveLength(3)
      expect(renderedPopups[0]).toContain("popup-fn-open")
      expect(renderedPopups[0]).toContain("p-4")
      expect(renderedPopups[0]).not.toMatch(/(?:^|[\s"])p-0(?=$|[\s"])/)
      expect(renderedPopups[1]).toContain("<section")
      expect(renderedPopups[1]).toContain("italic")
      expect(renderedPopups[1]).toContain("tracking-wide")

      const capturedSectionRef = capturedRefs[1]
      expect(typeof capturedSectionRef).toBe("function")
      const fakeSection = { tagName: "SECTION" } as unknown as HTMLDivElement
      if (typeof capturedSectionRef === "function") {
        capturedSectionRef(fakeSection)
      }
      expect(elRef.current).toBe(fakeSection)
      expect(contentRef.current).toBe(fakeSection)
      if (typeof capturedSectionRef === "function") {
        capturedSectionRef(null)
      }
      expect(elRef.current).toBeNull()
      expect(contentRef.current).toBeNull()

      expect(renderedPopups[2]).toContain("<article")
      expect(renderedPopups[2]).toContain("underline")
      expect(renderedPopups[2]).toContain('data-align="start"')
    })
  })

  it("stamps data-selection-commit-discard-input after consumer spread in PickerPreset and relies on Base UI useButton default type in PickerNow", () => {
    const overwriteProps = {
      "data-selection-commit-discard-input": "overridden",
    } as Record<string, string>
    const html = renderToString(
      <PickerShell<string | null> emptyValue={null} defaultValue="09:00">
        <PickerShellPanel>
          <PickerPresets>
            <PickerPreset value="10:00" {...overwriteProps}>
              10:00
            </PickerPreset>
          </PickerPresets>
          <PickerNow {...overwriteProps} />
          <PickerNow type="submit">Submit Now</PickerNow>
        </PickerShellPanel>
      </PickerShell>,
    )

    const presetBtn =
      html.match(/<button[^>]*data-slot="picker-preset"[^>]*>/)?.[0] ?? ""
    expect(presetBtn).toContain('data-selection-commit-discard-input=""')
    expect(presetBtn).not.toContain("overridden")

    const nowBtns =
      html.match(/<button[^>]*data-slot="picker-now"[^>]*>/g) ?? []
    expect(nowBtns).toHaveLength(2)
    expect(nowBtns[0]).toContain('type="button"')
    expect(nowBtns[0]).toContain('data-selection-commit-discard-input=""')
    expect(nowBtns[1]).toContain('type="submit"')
  })

  it("gates PickerTriggerButton aria-required to WAI-ARIA allowed roles while stamping data-required and forwarding explicit overrides", () => {
    expect(
      resolveTriggerAriaRequired(true, undefined, undefined),
    ).toBeUndefined()
    expect(
      resolveTriggerAriaRequired(true, "button", undefined),
    ).toBeUndefined()
    expect(resolveTriggerAriaRequired(true, "combobox", undefined)).toBe(true)
    expect(
      resolveTriggerAriaRequired(false, "combobox", undefined),
    ).toBeUndefined()
    expect(resolveTriggerAriaRequired(true, "button", true)).toBe(true)
    expect(resolveTriggerAriaRequired(true, "combobox", false)).toBe(false)

    const html = renderToString(
      <PickerShell<string | null> emptyValue={null} defaultValue={null}>
        <PickerTriggerButton required data-case="default-button">
          Default
        </PickerTriggerButton>
        <PickerTriggerButton required role="combobox" data-case="combobox-role">
          Combo
        </PickerTriggerButton>
        <PickerTriggerButton
          required
          aria-required={true}
          data-case="explicit-override"
        >
          Explicit
        </PickerTriggerButton>
      </PickerShell>,
    )

    const defaultBtn =
      html.match(/<button[^>]*data-case="default-button"[^>]*>/)?.[0] ?? ""
    expect(defaultBtn).toContain('data-required=""')
    expect(defaultBtn).not.toContain("aria-required=")
    expect(defaultBtn).not.toMatch(/\srequired(?:=|[\s/>])/)

    const comboBtn =
      html.match(/<button[^>]*data-case="combobox-role"[^>]*>/)?.[0] ?? ""
    expect(comboBtn).toContain('data-required=""')
    expect(comboBtn).toContain('aria-required="true"')

    const explicitBtn =
      html.match(/<button[^>]*data-case="explicit-override"[^>]*>/)?.[0] ?? ""
    expect(explicitBtn).toContain('data-required=""')
    expect(explicitBtn).toContain('aria-required="true"')
  })

  it("prevents explicit disabled={false} on PickerApply/Clear/Reset/Now from bypassing readOnly, disabled, nowDisabled, or empty locks while keeping PickerCancel enabled (F10)", () => {
    // 1. Read-only family locks Clear, Reset, Apply, Now even with disabled={false}, while Cancel stays enabled
    const readOnlyHtml = renderToString(
      <PickerShell<string | null>
        commitMode="staged"
        emptyValue={null}
        defaultValue="09:00"
        resetValue="10:00"
      >
        <PickerShellFamilyProvider
          family={{
            slotPrefix: "demo",
            readOnly: true,
            disabled: false,
          }}
        >
          <PickerShellPanel>
            <PickerNow disabled={false} data-case="ro-now" />
            <PickerFooter>
              <PickerCancel disabled={false} data-case="ro-cancel" />
              <PickerClear disabled={false} data-case="ro-clear" />
              <PickerReset disabled={false} data-case="ro-reset" />
              <PickerApply disabled={false} data-case="ro-apply" />
            </PickerFooter>
          </PickerShellPanel>
        </PickerShellFamilyProvider>
      </PickerShell>,
    )

    for (const key of ["ro-now", "ro-clear", "ro-reset", "ro-apply"]) {
      const btn =
        readOnlyHtml.match(
          new RegExp(`<button[^>]*data-case="${key}"[^>]*>`),
        )?.[0] ?? ""
      expect(btn, `expected ${key} to stay disabled under readOnly`).toContain(
        'disabled=""',
      )
    }
    const roCancel =
      readOnlyHtml.match(/<button[^>]*data-case="ro-cancel"[^>]*>/)?.[0] ?? ""
    expect(roCancel).not.toContain('disabled=""')

    // 2. Disabled family and nowDisabled lock Clear/Reset/Apply/Now even with disabled={false}
    const disabledHtml = renderToString(
      <PickerShell<string | null>
        commitMode="staged"
        emptyValue={null}
        defaultValue="09:00"
        resetValue="10:00"
      >
        <PickerShellFamilyProvider
          family={{
            slotPrefix: "demo",
            disabled: true,
          }}
        >
          <PickerShellPanel>
            <PickerNow disabled={false} data-case="dis-now" />
            <PickerFooter>
              <PickerClear disabled={false} data-case="dis-clear" />
              <PickerReset disabled={false} data-case="dis-reset" />
              <PickerApply disabled={false} data-case="dis-apply" />
            </PickerFooter>
          </PickerShellPanel>
        </PickerShellFamilyProvider>
      </PickerShell>,
    )
    for (const key of ["dis-now", "dis-clear", "dis-reset", "dis-apply"]) {
      const btn =
        disabledHtml.match(
          new RegExp(`<button[^>]*data-case="${key}"[^>]*>`),
        )?.[0] ?? ""
      expect(btn, `expected ${key} to stay disabled under disabled`).toContain(
        'disabled=""',
      )
    }

    // 3. nowDisabled=true cannot be bypassed by disabled={false}
    const nowLockedHtml = renderToString(
      <PickerShell<string | null> emptyValue={null} defaultValue="09:00">
        <PickerShellFamilyProvider
          family={{
            slotPrefix: "demo",
            nowDisabled: true,
          }}
        >
          <PickerShellPanel>
            <PickerNow disabled={false} data-case="now-locked" />
          </PickerShellPanel>
        </PickerShellFamilyProvider>
      </PickerShell>,
    )
    const nowLockedBtn =
      nowLockedHtml.match(/<button[^>]*data-case="now-locked"[^>]*>/)?.[0] ?? ""
    expect(nowLockedBtn).toContain('disabled=""')

    // 4. Unlocked empty picker disables Clear by default (undefined) while preserving explicit disabled={false} for external-partial callers (e.g. TimeRangePickerClear/Reset)
    const emptyUnlockedHtml = renderToString(
      <PickerShell<string | null>
        commitMode="staged"
        emptyValue={null}
        defaultValue={null}
      >
        <PickerShellFamilyProvider family={{ slotPrefix: "demo" }}>
          <PickerShellPanel>
            <PickerFooter>
              <PickerClear data-case="empty-clear-default" />
              <PickerClear
                disabled={false}
                data-case="empty-clear-explicit-enabled"
              />
            </PickerFooter>
          </PickerShellPanel>
        </PickerShellFamilyProvider>
      </PickerShell>,
    )
    expect(
      emptyUnlockedHtml.match(
        /<button[^>]*data-case="empty-clear-default"[^>]*>/,
      )?.[0],
    ).toContain('disabled=""')
    expect(
      emptyUnlockedHtml.match(
        /<button[^>]*data-case="empty-clear-explicit-enabled"[^>]*>/,
      )?.[0],
    ).not.toContain('disabled=""')

    const populatedUnlockedHtml = renderToString(
      <PickerShell<string | null>
        commitMode="staged"
        emptyValue={null}
        defaultValue="09:00"
      >
        <PickerShellFamilyProvider family={{ slotPrefix: "demo" }}>
          <PickerShellPanel>
            <PickerFooter>
              <PickerClear disabled={false} data-case="pop-clear" />
              <PickerClear disabled={true} data-case="pop-clear-explicit-dis" />
            </PickerFooter>
          </PickerShellPanel>
        </PickerShellFamilyProvider>
      </PickerShell>,
    )
    expect(
      populatedUnlockedHtml.match(
        /<button[^>]*data-case="pop-clear"[^>]*>/,
      )?.[0],
    ).not.toContain('disabled=""')
    expect(
      populatedUnlockedHtml.match(
        /<button[^>]*data-case="pop-clear-explicit-dis"[^>]*>/,
      )?.[0],
    ).toContain('disabled=""')
  })

  it("re-exports PickerFieldIsolation from picker-shell to isolate inner inputs without adding manifest dependencies (neon:F1)", () => {
    expect(PickerFieldIsolation).toBe(FormFieldPickerFieldIsolation)

    const html = renderToString(
      <Field.Root name="meetingTime" disabled>
        <div data-wrapper="time-input">
          <PickerFieldIsolation>
            <Input data-testid="isolated-time-input" />
          </PickerFieldIsolation>
        </div>
      </Field.Root>,
    )
    expect(html).toMatch(/<div data-wrapper="time-input"><input /)
    const tag =
      html.match(/<input[^>]*data-testid="isolated-time-input"[^>]*>/)?.[0] ??
      ""
    expect(tag).not.toContain('name="meetingTime"')
    expect(tag).not.toContain('disabled=""')
  })

  it("forwards enriched overlay seam props (actionsRef, triggerRef, finalFocus, modal, edge) to PickerShell renderOverlay", () => {
    const actionsRef = createRef<PickerShellActionsHandle | null>()
    const triggerRef = createRef<HTMLElement | null>()
    const finalFocusRef = createRef<HTMLElement | null>()
    let capturedOverlay: PickerShellOverlayRenderProps | null = null

    const html = renderToString(
      <PickerShell<string | null>
        surface="drawer"
        edge="bottom"
        modal="trap-focus"
        actionsRef={actionsRef}
        triggerRef={triggerRef}
        finalFocus={finalFocusRef}
        emptyValue={null}
        defaultValue="09:00"
        renderOverlay={(overlayProps) => {
          capturedOverlay = overlayProps
          return <div data-custom-overlay="">{overlayProps.children}</div>
        }}
      >
        <span>Inner body</span>
      </PickerShell>,
    )

    expect(html).toContain('data-custom-overlay=""')
    expect(html).toContain("Inner body")
    expect(capturedOverlay).not.toBeNull()
    expect(capturedOverlay!.actionsRef).toBe(actionsRef)
    expect(capturedOverlay!.triggerRef).toBe(triggerRef)
    expect(capturedOverlay!.finalFocus).toBe(finalFocusRef)
    expect(capturedOverlay!.modal).toBe("trap-focus")
    expect(capturedOverlay!.edge).toBe("bottom")
    expect(typeof capturedOverlay!.onOpenChange).toBe("function")
  })

  it("exposes relocated pure picker focus and stabilization helpers from picker-overlay-helpers", () => {
    expect(getTimeViewFocusSelectors("time-picker", true)[0]).toContain(
      '[data-slot="time-picker-input"]',
    )
    expect(getTimeViewFocusSelectors("time-picker", false)[0]).not.toContain(
      "time-picker-input",
    )

    const target = { id: "slot-0" } as unknown as HTMLElement
    const selectors: string[] = []
    const popup = {
      querySelector: vi.fn((sel: string) => {
        selectors.push(sel)
        return target
      }),
    } as unknown as HTMLDivElement

    const finder = createTimeViewInitialFocusTarget("custom-time")
    expect(finder(null)).toBeNull()
    expect(finder(popup)).toBe(target)
    expect(selectors[0]).toContain('[data-slot="custom-time-input"]')

    const tabTarget = { id: "tab-opt" } as unknown as HTMLElement
    const resolveInTabs = vi.fn(() => tabTarget)
    const tabbedFinder = createTimeViewInitialFocusTarget("custom-range", {
      includeInput: false,
      resolveInTabs,
    })
    expect(tabbedFinder(popup)).toBe(tabTarget)
    expect(resolveInTabs).toHaveBeenCalledWith(
      popup,
      expect.not.stringContaining("custom-range-input"),
    )

    expect(areOverlayOptionsEqual(undefined, undefined)).toBe(true)
    expect(
      areOverlayOptionsEqual(
        { showSwipeHandle: true, snapPoints: [0.5, 1] },
        { showSwipeHandle: true, snapPoints: [0.5, 1] },
      ),
    ).toBe(true)
    expect(
      areOverlayOptionsEqual(
        { showSwipeHandle: true, snapPoints: [0.5, 1] },
        { showSwipeHandle: true, snapPoints: [0.5, 0.9] },
      ),
    ).toBe(false)
    expect(
      areOverlayOptionsEqual(
        { showSwipeHandle: true, disablePointerDismissal: false },
        { disablePointerDismissal: false, showSwipeHandle: true },
      ),
    ).toBe(false)

    let capturedResponsive: unknown = null
    let capturedOptions: unknown = null
    function HelpersProbe() {
      capturedResponsive = useStabilizedResponsiveInput({
        base: "drawer",
        lg: "popover",
      })
      capturedOptions = useStabilizedOverlayOptions({
        showSwipeHandle: true,
        snapPoints: [0.5, 1],
      })
      return null
    }
    renderToString(<HelpersProbe />)
    expect(capturedResponsive).toEqual({ base: "drawer", lg: "popover" })
    expect(Object.isFrozen(capturedResponsive)).toBe(true)
    expect(capturedOptions).toEqual({
      showSwipeHandle: true,
      snapPoints: [0.5, 1],
    })
    expect(Object.isFrozen(capturedOptions)).toBe(true)
  })
})
