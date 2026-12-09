import { mergeProps } from "@base-ui/react/merge-props"
import type { ComponentProps, ReactNode } from "react"
import { renderToString } from "react-dom/server"
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import type { SelectionCommitContextValue } from "@/components/ui/selection-commit"
import type { SysthemeSelectContextValue } from "@/components/ui/systheme-select"

type FieldModule = typeof import("@base-ui/react/field")
type ResponsiveProviderModule =
  typeof import("@/components/ui/responsive-provider")
type SelectionCommitModule = typeof import("@/components/ui/selection-commit")
type SysthemeSelectModule = typeof import("@/components/ui/systheme-select")

let Field: FieldModule["Field"]
let ResponsiveProvider: ResponsiveProviderModule["ResponsiveProvider"]
let useSelectionCommitContext: SelectionCommitModule["useSelectionCommitContext"]
let SysthemeSelect: SysthemeSelectModule["SysthemeSelect"]
let SysthemeSelectApply: SysthemeSelectModule["SysthemeSelectApply"]
let SysthemeSelectCancel: SysthemeSelectModule["SysthemeSelectCancel"]
let SysthemeSelectClear: SysthemeSelectModule["SysthemeSelectClear"]
let SysthemeSelectContent: SysthemeSelectModule["SysthemeSelectContent"]
let SysthemeSelectFooter: SysthemeSelectModule["SysthemeSelectFooter"]
let SysthemeSelectItem: SysthemeSelectModule["SysthemeSelectItem"]
let SysthemeSelectReset: SysthemeSelectModule["SysthemeSelectReset"]
let SysthemeSelectTrigger: SysthemeSelectModule["SysthemeSelectTrigger"]
let SysthemeSelectValue: SysthemeSelectModule["SysthemeSelectValue"]
let buildSelectItemsIndex: SysthemeSelectModule["buildSelectItemsIndex"]
let resolveSelectValueLabel: SysthemeSelectModule["resolveSelectValueLabel"]
let useSysthemeSelect: SysthemeSelectModule["useSysthemeSelect"]

const selectHostCapture = {
  onValueChange: null as
    ((value: unknown, details?: { cancel?: () => void }) => void) | null,
  lastTriggerProps: null as Record<string, unknown> | null,
  inlineAdaptedDrawer: false,
  lastActiveOptionStore: null as {
    getActiveId: () => string | null
    setActiveId: (id: string | null) => void
  } | null,
  fieldBridgeOverride: null as Record<string, unknown> | null,
  lastCommittedProxyProps: null as Record<string, unknown> | null,
}

beforeAll(async () => {
  vi.resetModules()

  vi.doMock("@/components/ui/picker-form-field", async (importOriginal) => {
    const actual =
      await importOriginal<typeof import("@/components/ui/picker-form-field")>()
    return {
      ...actual,
      PickerFieldBoundary(
        props: ComponentProps<typeof actual.PickerFieldBoundary>,
      ) {
        const override = selectHostCapture.fieldBridgeOverride
        if (
          override !== null &&
          props.active &&
          typeof props.children === "function"
        ) {
          const renderChild = props.children
          return actual.PickerFieldBoundary({
            ...props,
            children: (ctx) =>
              renderChild({
                ...ctx,
                ...override,
              } as typeof ctx),
          })
        }
        return actual.PickerFieldBoundary(props)
      },
      PickerCommittedFormProxy(
        props: ComponentProps<typeof actual.PickerCommittedFormProxy>,
      ) {
        selectHostCapture.lastCommittedProxyProps = props as unknown as Record<
          string,
          unknown
        >
        return actual.PickerCommittedFormProxy(props)
      },
    }
  })

  vi.doMock("@/lib/picker-roving-navigation", async (importOriginal) => {
    const actual =
      await importOriginal<typeof import("@/lib/picker-roving-navigation")>()
    return {
      ...actual,
      createActiveOptionStore() {
        const store = actual.createActiveOptionStore()
        selectHostCapture.lastActiveOptionStore = store
        return store
      },
    }
  })

  vi.doMock("@/components/ui/select", async (importOriginal) => {
    const actual =
      await importOriginal<typeof import("@/components/ui/select")>()
    return {
      ...actual,
      Select(props: ComponentProps<typeof actual.Select>) {
        selectHostCapture.onValueChange = (props.onValueChange ?? null) as
          ((value: unknown, details?: { cancel?: () => void }) => void) | null
        return actual.Select(props)
      },
      SelectTrigger(props: ComponentProps<typeof actual.SelectTrigger>) {
        selectHostCapture.lastTriggerProps = props as Record<string, unknown>
        return actual.SelectTrigger(props)
      },
    }
  })

  vi.doMock("@/components/ui/responsive-overlay", async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/components/ui/responsive-overlay")
      >()
    return {
      ...actual,
      ResponsiveDrawerContentShell(
        props: ComponentProps<typeof actual.ResponsiveDrawerContentShell>,
      ) {
        if (selectHostCapture.inlineAdaptedDrawer) {
          return (
            <div data-test-inline-drawer="">{props.children as ReactNode}</div>
          )
        }
        return actual.ResponsiveDrawerContentShell(props)
      },
    }
  })

  const [fieldMod, responsiveProviderMod, selectionCommitMod, selectMod] =
    await Promise.all([
      import("@base-ui/react/field"),
      import("@/components/ui/responsive-provider"),
      import("@/components/ui/selection-commit"),
      import("@/components/ui/systheme-select"),
    ])

  ;({ Field } = fieldMod)
  ;({ ResponsiveProvider } = responsiveProviderMod)
  ;({ useSelectionCommitContext } = selectionCommitMod)
  ;({
    SysthemeSelect,
    SysthemeSelectApply,
    SysthemeSelectCancel,
    SysthemeSelectClear,
    SysthemeSelectContent,
    SysthemeSelectFooter,
    SysthemeSelectItem,
    SysthemeSelectReset,
    SysthemeSelectTrigger,
    SysthemeSelectValue,
    buildSelectItemsIndex,
    resolveSelectValueLabel,
    useSysthemeSelect,
  } = selectMod)
})

