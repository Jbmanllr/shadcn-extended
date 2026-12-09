import { mergeProps } from "@base-ui/react/merge-props"
import type {
  ComponentProps,
  MouseEvent as ReactMouseEvent,
  ReactNode,
} from "react"
import { renderToString } from "react-dom/server"
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vitest"

import type { SelectionCommitContextValue } from "@/components/ui/selection-commit"
import type {
  SysthemeComboboxChipsInputProps,
  SysthemeComboboxInputProps,
} from "@/components/ui/systheme-combobox"
import type { SysthemeComboboxContextValue } from "@/components/ui/systheme-combobox-helpers"

type ComboboxPrimitiveModule = typeof import("@base-ui/react/combobox")
type FieldModule = typeof import("@base-ui/react/field")
type ResponsiveProviderModule =
  typeof import("@/components/ui/responsive-provider")
type SelectionCommitModule = typeof import("@/components/ui/selection-commit")
type SheetSurfaceModule = typeof import("@/components/ui/sheet-surface")
type SysthemeComboboxModule = typeof import("@/components/ui/systheme-combobox")
type SysthemeComboboxCoreModule =
  typeof import("@/components/ui/systheme-combobox-core")

let Combobox: ComboboxPrimitiveModule["Combobox"]
let Field: FieldModule["Field"]
let ResponsiveProvider: ResponsiveProviderModule["ResponsiveProvider"]
let useSelectionCommitContext: SelectionCommitModule["useSelectionCommitContext"]
let sheetSurface: SheetSurfaceModule["sheetSurface"]
let SysthemeCombobox: SysthemeComboboxModule["SysthemeCombobox"]
let SysthemeComboboxApply: SysthemeComboboxModule["SysthemeComboboxApply"]
let SysthemeComboboxCancel: SysthemeComboboxModule["SysthemeComboboxCancel"]
let SysthemeComboboxChip: SysthemeComboboxModule["SysthemeComboboxChip"]
let SysthemeComboboxChips: SysthemeComboboxModule["SysthemeComboboxChips"]
let SysthemeComboboxChipsInput: SysthemeComboboxModule["SysthemeComboboxChipsInput"]
let SysthemeComboboxClear: SysthemeComboboxModule["SysthemeComboboxClear"]
let SysthemeComboboxContent: SysthemeComboboxModule["SysthemeComboboxContent"]
let SysthemeComboboxInput: SysthemeComboboxModule["SysthemeComboboxInput"]
let SysthemeComboboxItem: SysthemeComboboxModule["SysthemeComboboxItem"]
let SysthemeComboboxList: SysthemeComboboxModule["SysthemeComboboxList"]
let SysthemeComboboxReset: SysthemeComboboxModule["SysthemeComboboxReset"]
let SysthemeComboboxSearch: SysthemeComboboxModule["SysthemeComboboxSearch"]
let SysthemeComboboxTrigger: SysthemeComboboxModule["SysthemeComboboxTrigger"]
let SysthemeComboboxValue: SysthemeComboboxModule["SysthemeComboboxValue"]
let guardComboboxImeKeyDown: SysthemeComboboxCoreModule["guardComboboxImeKeyDown"]
let useSysthemeComboboxContext: SysthemeComboboxCoreModule["useSysthemeComboboxContext"]