afterAll(() => {
  vi.doUnmock("@/components/ui/picker-form-field")
  vi.doUnmock("@/lib/picker-roving-navigation")
  vi.doUnmock("@/components/ui/select")
  vi.doUnmock("@/components/ui/responsive-overlay")
  vi.resetModules()
})

describe("SysthemeSelect hardening regressions", () => {
  beforeEach(() => {
    selectHostCapture.onValueChange = null
    selectHostCapture.lastTriggerProps = null
    selectHostCapture.inlineAdaptedDrawer = false
    selectHostCapture.lastActiveOptionStore = null
    selectHostCapture.fieldBridgeOverride = null
    selectHostCapture.lastCommittedProxyProps = null
  })

  it("does not emit imperative-action close from native single Select handleNativeValueChange while keeping adapted closeOnImmediateSelect (astra:F2)", () => {
    const onOpenChange = vi.fn()
    const onValueChange = vi.fn()

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeSelect
          responsive={{ base: "select" }}
          open={true}
          onOpenChange={onOpenChange}
          onValueChange={onValueChange}
          items={[
            { value: "apple", label: "Apple" },
            { value: "banana", label: "Banana" },
          ]}
        >
          <SysthemeSelectTrigger aria-label="Fruit">
            <SysthemeSelectValue />
          </SysthemeSelectTrigger>
        </SysthemeSelect>
      </ResponsiveProvider>,
    )

    expect(selectHostCapture.onValueChange).toBeTypeOf("function")
    selectHostCapture.onValueChange!("apple")

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith("apple")
    expect(onOpenChange).not.toHaveBeenCalled()

    // Adapted Drawer surface still closes immediately on single-select option pick.
    const adaptedOpenChange = vi.fn()
    const adaptedValueChange = vi.fn()
    let adaptedCtx: SysthemeSelectContextValue<string> | null = null
    function Probe() {
      adaptedCtx = useSysthemeSelect<string>()
      return null
    }
    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeSelect
          responsive={{ base: "drawer" }}
          open={true}
          onOpenChange={adaptedOpenChange}
          onValueChange={adaptedValueChange}
        >
          <Probe />
        </SysthemeSelect>
      </ResponsiveProvider>,
    )

    adaptedCtx!.actions.selectOption("apple")
    expect(adaptedValueChange).toHaveBeenCalledWith("apple")
    expect(adaptedOpenChange).toHaveBeenCalledTimes(1)
    expect(adaptedOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "imperative-action" }),
    )
  })

  it("locks Select footer actions and SelectionCommit capabilities when root disabled, Field disabled, or readOnly while keeping Cancel enabled (astra:F3)", () => {
    for (const mode of ["disabled", "readOnly", "fieldDisabled"] as const) {
      const onValueChange = vi.fn()
      let commitCtx: SelectionCommitContextValue | null = null
      let selectCtx: SysthemeSelectContextValue<string> | null = null

      function Probe() {
        commitCtx = useSelectionCommitContext()
        selectCtx = useSysthemeSelect<string>()
        return null
      }

      const selectTree = (
        <SysthemeSelect
          responsive={{ base: "drawer" }}
          open={true}
          commitMode="staged"
          defaultValue="a"
          resetValue="b"
          disabled={mode === "disabled"}
          readOnly={mode === "readOnly"}
          onValueChange={onValueChange}
        >
          <Probe />
          <SysthemeSelectApply disabled={false}>Apply</SysthemeSelectApply>
          <SysthemeSelectClear disabled={false}>Clear</SysthemeSelectClear>
          <SysthemeSelectReset disabled={false}>Reset</SysthemeSelectReset>
          <SysthemeSelectCancel>Cancel</SysthemeSelectCancel>
        </SysthemeSelect>
      )

      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          {mode === "fieldDisabled" ? (
            <Field.Root disabled>{selectTree}</Field.Root>
          ) : (
            selectTree
          )}
        </ResponsiveProvider>,
      )

      expect(commitCtx!.state.canCommit).toBe(false)
      expect(commitCtx!.state.canClear).toBe(false)
      expect(commitCtx!.state.canReset).toBe(false)
      expect(selectCtx!.state.canClear).toBe(false)
      expect(selectCtx!.state.canReset).toBe(false)

      commitCtx!.actions.select("b")
      commitCtx!.actions.clear()
      commitCtx!.actions.reset()
      expect(commitCtx!.actions.commit()).toBe(false)
      selectCtx!.actions.clear()
      selectCtx!.actions.reset()
      expect(selectCtx!.actions.commit()).toBe(false)
      expect(onValueChange).not.toHaveBeenCalled()

      const applyTag =
        html.match(
          /<button[^>]*data-slot="selection-commit-apply"[^>]*>/,
        )?.[0] ?? ""
      const clearTag =
        html.match(
          /<button[^>]*data-slot="selection-commit-clear"[^>]*>/,
        )?.[0] ?? ""
      const resetTag =
        html.match(
          /<button[^>]*data-slot="selection-commit-reset"[^>]*>/,
        )?.[0] ?? ""
      const cancelTag =
        html.match(
          /<button[^>]*data-slot="selection-commit-cancel"[^>]*>/,
        )?.[0] ?? ""

      expect(applyTag).toMatch(/\sdisabled=""/)
      expect(clearTag).toMatch(/\sdisabled=""/)
      expect(resetTag).toMatch(/\sdisabled=""/)
      expect(cancelTag).not.toMatch(/\sdisabled=""/)
    }
  })

  it("does not erase Base UI Field.Label aria-labelledby on native immediate SelectTrigger via undefined props (astra:F10)", () => {
    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <Field.Root>
          <Field.Label id="country-field-label">Country</Field.Label>
          <SysthemeSelect
            responsive={{ base: "select" }}
            required
            items={[{ value: "us", label: "United States" }]}
          >
            <SysthemeSelectTrigger>
              <SysthemeSelectValue placeholder="Choose country" />
            </SysthemeSelectTrigger>
          </SysthemeSelect>
          <Field.Description id="country-field-desc">
            Select your country
          </Field.Description>
        </Field.Root>
      </ResponsiveProvider>,
    )

    expect(selectHostCapture.lastTriggerProps).not.toBeNull()
    const triggerProps = selectHostCapture.lastTriggerProps!
    expect("aria-labelledby" in triggerProps).toBe(false)
    expect("aria-describedby" in triggerProps).toBe(false)
    expect("aria-invalid" in triggerProps).toBe(false)
    expect("id" in triggerProps).toBe(false)

    // Verify Base UI mergeProps preserves Field defaults when merged with our trigger props.
    const merged = mergeProps(
      {
        id: "base-ui-field-control",
        "aria-labelledby": "country-field-label",
        "aria-describedby": "country-field-desc",
        "aria-invalid": true,
      },
      triggerProps,
    )
    expect(merged["aria-labelledby"]).toBe("country-field-label")
    expect(merged["aria-describedby"]).toBe("country-field-desc")
    expect(merged["aria-invalid"]).toBe(true)
    expect(merged.id).toBe("base-ui-field-control")
    expect(merged["aria-required"]).toBe(true)
  })

  it("preserves single array-valued option formatting and Object.is identity in Select (astra:F24)", () => {
    const tuple: readonly [number, number] = [10, 20]
    const formatted = resolveSelectValueLabel<readonly [number, number]>({
      value: tuple,
      multiple: false,
      itemToStringLabel: ([x, y]) => `${x}x${y}`,
    })
    expect(formatted).toBe("10x20")

    const onValueChange = vi.fn()
    let ctx: SysthemeSelectContextValue<readonly [number, number]> | null = null
    function Probe() {
      ctx = useSysthemeSelect<readonly [number, number]>()
      return null
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeSelect<readonly [number, number]>
          responsive={{ base: "drawer" }}
          open={true}
          onValueChange={onValueChange}
        >
          <Probe />
        </SysthemeSelect>
      </ResponsiveProvider>,
    )

    ctx!.actions.selectOption(tuple)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(Object.is(onValueChange.mock.calls[0]?.[0], tuple)).toBe(true)
  })

  it("uses caller-supplied custom id consistently for DOM id and roving activeOptionStore on adapted SysthemeSelectItem (astra:F25)", () => {
    selectHostCapture.inlineAdaptedDrawer = true
    let capturedItemProps: Record<string, unknown> | undefined

    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeSelect responsive={{ base: "drawer" }} open={true}>
          <SysthemeSelectContent>
            <SysthemeSelectItem
              id="opt-a"
              value="a"
              render={(props) => {
                capturedItemProps = props as Record<string, unknown>
                return <div {...props} />
              }}
            >
              Alpha
            </SysthemeSelectItem>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </ResponsiveProvider>,
    )

    expect(html).toContain('id="opt-a"')
    expect(capturedItemProps?.id).toBe("opt-a")
    expect(selectHostCapture.lastActiveOptionStore).not.toBeNull()

    const onFocus = capturedItemProps?.onFocus as
      ((e: { currentTarget: { id: string } }) => void) | undefined
    expect(onFocus).toBeTypeOf("function")
    onFocus?.({ currentTarget: { id: "opt-a" } })

    expect(selectHostCapture.lastActiveOptionStore!.getActiveId()).toBe("opt-a")
  })

  it("distinguishes -0 from +0 across buildSelectItemsIndex, resolveSelectValueLabel, and adapted multiple selection (astra:F32)", () => {
    selectHostCapture.inlineAdaptedDrawer = true
    const items = [
      { value: -0, label: "Negative Zero" },
      { value: 0, label: "Positive Zero" },
    ] as const

    const itemsIndex = buildSelectItemsIndex(items)
    expect(
      resolveSelectValueLabel({
        value: -0,
        items,
        itemsIndex,
      }),
    ).toBe("Negative Zero")
    expect(
      resolveSelectValueLabel({
        value: 0,
        items,
        itemsIndex,
      }),
    ).toBe("Positive Zero")

    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeSelect<number, true>
          responsive={{ base: "drawer" }}
          multiple
          open={true}
          value={[-0]}
          items={items}
        >
          <SysthemeSelectContent>
            <SysthemeSelectItem id="neg-zero" value={-0}>
              Negative Zero
            </SysthemeSelectItem>
            <SysthemeSelectItem id="pos-zero" value={0}>
              Positive Zero
            </SysthemeSelectItem>
            <SysthemeSelectFooter>
              <SysthemeSelectApply />
            </SysthemeSelectFooter>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </ResponsiveProvider>,
    )

    const negTag = html.match(/<div[^>]*id="neg-zero"[^>]*>/)?.[0] ?? ""
    const posTag = html.match(/<div[^>]*id="pos-zero"[^>]*>/)?.[0] ?? ""
    expect(negTag).toContain('aria-selected="true"')
    expect(posTag).toContain('aria-selected="false"')
  })

  it("bridges Field focus/blur and live fieldState onto adapted and staged SysthemeSelectTrigger while suppressing popup-transition blur (astra:F11)", () => {
    const fieldOnFocus = vi.fn()
    const fieldOnBlur = vi.fn()
    selectHostCapture.fieldBridgeOverride = {
      touched: true,
      dirty: true,
      focused: true,
      valid: true,
      onFocus: fieldOnFocus,
      onBlur: fieldOnBlur,
    }

    let capturedState: Record<string, unknown> | undefined
    let capturedTriggerHandlers: Record<string, unknown> | undefined

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeSelect
          responsive={{ base: "drawer" }}
          defaultValue="us"
          items={[{ value: "us", label: "United States" }]}
        >
          <SysthemeSelectTrigger
            aria-label="Country"
            render={(props, state) => {
              capturedState = state as unknown as Record<string, unknown>
              capturedTriggerHandlers = props as unknown as Record<
                string,
                unknown
              >
              return <button {...props} />
            }}
          >
            <SysthemeSelectValue />
          </SysthemeSelectTrigger>
        </SysthemeSelect>
      </ResponsiveProvider>,
    )

    expect(capturedState).toMatchObject({
      touched: true,
      dirty: true,
      focused: true,
      valid: true,
    })

    const handlers = capturedTriggerHandlers as Record<string, unknown>
    const onFocus = handlers.onFocus as
      ((event: Record<string, unknown>) => void) | undefined
    const onBlur = handlers.onBlur as
      ((event: Record<string, unknown>) => void) | undefined
    expect(onFocus).toBeTypeOf("function")
    expect(onBlur).toBeTypeOf("function")

    onFocus!({ nativeEvent: {} })
    expect(fieldOnFocus).toHaveBeenCalledTimes(1)

    onBlur!({ relatedTarget: null, nativeEvent: {} })
    expect(fieldOnBlur).toHaveBeenCalledTimes(1)
  })

  it("matches browser autofill by serialized value and label on adapted/staged single SysthemeSelect PickerCommittedFormProxy (astra:F12)", () => {
    const onValueChange = vi.fn()
    const items = [
      { value: "US", label: "United States" },
      { value: "FR", label: "France" },
    ] as const

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeSelect
          responsive={{ base: "drawer" }}
          name="country"
          autoComplete="country-name"
          items={items}
          onValueChange={onValueChange}
        >
          <SysthemeSelectTrigger aria-label="Country">
            <SysthemeSelectValue />
          </SysthemeSelectTrigger>
        </SysthemeSelect>
      </ResponsiveProvider>,
    )

    const onAutofill = selectHostCapture.lastCommittedProxyProps?.onAutofill as
      ((nextText: string, event: { nativeEvent: Event }) => void) | undefined
    expect(onAutofill).toBeTypeOf("function")

    // Case-insensitive match by label
    onAutofill!("united states", { nativeEvent: new Event("change") })
    expect(onValueChange).toHaveBeenLastCalledWith("US")

    // Case-insensitive match by serialized value
    onAutofill!("fr", { nativeEvent: new Event("change") })
    expect(onValueChange).toHaveBeenLastCalledWith("FR")
    expect(onValueChange).toHaveBeenCalledTimes(2)

    // Unmatched string is ignored
    onAutofill!("Atlantis", { nativeEvent: new Event("change") })
    expect(onValueChange).toHaveBeenCalledTimes(2)
  })

  it("does not discard Staged Draft on no-op browser autofill matching committed value (#5)", () => {
    const onValueChange = vi.fn()
    let capturedCommit: SelectionCommitContextValue<unknown> | null = null

    function CommitProbe() {
      capturedCommit = useSelectionCommitContext()
      return null
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeSelect
          responsive={{ base: "drawer" }}
          commitMode="staged"
          name="country"
          autoComplete="country-name"
          defaultValue="US"
          items={[
            { value: "US", label: "United States" },
            { value: "FR", label: "France" },
          ]}
          onValueChange={onValueChange}
        >
          <CommitProbe />
          <SysthemeSelectTrigger aria-label="Country">
            <SysthemeSelectValue />
          </SysthemeSelectTrigger>
        </SysthemeSelect>
      </ResponsiveProvider>,
    )

    expect(capturedCommit).not.toBeNull()
    const discardSpy = vi.spyOn(capturedCommit!.actions, "discard")
    const onAutofill = selectHostCapture.lastCommittedProxyProps?.onAutofill as
      ((nextText: string, event: { nativeEvent: Event }) => void) | undefined
    expect(onAutofill).toBeTypeOf("function")

    // No-op autofill matching current committed value must NOT discard Staged Draft or fire onValueChange
    onAutofill!("united states", { nativeEvent: new Event("change") })
    expect(discardSpy).not.toHaveBeenCalled()
    expect(onValueChange).not.toHaveBeenCalled()

    // Autofill matching a different value discards Staged Draft and commits the change
    onAutofill!("france", { nativeEvent: new Event("change") })
    expect(discardSpy).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("FR")
  })
})