const comboboxHostCapture = {
  onValueChange: null as
    ((value: unknown, details: Record<string, unknown>) => void) | null,
  onInputValueChange: null as
    ((query: string, details: Record<string, unknown>) => void) | null,
  lastTriggerProps: null as Record<string, unknown> | null,
  lastInputProps: null as Record<string, unknown> | null,
  inlineAdaptedDrawer: false,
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
        const override = comboboxHostCapture.fieldBridgeOverride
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
        comboboxHostCapture.lastCommittedProxyProps =
          props as unknown as Record<string, unknown>
        return actual.PickerCommittedFormProxy(props)
      },
    }
  })

  vi.doMock("@base-ui/react/combobox", async (importOriginal) => {
    const actual = await importOriginal<ComboboxPrimitiveModule>()
    const RootProxy = (props: ComponentProps<typeof actual.Combobox.Root>) => {
      comboboxHostCapture.onValueChange = (props.onValueChange ?? null) as
        ((value: unknown, details: Record<string, unknown>) => void) | null
      comboboxHostCapture.onInputValueChange = (props.onInputValueChange ??
        null) as
        ((query: string, details: Record<string, unknown>) => void) | null
      return actual.Combobox.Root(props)
    }
    const TriggerProxy = (
      props: ComponentProps<typeof actual.Combobox.Trigger>,
    ) => {
      comboboxHostCapture.lastTriggerProps = props as Record<string, unknown>
      const ActualTrigger = actual.Combobox.Trigger
      return <ActualTrigger {...props} />
    }
    const InputProxy = (
      props: ComponentProps<typeof actual.Combobox.Input>,
    ) => {
      comboboxHostCapture.lastInputProps = props as Record<string, unknown>
      const ActualInput = actual.Combobox.Input
      return <ActualInput {...props} />
    }
    return {
      ...actual,
      Combobox: Object.assign({}, actual.Combobox, {
        Root: RootProxy,
        Trigger: TriggerProxy,
        Input: InputProxy,
      }),
    }
  })

  vi.doMock("@/components/ui/drawer-surface", async (importOriginal) => {
    const actual =
      await importOriginal<typeof import("@/components/ui/drawer-surface")>()
    return {
      ...actual,
      DrawerSurfaceContent(
        props: ComponentProps<typeof actual.DrawerSurfaceContent>,
      ) {
        if (comboboxHostCapture.inlineAdaptedDrawer) {
          return (
            <div data-test-inline-drawer="">{props.children as ReactNode}</div>
          )
        }
        return actual.DrawerSurfaceContent(props)
      },
    }
  })

  const [
    comboboxPrimitiveMod,
    fieldMod,
    responsiveProviderMod,
    selectionCommitMod,
    sheetSurfaceMod,
    comboboxMod,
    comboboxCoreMod,
  ] = await Promise.all([
    import("@base-ui/react/combobox"),
    import("@base-ui/react/field"),
    import("@/components/ui/responsive-provider"),
    import("@/components/ui/selection-commit"),
    import("@/components/ui/sheet-surface"),
    import("@/components/ui/systheme-combobox"),
    import("@/components/ui/systheme-combobox-core"),
  ])

  ;({ Combobox } = comboboxPrimitiveMod)
  ;({ Field } = fieldMod)
  ;({ ResponsiveProvider } = responsiveProviderMod)
  ;({ useSelectionCommitContext } = selectionCommitMod)
  ;({ sheetSurface } = sheetSurfaceMod)
  ;({
    SysthemeCombobox,
    SysthemeComboboxApply,
    SysthemeComboboxCancel,
    SysthemeComboboxChip,
    SysthemeComboboxChips,
    SysthemeComboboxChipsInput,
    SysthemeComboboxClear,
    SysthemeComboboxContent,
    SysthemeComboboxInput,
    SysthemeComboboxItem,
    SysthemeComboboxList,
    SysthemeComboboxReset,
    SysthemeComboboxSearch,
    SysthemeComboboxTrigger,
    SysthemeComboboxValue,
  } = comboboxMod)
  ;({ guardComboboxImeKeyDown, useSysthemeComboboxContext } = comboboxCoreMod)
})

afterAll(() => {
  vi.doUnmock("@/components/ui/picker-form-field")
  vi.doUnmock("@base-ui/react/combobox")
  vi.doUnmock("@/components/ui/drawer-surface")
  vi.resetModules()
})

function makeDetails(reason: string, extra?: Record<string, unknown>) {
  let canceled = false
  return {
    reason,
    event: new Event("test"),
    cancel() {
      canceled = true
    },
    allowPropagation() {},
    get isCanceled() {
      return canceled
    },
    isPropagationAllowed: false,
    ...extra,
  }
}

describe("SysthemeCombobox hardening regressions", () => {
  beforeEach(() => {
    comboboxHostCapture.onValueChange = null
    comboboxHostCapture.onInputValueChange = null
    comboboxHostCapture.lastTriggerProps = null
    comboboxHostCapture.lastInputProps = null
    comboboxHostCapture.inlineAdaptedDrawer = false
    comboboxHostCapture.fieldBridgeOverride = null
    comboboxHostCapture.lastCommittedProxyProps = null
  })

  it("locks Combobox footer actions, commit capabilities, and search-clear buttons under disabled, Field disabled, and readOnly (astra:F3)", () => {
    comboboxHostCapture.inlineAdaptedDrawer = true
    for (const mode of ["disabled", "readOnly", "fieldDisabled"] as const) {
      const onValueChange = vi.fn()
      const onInputValueChange = vi.fn()
      let commitCtx: SelectionCommitContextValue | null = null
      let cbCtx: SysthemeComboboxContextValue | null = null

      function Probe() {
        commitCtx = useSelectionCommitContext()
        cbCtx = useSysthemeComboboxContext()
        return null
      }

      const tree = (
        <SysthemeCombobox
          responsive={{ base: "drawer" }}
          open={true}
          commitMode="staged"
          defaultValue="a"
          resetValue="b"
          inputValue="query"
          disabled={mode === "disabled"}
          readOnly={mode === "readOnly"}
          onValueChange={onValueChange}
          onInputValueChange={onInputValueChange}
        >
          <Probe />
          <SysthemeComboboxContent>
            <SysthemeComboboxSearch />
            <SysthemeComboboxApply disabled={false}>
              Apply
            </SysthemeComboboxApply>
            <SysthemeComboboxClear disabled={false}>
              Clear
            </SysthemeComboboxClear>
            <SysthemeComboboxReset disabled={false}>
              Reset
            </SysthemeComboboxReset>
            <SysthemeComboboxCancel>Cancel</SysthemeComboboxCancel>
          </SysthemeComboboxContent>
        </SysthemeCombobox>
      )

      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          {mode === "fieldDisabled" ? (
            <Field.Root disabled>{tree}</Field.Root>
          ) : (
            tree
          )}
        </ResponsiveProvider>,
      )

      expect(commitCtx!.state.canCommit).toBe(false)
      expect(commitCtx!.state.canClear).toBe(false)
      expect(commitCtx!.state.canReset).toBe(false)

      commitCtx!.actions.select("b")
      commitCtx!.actions.clear()
      commitCtx!.actions.reset()
      expect(commitCtx!.actions.commit()).toBe(false)
      expect(onValueChange).not.toHaveBeenCalled()

      cbCtx!.actions.clearSearchQuery()
      expect(onInputValueChange).not.toHaveBeenCalled()

      const applyTag =
        html.match(
          /<button[^>]*data-slot="systheme-combobox-apply"[^>]*>/,
        )?.[0] ?? ""
      const clearTag =
        html.match(
          /<button[^>]*data-slot="systheme-combobox-clear"[^>]*>/,
        )?.[0] ?? ""
      const resetTag =
        html.match(
          /<button[^>]*data-slot="systheme-combobox-reset"[^>]*>/,
        )?.[0] ?? ""
      const cancelTag =
        html.match(
          /<button[^>]*data-slot="systheme-combobox-cancel"[^>]*>/,
        )?.[0] ?? ""
      const clearSearchTag =
        html.match(/<button[^>]*aria-label="Clear search"[^>]*>/)?.[0] ?? ""

      expect(applyTag).toMatch(/\sdisabled=""/)
      expect(clearTag).toMatch(/\sdisabled=""/)
      expect(resetTag).toMatch(/\sdisabled=""/)
      expect(cancelTag).not.toMatch(/\sdisabled=""/)
      expect(clearSearchTag).toMatch(/\sdisabled=""/)
    }
  })

  it("locks open non-modal staged page Chip Backspace/Delete, page ChipsInput empty Backspace, and native Combobox.Clear while keeping adapted page clearCommitted enabled (astra:F4 / neon:F7 / F-10a)", () => {
    let capturedChipKeyDown:
      ((event: Record<string, unknown>) => void) | undefined
    let capturedChipsInputKeyDown:
      ((event: Record<string, unknown>) => void) | undefined
    const onValueChange = vi.fn()
    let adaptedCtx: SysthemeComboboxContextValue | null = null
    let adaptedCommitCtx: SelectionCommitContextValue | null = null

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          multiple
          responsive={{ base: "combobox" }}
          modal={false}
          commitMode="staged"
          open={true}
          defaultValue={["next", "vite"]}
        >
          <SysthemeComboboxChips>
            <SysthemeComboboxChip
              render={(props) => {
                capturedChipKeyDown = props.onKeyDown as
                  ((event: Record<string, unknown>) => void) | undefined
                return <div {...props} />
              }}
            >
              Next.js
            </SysthemeComboboxChip>
            <SysthemeComboboxChipsInput
              render={(props) => {
                capturedChipsInputKeyDown = props.onKeyDown as
                  ((event: Record<string, unknown>) => void) | undefined
                return <input {...props} />
              }}
            />
          </SysthemeComboboxChips>
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )

    expect(capturedChipKeyDown).toBeTypeOf("function")
    const chipBackspace = {
      key: "Backspace",
      nativeEvent: { isComposing: false },
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      baseUIHandlerPrevented: false,
    }
    capturedChipKeyDown!(chipBackspace)
    expect(chipBackspace.preventDefault).toHaveBeenCalledTimes(1)
    expect(chipBackspace.baseUIHandlerPrevented).toBe(true)

    expect(capturedChipsInputKeyDown).toBeTypeOf("function")
    const inputEmptyBackspace = {
      key: "Backspace",
      keyCode: 8,
      currentTarget: { value: "" },
      nativeEvent: { isComposing: false },
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      baseUIHandlerPrevented: false,
    }
    capturedChipsInputKeyDown!(inputEmptyBackspace)
    expect(inputEmptyBackspace.preventDefault).toHaveBeenCalledTimes(1)
    expect(inputEmptyBackspace.baseUIHandlerPrevented).toBe(true)

    // Native "combobox" Pattern A Combobox.Clear stays locked while open in staged mode
    // AND preserves Base UI's default tabindex="-1" in both locked and unlocked states
    // so Base UI's open popup aria-hidden="true" addon never trips axe aria-hidden-focus.
    const nativeStagedHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "combobox" }}
          modal={false}
          commitMode="staged"
          open={true}
          defaultValue="next"
        >
          <SysthemeComboboxInput showClear placeholder="Pick" />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )
    const nativeStagedClearTag =
      nativeStagedHtml.match(
        /<button[^>]*data-slot="combobox-clear"[^>]*>/,
      )?.[0] ?? ""
    expect(nativeStagedClearTag).toContain('aria-disabled="true"')
    expect(nativeStagedClearTag).toContain('tabindex="-1"')

    const nativeImmediateHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "combobox" }}
          open={true}
          defaultValue="next"
        >
          <SysthemeComboboxInput showClear placeholder="Pick" />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )
    const nativeImmediateClearTag =
      nativeImmediateHtml.match(
        /<button[^>]*data-slot="combobox-clear"[^>]*>/,
      )?.[0] ?? ""
    expect(nativeImmediateClearTag).not.toContain('aria-disabled="true"')
    expect(nativeImmediateClearTag).toContain('tabindex="-1"')

    // Unlocked native multi-select ChipRemove also preserves Base UI's default tabindex="-1".
    const nativeChipsHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          multiple
          responsive={{ base: "combobox" }}
          defaultValue={["next"]}
        >
          <SysthemeComboboxChips>
            <SysthemeComboboxChip>Next.js</SysthemeComboboxChip>
            <SysthemeComboboxChipsInput />
          </SysthemeComboboxChips>
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )
    const nativeChipRemoveTag =
      nativeChipsHtml.match(
        /<button[^>]*data-slot="combobox-chip-remove"[^>]*>/,
      )?.[0] ?? ""
    expect(nativeChipRemoveTag).toContain('tabindex="-1"')

    // Adapted Drawer/Sheet page clearCommitted stays enabled in open non-modal staged mode
    // (F-10a): it routes clear-press through onValueChange and discards the active Staged Draft,
    // while readOnly still locks it.
    function AdaptedProbe() {
      adaptedCtx = useSysthemeComboboxContext()
      adaptedCommitCtx = useSelectionCommitContext()
      return null
    }

    const adaptedHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "sheet" }}
          sheetSurface={sheetSurface}
          modal={false}
          commitMode="staged"
          open={true}
          defaultValue="next"
          onValueChange={onValueChange}
        >
          <AdaptedProbe />
          <SysthemeComboboxInput showClear placeholder="Pick" />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )

    const clearBtnTag =
      adaptedHtml.match(/<button[^>]*data-slot="combobox-clear"[^>]*>/)?.[0] ??
      ""
    expect(clearBtnTag).not.toContain('aria-disabled="true"')
    expect(clearBtnTag).not.toContain('tabindex="-1"')

    const discardSpy = vi.spyOn(adaptedCommitCtx!.actions, "discard")
    adaptedCtx!.actions.clearCommitted()
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(
      null,
      expect.objectContaining({ reason: "clear-press" }),
    )
    expect(discardSpy).toHaveBeenCalledTimes(1)

    const readOnlyAdaptedHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "sheet" }}
          sheetSurface={sheetSurface}
          modal={false}
          commitMode="staged"
          open={true}
          readOnly
          defaultValue="next"
          onValueChange={onValueChange}
        >
          <AdaptedProbe />
          <SysthemeComboboxInput showClear placeholder="Pick" />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )
    const readOnlyClearTag =
      readOnlyAdaptedHtml.match(
        /<button[^>]*data-slot="combobox-clear"[^>]*>/,
      )?.[0] ?? ""
    expect(readOnlyClearTag).toContain('aria-disabled="true"')
    expect(readOnlyClearTag).toContain('tabindex="-1"')
    onValueChange.mockClear()
    adaptedCtx!.actions.clearCommitted()
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it("commits closed multiple chip keyboard deletions and closed Pattern A input-clear immediately, and cancels closed staged single-trigger typeahead (astra:F5 / neon:F6)", () => {
    // 1. Closed multiple chip keyboard deletion (reason: "none") commits immediately
    const multiOnChange = vi.fn()
    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          multiple
          responsive={{ base: "combobox" }}
          commitMode="staged"
          open={false}
          defaultValue={["a", "b"]}
          onValueChange={multiOnChange}
        >
          <SysthemeComboboxChips>
            <SysthemeComboboxChipsInput />
          </SysthemeComboboxChips>
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )
    const chipDelDetails = makeDetails("none")
    comboboxHostCapture.onValueChange!(["a"], chipDelDetails)
    expect(multiOnChange).toHaveBeenCalledTimes(1)
    expect(multiOnChange).toHaveBeenCalledWith(["a"], chipDelDetails)

    // 2. Closed Pattern A single-select input-clear commits null immediately
    const singleClearOnChange = vi.fn()
    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "combobox" }}
          commitMode="staged"
          open={false}
          defaultValue="a"
          onValueChange={singleClearOnChange}
        >
          <SysthemeComboboxInput />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )
    const inputClearDetails = makeDetails("input-clear")
    comboboxHostCapture.onValueChange!(null, inputClearDetails)
    expect(singleClearOnChange).toHaveBeenCalledTimes(1)
    expect(singleClearOnChange).toHaveBeenCalledWith(null, inputClearDetails)

    // 3. Closed staged single-trigger typeahead (reason: "none") cancels instead of stranding draft
    const typeaheadOnChange = vi.fn()
    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "combobox" }}
          commitMode="staged"
          open={false}
          defaultValue="a"
          onValueChange={typeaheadOnChange}
        >
          <SysthemeComboboxTrigger>
            <SysthemeComboboxValue />
          </SysthemeComboboxTrigger>
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )
    const typeaheadDetails = makeDetails("none")
    comboboxHostCapture.onValueChange!("b", typeaheadDetails)
    expect(typeaheadDetails.isCanceled).toBe(true)
    expect(typeaheadOnChange).not.toHaveBeenCalled()
  })

  it("preserves search query on declined dismissal of controlled open native multiple Combobox (astra:F6)", () => {
    const onInputValueChange = vi.fn()
    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          multiple
          responsive={{ base: "combobox" }}
          open={true}
          defaultInputValue="rea"
          onInputValueChange={onInputValueChange}
        >
          <SysthemeComboboxChips>
            <SysthemeComboboxChipsInput />
          </SysthemeComboboxChips>
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )

    expect(comboboxHostCapture.onInputValueChange).toBeTypeOf("function")
    comboboxHostCapture.onInputValueChange!(
      "",
      makeDetails("input-clear", { isItemPress: false }),
    )
    expect(onInputValueChange).not.toHaveBeenCalled()
  })

  it("guards SysthemeComboboxList onKeyDown against IME composition, portaled targets, and editable descendants (astra:F8)", () => {
    let capturedListKeyDown:
      ((event: Record<string, unknown>) => void) | undefined
    const callerKeyDown = vi.fn()

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox responsive={{ base: "drawer" }} open={true}>
          <SysthemeComboboxList
            onKeyDown={callerKeyDown}
            render={(props) => {
              capturedListKeyDown = props.onKeyDown as
                ((event: Record<string, unknown>) => void) | undefined
              return <div {...props} />
            }}
          >
            <SysthemeComboboxItem value="a">A</SysthemeComboboxItem>
          </SysthemeComboboxList>
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )

    expect(capturedListKeyDown).toBeTypeOf("function")
    const optionNode = { tagName: "DIV", getAttribute: () => "option" }
    const inputNode = { tagName: "INPUT", getAttribute: () => null }
    const portaledNode = { tagName: "BUTTON", getAttribute: () => null }
    const listNode = {
      contains: (node: unknown) => node === optionNode || node === inputNode,
    }

    const runKey = (target: unknown, isComposing = false) => {
      const evt: Record<string, unknown> = {
        key: "Enter",
        keyCode: isComposing ? 229 : 13,
        nativeEvent: { isComposing },
        currentTarget: listNode,
        target,
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
      }
      try {
        capturedListKeyDown!(evt)
      } catch (err) {
        if (
          !(err instanceof Error) ||
          !err.message.includes("Cannot call an event handler while rendering")
        ) {
          throw err
        }
      }
      return {
        prevented: Boolean(evt.baseUIHandlerPrevented),
        defaultPrevented: (evt.preventDefault as ReturnType<typeof vi.fn>).mock
          .calls.length,
      }
    }

    expect(runKey(portaledNode)).toEqual({
      prevented: true,
      defaultPrevented: 0,
    })
    expect(runKey(inputNode)).toEqual({
      prevented: true,
      defaultPrevented: 0,
    })
    expect(runKey(optionNode, true)).toEqual({
      prevented: true,
      defaultPrevented: 0,
    })
    expect(runKey(optionNode)).toEqual({
      prevented: false,
      defaultPrevented: 0,
    })
    expect(callerKeyDown).toHaveBeenCalledTimes(4)
  })

  it("omits undefined ARIA keys on native Combobox wrappers and exposes aria-required on staged Pattern B combobox triggers (astra:F10)", () => {
    // Pattern A native immediate input: must not pass undefined aria-labelledby/describedby/invalid
    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <Field.Root>
          <Field.Label id="cb-label">Framework</Field.Label>
          <SysthemeCombobox responsive={{ base: "combobox" }} required>
            <SysthemeComboboxInput placeholder="Pick…" />
          </SysthemeCombobox>
        </Field.Root>
      </ResponsiveProvider>,
    )

    expect(comboboxHostCapture.lastInputProps).not.toBeNull()
    expect("aria-labelledby" in comboboxHostCapture.lastInputProps!).toBe(false)
    expect("aria-describedby" in comboboxHostCapture.lastInputProps!).toBe(
      false,
    )
    expect("aria-invalid" in comboboxHostCapture.lastInputProps!).toBe(false)

    const mergedInput = mergeProps(
      {
        "aria-labelledby": "cb-label",
        "aria-describedby": "cb-desc",
      },
      comboboxHostCapture.lastInputProps!,
    )
    expect(mergedInput["aria-labelledby"]).toBe("cb-label")
    expect(mergedInput["aria-describedby"]).toBe("cb-desc")

    // Pattern B native staged trigger: role="combobox" MUST emit aria-required="true"
    const stagedPatternBHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "combobox" }}
          commitMode="staged"
          required
        >
          <SysthemeComboboxTrigger>
            <SysthemeComboboxValue placeholder="Pick…" />
          </SysthemeComboboxTrigger>
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )
    const triggerTag =
      stagedPatternBHtml.match(
        /<button[^>]*data-slot="combobox-trigger"[^>]*>/,
      )?.[0] ?? ""
    expect(triggerTag).toContain('role="combobox"')
    expect(triggerTag).toContain('aria-required="true"')
  })

  it("resolves labeled null items, official Combobox.createItems, and filteredItems in staged and adapted Combobox (astra:F15)", () => {
    // 1. Labeled null item
    const nullItems = [
      { value: null, label: "All statuses" },
      { value: "open", label: "Open" },
    ] as const
    const nullHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "drawer" }}
          commitMode="staged"
          items={nullItems}
          defaultValue={null}
        >
          <SysthemeComboboxInput placeholder="Filter status" />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )
    expect(nullHtml).toContain("All statuses")
    expect(nullHtml).not.toContain("Filter status")

    // 2. Official Base UI Combobox.createItems (NOT our createComboboxItems wrapper)
    interface UserItem {
      readonly id: string
      readonly displayName: string
    }
    const officialCollection = Combobox.createItems<UserItem, string>(
      [
        { id: "u1", displayName: "Ada Lovelace" },
        { id: "u2", displayName: "Grace Hopper" },
      ],
      {
        getValue: (u) => u.id,
        getLabel: (u) => u.displayName,
      },
    )
    const officialHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "drawer" }}
          commitMode="staged"
          items={officialCollection}
          defaultValue="u2"
        >
          <SysthemeComboboxInput placeholder="Assign user" />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )
    expect(officialHtml).toContain("Grace Hopper")

    // 3. External filteredItems window fallback
    const filteredHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "drawer" }}
          commitMode="staged"
          items={officialCollection}
          filteredItems={[{ id: "u3", displayName: "Alan Turing" }]}
          defaultValue="u3"
        >
          <SysthemeComboboxInput placeholder="Assign user" />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )
    expect(filteredHtml).toContain("Alan Turing")
  })

  it("preserves Object.is reference identity for single array-valued options in Combobox (astra:F24)", () => {
    const tuple: readonly [number, number] = [3, 4]
    const onValueChange = vi.fn()
    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox<readonly [number, number], false>
          responsive={{ base: "combobox" }}
          onValueChange={onValueChange}
        >
          <SysthemeComboboxInput />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )

    comboboxHostCapture.onValueChange!(tuple, makeDetails("item-press"))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(Object.is(onValueChange.mock.calls[0]?.[0], tuple)).toBe(true)
  })

  it("widens polymorphic event handler element types on SysthemeComboboxInputProps and SysthemeComboboxChipsInputProps (astra:F30)", () => {
    type InputClickHandler = NonNullable<SysthemeComboboxInputProps["onClick"]>
    type ChipsClickHandler = NonNullable<
      SysthemeComboboxChipsInputProps["onClick"]
    >
    expectTypeOf<Parameters<InputClickHandler>[0]>().toEqualTypeOf<
      ReactMouseEvent<HTMLInputElement | HTMLButtonElement>
    >()
    expectTypeOf<Parameters<ChipsClickHandler>[0]>().toEqualTypeOf<
      ReactMouseEvent<HTMLInputElement | HTMLButtonElement>
    >()
  })

  it("lets consumer onKeyDown claim Escape on closed multiple Combobox before built-in query clear while still preventing Base UI chip wipe (astra:F31)", () => {
    const onInputValueChange = vi.fn()
    const order: string[] = []
    let capturedOnKeyDown:
      ((event: Record<string, unknown>) => void) | undefined

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          multiple
          responsive={{ base: "combobox" }}
          open={false}
          defaultInputValue="abc"
          onInputValueChange={onInputValueChange}
        >
          <SysthemeComboboxChips>
            <SysthemeComboboxChipsInput
              onKeyDown={(e) => {
                order.push("consumer")
                e.preventDefault()
              }}
              render={(props) => {
                capturedOnKeyDown = props.onKeyDown as
                  ((event: Record<string, unknown>) => void) | undefined
                return <input {...props} />
              }}
            />
          </SysthemeComboboxChips>
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )

    expect(capturedOnKeyDown).toBeTypeOf("function")
    const stopPropagation = vi.fn()
    let defaultPrevented = false
    const escapeEvent: Record<string, unknown> = {
      key: "Escape",
      keyCode: 27,
      currentTarget: { value: "abc" },
      nativeEvent: { isComposing: false },
      get defaultPrevented() {
        return defaultPrevented
      },
      preventDefault: () => {
        defaultPrevented = true
      },
      stopPropagation,
    }

    capturedOnKeyDown!(escapeEvent)

    expect(order).toEqual(["consumer"])
    expect(escapeEvent.baseUIHandlerPrevented).toBe(true)
    expect(onInputValueChange).not.toHaveBeenCalled()
    expect(stopPropagation).not.toHaveBeenCalled()

    // Also verify guardComboboxImeKeyDown invokes userOnKeyDown before onEscapeKeyDown
    const callOrder: string[] = []
    const guarded = guardComboboxImeKeyDown(
      () => callOrder.push("user"),
      () => callOrder.push("escape"),
    )
    guarded!({
      key: "Escape",
      keyCode: 27,
      nativeEvent: { isComposing: false },
      preventBaseUIHandler: vi.fn(),
      stopPropagation: vi.fn(),
    } as never)
    expect(callOrder).toEqual(["user", "escape"])
  })

  it("bridges Field focus/blur handlers on staged and adapted Combobox triggers and page inputs (astra:F11)", () => {
    const fieldOnFocus = vi.fn()
    const fieldOnBlur = vi.fn()
    comboboxHostCapture.fieldBridgeOverride = {
      touched: false,
      dirty: false,
      focused: false,
      valid: null,
      onFocus: fieldOnFocus,
      onBlur: fieldOnBlur,
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox responsive={{ base: "combobox" }} commitMode="staged">
          <SysthemeComboboxInput placeholder="Pick…" />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )

    const onFocus = comboboxHostCapture.lastInputProps?.onFocus as
      ((event: Record<string, unknown>) => void) | undefined
    const onBlur = comboboxHostCapture.lastInputProps?.onBlur as
      ((event: Record<string, unknown>) => void) | undefined
    expect(onFocus).toBeTypeOf("function")
    expect(onBlur).toBeTypeOf("function")

    onFocus!({ nativeEvent: {} })
    expect(fieldOnFocus).toHaveBeenCalledTimes(1)

    onBlur!({ relatedTarget: null, nativeEvent: {} })
    expect(fieldOnBlur).toHaveBeenCalledTimes(1)

    // Pattern B staged trigger also bridges focus/blur
    fieldOnFocus.mockClear()
    fieldOnBlur.mockClear()
    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox responsive={{ base: "combobox" }} commitMode="staged">
          <SysthemeComboboxTrigger>
            <SysthemeComboboxValue placeholder="Pick…" />
          </SysthemeComboboxTrigger>
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )

    const trigFocus = comboboxHostCapture.lastTriggerProps?.onFocus as
      ((event: Record<string, unknown>) => void) | undefined
    const trigBlur = comboboxHostCapture.lastTriggerProps?.onBlur as
      ((event: Record<string, unknown>) => void) | undefined
    expect(trigFocus).toBeTypeOf("function")
    expect(trigBlur).toBeTypeOf("function")
    trigFocus!({ nativeEvent: {} })
    trigBlur!({ relatedTarget: null, nativeEvent: {} })
    expect(fieldOnFocus).toHaveBeenCalledTimes(1)
    expect(fieldOnBlur).toHaveBeenCalledTimes(1)
  })

  it("matches browser autofill by serialized value and label on single adapted/staged Combobox PickerCommittedFormProxy (astra:F12)", () => {
    const onValueChange = vi.fn()
    const collection = Combobox.createItems(
      [
        { code: "US", name: "United States" },
        { code: "JP", name: "Japan" },
      ],
      {
        getValue: (c) => c.code,
        getLabel: (c) => c.name,
      },
    )

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "drawer" }}
          name="country"
          autoComplete="country-name"
          items={collection}
          onValueChange={onValueChange}
        >
          <SysthemeComboboxInput placeholder="Country" />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )

    const onAutofill = comboboxHostCapture.lastCommittedProxyProps
      ?.onAutofill as
      ((nextText: string, event: { nativeEvent: Event }) => void) | undefined
    expect(onAutofill).toBeTypeOf("function")

    onAutofill!("japan", { nativeEvent: new Event("change") })
    expect(onValueChange).toHaveBeenLastCalledWith("JP", expect.anything())

    onAutofill!("us", { nativeEvent: new Event("change") })
    expect(onValueChange).toHaveBeenLastCalledWith("US", expect.anything())
    expect(onValueChange).toHaveBeenCalledTimes(2)

    onAutofill!("Mars", { nativeEvent: new Event("change") })
    expect(onValueChange).toHaveBeenCalledTimes(2)
  })

  it("ignores no-op browser autofill matching committed value without firing redundant onValueChange or discarding Staged Draft (#5)", () => {
    const onValueChange = vi.fn()
    let capturedCommit: SelectionCommitContextValue<unknown> | null = null
    const collection = Combobox.createItems(
      [
        { code: "US", name: "United States" },
        { code: "JP", name: "Japan" },
      ],
      {
        getValue: (c) => c.code,
        getLabel: (c) => c.name,
      },
    )

    function CommitProbe() {
      capturedCommit = useSelectionCommitContext()
      return null
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeCombobox
          responsive={{ base: "drawer" }}
          commitMode="staged"
          name="country"
          autoComplete="country-name"
          defaultValue="US"
          items={collection}
          onValueChange={onValueChange}
        >
          <CommitProbe />
          <SysthemeComboboxInput placeholder="Country" />
        </SysthemeCombobox>
      </ResponsiveProvider>,
    )

    expect(capturedCommit).not.toBeNull()
    const discardSpy = vi.spyOn(capturedCommit!.actions, "discard")
    const onAutofill = comboboxHostCapture.lastCommittedProxyProps
      ?.onAutofill as
      ((nextText: string, event: { nativeEvent: Event }) => void) | undefined
    expect(onAutofill).toBeTypeOf("function")

    // No-op autofill matching current committed value must NOT fire onValueChange or discard Staged Draft
    onAutofill!("united states", { nativeEvent: new Event("change") })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(discardSpy).not.toHaveBeenCalled()

    // Autofill matching a different option fires onValueChange and discards Staged Draft
    onAutofill!("japan", { nativeEvent: new Event("change") })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("JP", expect.anything())
    expect(discardSpy).toHaveBeenCalledTimes(1)

    // Repeat autofill for the newly committed value is also a no-op
    onAutofill!("jp", { nativeEvent: new Event("change") })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(discardSpy).toHaveBeenCalledTimes(1)
  })
})
