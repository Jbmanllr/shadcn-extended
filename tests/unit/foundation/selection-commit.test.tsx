import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  IMMEDIATE_COMMIT_DEFAULTS,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitContext,
  SelectionCommitFooter,
  SelectionCommitProvider,
  SelectionCommitReset,
  areDateRangesEqual,
  areDatesEqual,
  areSetValuesEqual,
  areValuesEqual,
  resolveCommitMode,
  useSelectionCommit,
  useSelectionCommitActions,
  useSelectionCommitFlags,
  useSelectionCommitMeta,
  useSelectionCommitOpenChangeBridge,
  type SelectionCommitContextValue,
  type SelectionCommitFlags,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitOpenChangeHandler,
  type UseSelectionCommitOpenChangeBridgeResult,
  type UseSelectionCommitResult,
} from "@/components/ui/shadcn-extended/selection-commit"

function makeDetails(
  reason = "trigger-press",
): SelectionCommitOpenChangeDetails {
  let canceled = false
  return {
    reason,
    get isCanceled() {
      return canceled
    },
    cancel() {
      canceled = true
    },
  }
}

describe("selection-commit resolveCommitMode", () => {
  it("resolves scalar commitMode across all Surfaces", () => {
    expect(resolveCommitMode("staged", "popover")).toBe("staged")
    expect(resolveCommitMode("staged", "drawer")).toBe("staged")
    expect(resolveCommitMode("staged", "sheet")).toBe("staged")
    expect(
      resolveCommitMode("immediate", "drawer", STAGED_ADAPTED_COMMIT_DEFAULTS),
    ).toBe("immediate")
  })

  it("normalizes concrete Native Surface literals to 'native' for partial maps and defaults", () => {
    const partial = { native: "staged", sheet: "immediate" } as const

    for (const nativeSurface of [
      "native",
      "popover",
      "dialog",
      "combobox",
      "select",
      "bar",
    ]) {
      expect(
        resolveCommitMode(
          partial,
          nativeSurface,
          STAGED_ADAPTED_COMMIT_DEFAULTS,
        ),
      ).toBe("staged")
      expect(
        resolveCommitMode(
          undefined,
          nativeSurface,
          STAGED_ADAPTED_COMMIT_DEFAULTS,
        ),
      ).toBe("immediate")
    }

    expect(
      resolveCommitMode(partial, "drawer", STAGED_ADAPTED_COMMIT_DEFAULTS),
    ).toBe("staged")
    expect(
      resolveCommitMode(partial, "sheet", STAGED_ADAPTED_COMMIT_DEFAULTS),
    ).toBe("immediate")
    expect(
      resolveCommitMode(undefined, "drawer", IMMEDIATE_COMMIT_DEFAULTS),
    ).toBe("immediate")
    expect(
      resolveCommitMode(undefined, "sheet", STAGED_ADAPTED_COMMIT_DEFAULTS),
    ).toBe("staged")
  })
})

describe("selection-commit fast comparators", () => {
  it("compares scalar values via Object.is semantics", () => {
    expect(areValuesEqual("a", "a")).toBe(true)
    expect(areValuesEqual("a", "b")).toBe(false)
    expect(areValuesEqual(Number.NaN, Number.NaN)).toBe(true)
    expect(areValuesEqual(0, -0)).toBe(false)
    const obj = { id: 1 }
    expect(areValuesEqual(obj, obj)).toBe(true)
    expect(areValuesEqual(obj, { id: 1 })).toBe(false)
  })

  it("compares array sets in O(n) with length-first early exit and optional item equality", () => {
    expect(areSetValuesEqual([], [])).toBe(true)
    expect(areSetValuesEqual(["a"], ["a"])).toBe(true)
    expect(areSetValuesEqual(["a", "b"], ["b", "a"])).toBe(true)
    expect(areSetValuesEqual(["a", "b"], ["a", "b", "c"])).toBe(false)
    expect(areSetValuesEqual(["a", "a"], ["a", "b"])).toBe(false)
    expect(areSetValuesEqual(["a", "b"], ["a", "c"])).toBe(false)

    const customEqual = (a: { id: string }, b: { id: string }) => a.id === b.id
    expect(
      areSetValuesEqual(
        [{ id: "1" }, { id: "2" }],
        [{ id: "2" }, { id: "1" }],
        customEqual,
      ),
    ).toBe(true)
    expect(
      areSetValuesEqual(
        [{ id: "1" }, { id: "1" }],
        [{ id: "1" }, { id: "2" }],
        customEqual,
      ),
    ).toBe(false)
  })

  it("compares Date and DateRange values by timestamp", () => {
    const d1 = new Date("2026-06-10T00:00:00.000Z")
    const d1Clone = new Date("2026-06-10T00:00:00.000Z")
    const d2 = new Date("2026-06-15T00:00:00.000Z")
    const invalidA = new Date(Number.NaN)
    const invalidB = new Date(Number.NaN)

    expect(areDatesEqual(undefined, undefined)).toBe(true)
    expect(areDatesEqual(null, null)).toBe(true)
    expect(areDatesEqual(d1, undefined)).toBe(false)
    expect(areDatesEqual(d1, d1Clone)).toBe(true)
    expect(areDatesEqual(d1, d2)).toBe(false)
    expect(areDatesEqual(invalidA, invalidB)).toBe(true)

    expect(areDateRangesEqual(undefined, undefined)).toBe(true)
    expect(
      areDateRangesEqual({ from: d1, to: d2 }, { from: d1Clone, to: d2 }),
    ).toBe(true)
    expect(
      areDateRangesEqual(
        { from: d1, to: undefined },
        { from: d1Clone, to: undefined },
      ),
    ).toBe(true)
    expect(
      areDateRangesEqual({ from: d1, to: undefined }, { from: d1, to: d2 }),
    ).toBe(false)
    expect(areDateRangesEqual(undefined, { from: d1, to: d2 })).toBe(false)
  })
})

describe("selection-commit SSR, zero-useEffect invariant, and capability isolation", () => {
  const createContext = (
    mode: "immediate" | "staged",
    overrides?: Partial<SelectionCommitContextValue<string[]>["state"]>,
  ): SelectionCommitContextValue<string[]> => ({
    state: {
      value: ["alpha"],
      committedValue: [],
      resetValue: [],
      mode,
      isDirty: true,
      isEmpty: false,
      canCommit: true,
      canClear: true,
      canReset: true,
      ...overrides,
    },
    actions: {
      select: () => {},
      commit: () => true,
      clear: () => {},
      reset: () => {},
      discard: () => {},
      cancel: () => {},
    },
    meta: {
      activeSurface: "drawer",
      edge: "bottom",
    },
  })

  it("hides SelectionCommitFooter in immediate mode by default and renders Clear + Apply in staged mode", () => {
    const immediateHtml = renderToString(
      <SelectionCommitProvider value={createContext("immediate")}>
        <SelectionCommitFooter />
      </SelectionCommitProvider>,
    )
    expect(immediateHtml).toBe("")

    const alwaysHtml = renderToString(
      <SelectionCommitProvider value={createContext("immediate")}>
        <SelectionCommitFooter visibility="always">
          <SelectionCommitClear className="me-auto" />
          <SelectionCommitReset />
          <SelectionCommitCancel />
          <SelectionCommitApply />
        </SelectionCommitFooter>
      </SelectionCommitProvider>,
    )
    expect(alwaysHtml).toContain('data-slot="selection-commit-footer"')
    expect(alwaysHtml).toContain("flex-wrap")
    expect(alwaysHtml).toContain("Clear")
    expect(alwaysHtml).toContain("Reset")
    expect(alwaysHtml).not.toContain('data-slot="selection-commit-apply"')
    expect(alwaysHtml).not.toContain('data-slot="selection-commit-cancel"')

    const defaultAlwaysHtml = renderToString(
      <SelectionCommitProvider value={createContext("immediate")}>
        <SelectionCommitFooter visibility="always" />
      </SelectionCommitProvider>,
    )
    expect(defaultAlwaysHtml).toContain("me-auto")
    expect(defaultAlwaysHtml).not.toContain("mr-auto")
    expect(defaultAlwaysHtml).toContain("Clear")
    expect(defaultAlwaysHtml).not.toContain(
      'data-slot="selection-commit-apply"',
    )

    const stagedHtml = renderToString(
      <SelectionCommitProvider value={createContext("staged")}>
        <SelectionCommitFooter />
      </SelectionCommitProvider>,
    )
    expect(stagedHtml).toContain('data-slot="selection-commit-footer"')
    expect(stagedHtml).toContain('data-picker-zone="footer"')
    expect(stagedHtml).toContain('data-surface="drawer"')
    expect(stagedHtml).toContain('data-edge="bottom"')
    expect(stagedHtml).toContain("Clear")
    expect(stagedHtml).toContain("Apply")
  })

  it("renders all four composable i18n-safe action primitives with custom labels", () => {
    const html = renderToString(
      <SelectionCommitProvider
        value={createContext("staged", { isDirty: false, canCommit: false })}
      >
        <SelectionCommitFooter>
          <SelectionCommitClear>Effacer</SelectionCommitClear>
          <SelectionCommitReset>Réinitialiser</SelectionCommitReset>
          <SelectionCommitCancel>Annuler</SelectionCommitCancel>
          <SelectionCommitApply>Appliquer</SelectionCommitApply>
        </SelectionCommitFooter>
      </SelectionCommitProvider>,
    )

    expect(html).toContain("Effacer")
    expect(html).toContain("Réinitialiser")
    expect(html).toContain("Annuler")
    expect(html).toContain("Appliquer")
  })

  it("safely falls back to emptyValue when isControlled is true and value is undefined, and exposes setCommittedValue + split contexts", () => {
    let captured: UseSelectionCommitResult<string[]> | null = null
    let splitActionsMatches = false
    let splitMetaMatches = false

    function Probe() {
      const commit = useSelectionCommit<string[]>({
        value: undefined,
        isControlled: true,
        emptyValue: [],
        surface: "drawer",
        defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
      })
      captured = commit
      return (
        <SelectionCommitProvider value={commit.contextValue}>
          <SplitConsumer
            expectedActions={commit.actions}
            expectedMeta={commit.meta}
          />
        </SelectionCommitProvider>
      )
    }

    function SplitConsumer({
      expectedActions,
      expectedMeta,
    }: {
      readonly expectedActions: SelectionCommitContextValue<string[]>["actions"]
      readonly expectedMeta: SelectionCommitContextValue<string[]>["meta"]
    }) {
      const actions = useSelectionCommitActions<string[]>()
      const meta = useSelectionCommitMeta()
      splitActionsMatches = actions === expectedActions
      splitMetaMatches = meta === expectedMeta
      return <SelectionCommitCancel />
    }

    const html = renderToString(<Probe />)
    expect(html).toContain('data-slot="selection-commit-cancel"')
    expect(captured).not.toBeNull()
    expect(captured!.state.committedValue).toEqual([])
    expect(captured!.state.value).toEqual([])
    expect(captured!.state.isEmpty).toBe(true)
    expect(typeof captured!.setCommittedValue).toBe("function")
    expect(splitActionsMatches).toBe(true)
    expect(splitMetaMatches).toBe(true)
  })

  it("falls back cleanly to raw SelectionCommitContext when split contexts are not mounted", () => {
    const html = renderToString(
      <SelectionCommitContext
        value={createContext("staged") as SelectionCommitContextValue}
      >
        <SelectionCommitFooter>
          <SelectionCommitCancel>Dismiss</SelectionCommitCancel>
          <SelectionCommitApply>Save</SelectionCommitApply>
        </SelectionCommitFooter>
      </SelectionCommitContext>,
    )
    expect(html).toContain("Dismiss")
    expect(html).toContain("Save")
  })

  it("derives resetValue (resetValue > defaultValue > emptyValue), canClear, canReset, and discard on SSR", () => {
    let explicitReset: UseSelectionCommitResult<string | null> | null = null
    let defaultFallback: UseSelectionCommitResult<string[]> | null = null
    let controlledNoDefault: UseSelectionCommitResult<string[]> | null = null
    let minBound: UseSelectionCommitResult<string[]> | null = null

    function Probe() {
      explicitReset = useSelectionCommit<string | null>({
        value: "alpha",
        defaultValue: "beta",
        resetValue: null,
        isControlled: true,
        emptyValue: null,
        surface: "popover",
      })
      defaultFallback = useSelectionCommit<string[]>({
        value: ["alpha", "beta"],
        defaultValue: ["alpha"],
        isControlled: true,
        emptyValue: [],
        isEqual: areSetValuesEqual,
        surface: "popover",
      })
      controlledNoDefault = useSelectionCommit<string[]>({
        value: ["alpha"],
        isControlled: true,
        emptyValue: [],
        isEqual: areSetValuesEqual,
        surface: "drawer",
        defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
      })
      minBound = useSelectionCommit<string[]>({
        value: ["alpha", "beta"],
        resetValue: ["alpha"],
        isControlled: true,
        emptyValue: [],
        isEqual: areSetValuesEqual,
        isDraftValid: (draft) => draft.length >= 1,
        surface: "popover",
      })
      return null
    }

    renderToString(<Probe />)

    expect(explicitReset!.state.resetValue).toBeNull()
    expect(explicitReset!.state.canReset).toBe(true)
    expect(explicitReset!.state.canClear).toBe(true)
    expect(typeof explicitReset!.actions.discard).toBe("function")

    expect(defaultFallback!.state.resetValue).toEqual(["alpha"])
    expect(defaultFallback!.state.canReset).toBe(true)
    expect(defaultFallback!.state.canClear).toBe(true)

    // Controlled picker with no resetValue or defaultValue must fall back to emptyValue, NEVER initial value.
    expect(controlledNoDefault!.state.resetValue).toEqual([])
    expect(controlledNoDefault!.state.canReset).toBe(true)
    expect(controlledNoDefault!.state.canClear).toBe(true)

    // When emptyValue is invalid (e.g. minSelection >= 1), canClear is false while canReset stays true for a valid resetValue.
    expect(minBound!.state.canClear).toBe(false)
    expect(minBound!.state.canReset).toBe(true)
  })

  it("derives SelectionCommitClear and SelectionCommitReset disabled states from canClear and canReset rather than isEmpty/isDirty", () => {
    const html = renderToString(
      <SelectionCommitProvider
        value={createContext("staged", {
          isEmpty: false,
          isDirty: false,
          canClear: false,
          canReset: true,
        })}
      >
        <SelectionCommitFooter>
          <SelectionCommitClear />
          <SelectionCommitReset />
        </SelectionCommitFooter>
      </SelectionCommitProvider>,
    )

    expect(html).toMatch(
      /data-slot="selection-commit-clear"[^>]*disabled=""|disabled=""[^>]*data-slot="selection-commit-clear"/,
    )
    expect(html).not.toMatch(
      /data-slot="selection-commit-reset"[^>]*disabled=""|disabled=""[^>]*data-slot="selection-commit-reset"/,
    )
  })

  it("useSelectionCommitOpenChangeBridge guards preventOpen, forwards to bound commit handler, and gates onAfterOpenChange on !isCanceled", () => {
    const onOpenChange = vi.fn()
    const onAfterOpenChange = vi.fn()
    let blockedBridge:
      | UseSelectionCommitOpenChangeBridgeResult<SelectionCommitOpenChangeDetails>
      | undefined
    let activeBridge:
      | UseSelectionCommitOpenChangeBridgeResult<SelectionCommitOpenChangeDetails>
      | undefined

    function Probe() {
      blockedBridge = useSelectionCommitOpenChangeBridge({
        onOpenChange,
        preventOpen: true,
        onAfterOpenChange,
      })
      activeBridge = useSelectionCommitOpenChangeBridge({
        onOpenChange,
        preventOpen: false,
        onAfterOpenChange,
      })
      return null
    }

    renderToString(<Probe />)

    const blockedDetails = makeDetails()
    blockedBridge!.onOverlayOpenChange(true, blockedDetails)
    expect(blockedDetails.isCanceled).toBe(true)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(onAfterOpenChange).not.toHaveBeenCalled()

    const boundCommitSpy = vi.fn()
    const boundCommitHandler: SelectionCommitOpenChangeHandler = (
      nextOpen,
      details,
      notify,
    ) => {
      boundCommitSpy(nextOpen, details)
      notify?.(nextOpen, details)
    }
    activeBridge!.bindCommitOpenChange(boundCommitHandler)

    const openDetails = makeDetails()
    activeBridge!.onOverlayOpenChange(true, openDetails)
    expect(boundCommitSpy).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(true, openDetails)
    expect(onAfterOpenChange).toHaveBeenCalledWith(true, openDetails)

    onAfterOpenChange.mockClear()
    const vetoedDetails = makeDetails("outside-press")
    onOpenChange.mockImplementationOnce(
      (_open: boolean, d: SelectionCommitOpenChangeDetails) => {
        d.cancel()
      },
    )
    activeBridge!.onOverlayOpenChange(false, vetoedDetails)
    expect(vetoedDetails.isCanceled).toBe(true)
    expect(onAfterOpenChange).not.toHaveBeenCalled()
  })

  it("evaluates actions.select(next, { close }) strictly after isDraftValid in immediate mode without affecting 1-arg callers", () => {
    const onValueChange = vi.fn()
    const requestClose = vi.fn()
    let captured: UseSelectionCommitResult<string | null> | null = null

    function Probe() {
      captured = useSelectionCommit<string | null>({
        defaultValue: null,
        emptyValue: null,
        onValueChange,
        surface: "popover",
        defaultCommitMode: IMMEDIATE_COMMIT_DEFAULTS,
        closeOnImmediateSelect: true,
        isDraftValid: (draft) => draft !== "invalid",
        requestClose,
      })
      return null
    }

    renderToString(<Probe />)
    expect(captured).not.toBeNull()

    // Invalid draft with explicit { close: true } must NOT commit or close.
    captured!.actions.select("invalid", { close: true })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(requestClose).not.toHaveBeenCalled()

    // Valid draft with explicit { close: false } commits without closing.
    captured!.actions.select("09:00", { close: false })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("09:00")
    expect(requestClose).not.toHaveBeenCalled()

    // Valid draft with 1-arg call inherits closeOnImmediateSelect: true.
    captured!.actions.select("10:00")
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith("10:00")
    expect(requestClose).toHaveBeenCalledTimes(1)

    // Valid draft with explicit { close: true } commits and closes.
    captured!.actions.select("11:00", { close: true })
    expect(onValueChange).toHaveBeenCalledTimes(3)
    expect(onValueChange).toHaveBeenLastCalledWith("11:00")
    expect(requestClose).toHaveBeenCalledTimes(2)
  })

  it("registers N PendingInputController handles on UseSelectionCommitResult only, preserving exact Object.keys(commit.meta)", () => {
    const onValueChange = vi.fn()
    const requestClose = vi.fn()
    const onCancel = vi.fn()
    const onDirtyDismissAttempt = vi.fn()
    let captured: UseSelectionCommitResult<string | null> | null = null

    function Probe() {
      captured = useSelectionCommit<string | null>({
        defaultValue: "09:00",
        emptyValue: null,
        onValueChange,
        surface: "drawer",
        edge: "bottom",
        defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
        dismissPolicy: "prevent",
        requestClose,
        onCancel,
        onDirtyDismissAttempt,
      })
      return null
    }

    renderToString(<Probe />)
    expect(captured).not.toBeNull()
    expect(Object.keys(captured!.meta)).toEqual(["activeSurface", "edge"])

    const callOrder: string[] = []
    let input1Valid = false
    let input1Dirty = true
    const discard1 = vi.fn(() => {
      input1Dirty = false
      callOrder.push("discard-1")
    })
    const flush1 = vi.fn(() => {
      callOrder.push("flush-1")
      if (!input1Valid) {
        return false
      }
      captured!.actions.select("14:30", { close: false })
      input1Dirty = false
      return true
    })

    const discard2 = vi.fn(() => {
      callOrder.push("discard-2")
    })
    const flush2 = vi.fn(() => {
      callOrder.push("flush-2")
      return true
    })

    const unregister1 = captured!.registerPendingInput({
      flushPendingInput: flush1,
      discardPendingInput: discard1,
      hasDirtyPendingInput: () => input1Dirty,
    })
    const unregister2 = captured!.registerPendingInput({
      flushPendingInput: flush2,
      discardPendingInput: discard2,
      hasDirtyPendingInput: () => false,
    })

    // Exact meta keys stay untouched after registration.
    expect(Object.keys(captured!.meta)).toEqual(["activeSurface", "edge"])
    expect(captured!.hasRegisteredPendingInputs()).toBe(true)
    expect(captured!.hasDirtyPendingInputs()).toBe(true)

    // dismissPolicy="prevent" blocks outside-press when any registered input reports dirty, even before draft changes.
    const preventDetails = makeDetails("outside-press")
    const consumerOnOpenChange = vi.fn()
    captured!.handleOpenChange(false, preventDetails, consumerOnOpenChange)
    expect(preventDetails.isCanceled).toBe(true)
    expect(onDirtyDismissAttempt).toHaveBeenCalledWith(preventDetails)
    expect(consumerOnOpenChange).not.toHaveBeenCalled()
    expect(discard1).not.toHaveBeenCalled()

    // commit() calls flushPendingInput() before reading draft snapshot and aborts on false.
    expect(captured!.actions.commit()).toBe(false)
    expect(flush1).toHaveBeenCalledTimes(1)
    expect(flush2).toHaveBeenCalledTimes(1)
    expect(onValueChange).not.toHaveBeenCalled()
    expect(requestClose).not.toHaveBeenCalled()

    // When all inputs flush validly, commit() reads the flushed draft and commits + closes.
    input1Valid = true
    expect(captured!.actions.commit()).toBe(true)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("14:30")
    expect(requestClose).toHaveBeenCalledTimes(1)

    // discard() and setCommittedValue() invoke discardPendingInput() across all registered inputs.
    captured!.actions.discard()
    expect(discard1).toHaveBeenCalledTimes(1)
    expect(discard2).toHaveBeenCalledTimes(1)

    captured!.setCommittedValue("08:00")
    expect(discard1).toHaveBeenCalledTimes(2)
    expect(discard2).toHaveBeenCalledTimes(2)

    // Consumer onOpenChange veto prevents discarding draft or pending inputs.
    captured!.actions.select("16:00", { close: false })
    const vetoDetails = makeDetails("trigger-press")
    captured!.handleOpenChange(false, vetoDetails, (_open, details) => {
      details.cancel()
    })
    expect(vetoDetails.isCanceled).toBe(true)
    expect(discard1).toHaveBeenCalledTimes(2)
    expect(onCancel).not.toHaveBeenCalled()

    // Unvetoed close discards draft + pending inputs and notifies onCancel.
    const allowDetails = makeDetails("trigger-press")
    captured!.handleOpenChange(false, allowDetails, () => {})
    expect(allowDetails.isCanceled).toBe(false)
    expect(discard1).toHaveBeenCalledTimes(3)
    expect(discard2).toHaveBeenCalledTimes(3)
    expect(onCancel).toHaveBeenCalledWith("16:00", allowDetails)

    unregister1()
    unregister2()
    expect(captured!.hasRegisteredPendingInputs()).toBe(false)
  })

  it("scopes data-selection-commit-discard-input strictly to active input registrations and respects dismissPolicy=commit post-veto ordering", () => {
    const noGuardHtml = renderToString(
      <SelectionCommitProvider value={createContext("staged")}>
        <SelectionCommitFooter>
          <SelectionCommitClear />
          <SelectionCommitReset />
          <SelectionCommitCancel />
          <SelectionCommitApply />
        </SelectionCommitFooter>
      </SelectionCommitProvider>,
    )
    expect(noGuardHtml).not.toContain("data-selection-commit-discard-input")

    const getServerSnapshotSpy = vi.fn(() => true)
    const guardedHtml = renderToString(
      <SelectionCommitProvider
        value={createContext("staged")}
        inputGuard={{
          subscribe: () => () => {},
          getSnapshot: () => true,
          getServerSnapshot: getServerSnapshotSpy,
          hasRegisteredPendingInputs: () => true,
        }}
      >
        <SelectionCommitFooter>
          <SelectionCommitClear />
          <SelectionCommitReset />
          <SelectionCommitCancel />
          <SelectionCommitApply />
        </SelectionCommitFooter>
      </SelectionCommitProvider>,
    )
    // Clear, Reset, and Cancel receive data-selection-commit-discard-input; Apply does not subscribe.
    expect(
      guardedHtml.match(/data-selection-commit-discard-input=""/g),
    ).toHaveLength(3)
    expect(getServerSnapshotSpy).toHaveBeenCalledTimes(3)

    // dismissPolicy="commit" checks !details.isCanceled BEFORE flushing pending inputs
    const onValueChange = vi.fn()
    let captured: UseSelectionCommitResult<string | null> | null = null

    function CommitProbe() {
      captured = useSelectionCommit<string | null>({
        defaultValue: "09:00",
        emptyValue: null,
        onValueChange,
        surface: "drawer",
        defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
        dismissPolicy: "commit",
      })
      return null
    }

    renderToString(<CommitProbe />)
    const flushSpy = vi.fn(() => {
      captured!.actions.select("15:00", { close: false })
      return true
    })
    captured!.registerPendingInput({
      flushPendingInput: flushSpy,
      discardPendingInput: vi.fn(),
    })

    const vetoDetails = makeDetails("outside-press")
    captured!.handleOpenChange(false, vetoDetails, (_open, details) => {
      details.cancel()
    })
    expect(flushSpy).not.toHaveBeenCalled()
    expect(onValueChange).not.toHaveBeenCalled()

    const allowDetails = makeDetails("outside-press")
    captured!.handleOpenChange(false, allowDetails, () => {})
    expect(flushSpy).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith("15:00")
  })

  it("enforces cancelable onValueChange veto ordering before uncontrolled mutation and guards re-entrant transitions", () => {
    const requestClose = vi.fn()
    let shouldReject = true
    let captured: UseSelectionCommitResult<string | null> | null = null

    const onValueChange = vi.fn((next: string | null) => {
      if (shouldReject) {
        return false
      }
      // Re-entrant override when next === "14:00"
      if (next === "14:00") {
        captured!.setCommittedValue("14:30")
      }
    })

    function Probe() {
      captured = useSelectionCommit<string | null>({
        defaultValue: "09:00",
        emptyValue: null,
        onValueChange,
        surface: "popover",
        defaultCommitMode: IMMEDIATE_COMMIT_DEFAULTS,
        closeOnImmediateSelect: true,
        requestClose,
      })
      return null
    }

    renderToString(<Probe />)

    // 1. Vetoed transition returns false: uncontrolled value must NOT mutate and requestClose must NOT run
    captured!.actions.select("12:00")
    expect(onValueChange).toHaveBeenCalledWith("12:00")
    expect(requestClose).not.toHaveBeenCalled()

    // Confirm internal uncontrolled value is still "09:00" by selecting "09:00" (should NOT call onValueChange)
    onValueChange.mockClear()
    captured!.actions.select("09:00", { close: false })
    expect(onValueChange).not.toHaveBeenCalled()

    // 2. Re-entrant mutation inside onValueChange is NOT clobbered by outer select
    shouldReject = false
    captured!.actions.select("14:00")
    expect(onValueChange).toHaveBeenCalledWith("14:00")
    // Because onValueChange re-entrantly called setCommittedValue("14:30"), selecting "14:30" is a no-op
    onValueChange.mockClear()
    captured!.actions.select("14:30", { close: false })
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it("defers controlled open dismissal settlement until open transitions true -> false (W1-b)", () => {
    const onCancel = vi.fn()
    const onValueChange = vi.fn()
    const onDirtyDismissAttempt = vi.fn()
    const discardInput = vi.fn()
    let captured: UseSelectionCommitResult<string | null> | null = null

    function ControlledOpenProbe() {
      captured = useSelectionCommit<string | null>({
        defaultValue: "09:00",
        emptyValue: null,
        open: true,
        isOpenControlled: true,
        onValueChange,
        onCancel,
        onDirtyDismissAttempt,
        surface: "drawer",
        defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
        dismissPolicy: "discard",
      })
      return null
    }

    renderToString(<ControlledOpenProbe />)
    captured!.registerPendingInput({
      flushPendingInput: () => true,
      discardPendingInput: discardInput,
    })

    // Stage a draft and fire a dismissal request while controlled open remains true
    captured!.actions.select("15:00")
    const escapeDetails = makeDetails("escape-key")
    captured!.handleOpenChange(false, escapeDetails, () => {})

    // Parent kept open={true} -> draft & pending inputs MUST NOT be discarded, zero callbacks!
    expect(onCancel).not.toHaveBeenCalled()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onDirtyDismissAttempt).not.toHaveBeenCalled()
    expect(discardInput).not.toHaveBeenCalled()
  })

  it("omits bg-popover on SelectionCommitFooter, removes px-4, and gates the 44x44px touch floor with :where() custom property", () => {
    const html = renderToString(
      <SelectionCommitProvider value={createContext("staged")}>
        <SelectionCommitFooter>
          <SelectionCommitClear />
          <SelectionCommitApply />
        </SelectionCommitFooter>
      </SelectionCommitProvider>,
    )

    const footerTag = /<div[^>]*data-slot="selection-commit-footer"[^>]*>/.exec(
      html,
    )?.[0]
    expect(footerTag).toContain("border-t")
    expect(footerTag).toContain("border-border")
    expect(footerTag).not.toContain("bg-popover")

    const applyTag =
      /<button[^>]*data-slot="selection-commit-apply"[^>]*>/.exec(html)?.[0]
    expect(applyTag).not.toContain("px-4")
    expect(applyTag).toContain("[--selection-commit-action-min:auto]")
    expect(applyTag).toContain(
      "any-pointer-coarse:[--selection-commit-action-min:2.75rem]",
    )
    expect(applyTag).toContain(
      "data-[surface=drawer]:[--selection-commit-action-min:2.75rem]",
    )
    expect(applyTag).toContain(
      "data-[surface=sheet]:[--selection-commit-action-min:2.75rem]",
    )
    expect(applyTag).toContain(
      "[:where(&amp;)]:min-h-(--selection-commit-action-min)",
    )
    expect(applyTag).toContain(
      "[:where(&amp;)]:min-w-(--selection-commit-action-min)",
    )
  })

  it("exposes split SelectionCommitFlagsContext via useSelectionCommitFlags with raw context fallback", () => {
    let providerFlags: SelectionCommitFlags | null = null
    let fallbackFlags: SelectionCommitFlags | null = null

    function FlagsProbe({
      onRead,
    }: {
      readonly onRead: (flags: SelectionCommitFlags) => void
    }) {
      onRead(useSelectionCommitFlags())
      return null
    }

    renderToString(
      <>
        <SelectionCommitProvider
          value={createContext("staged", {
            canCommit: true,
            canClear: false,
            canReset: true,
          })}
        >
          <FlagsProbe
            onRead={(f) => {
              providerFlags = f
            }}
          />
        </SelectionCommitProvider>
        <SelectionCommitContext
          value={
            createContext("immediate", {
              canCommit: false,
              canClear: true,
              canReset: false,
            }) as SelectionCommitContextValue
          }
        >
          <FlagsProbe
            onRead={(f) => {
              fallbackFlags = f
            }}
          />
        </SelectionCommitContext>
      </>,
    )

    expect(providerFlags).toEqual({
      mode: "staged",
      canCommit: true,
      canClear: false,
      canReset: true,
    })
    expect(fallbackFlags).toEqual({
      mode: "immediate",
      canCommit: false,
      canClear: true,
      canReset: false,
    })
  })

  it("uses requestAnimationFrame (never setTimeout) for pending controlled close cleanup and cancels queued frames on new actions", () => {
    const queuedFrames = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    const rafSpy = vi.fn((cb: FrameRequestCallback) => {
      const id = nextFrameId++
      queuedFrames.set(id, cb)
      return id
    })
    const cafSpy = vi.fn((id: number) => {
      queuedFrames.delete(id)
    })
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout")

    vi.stubGlobal("requestAnimationFrame", rafSpy)
    vi.stubGlobal("cancelAnimationFrame", cafSpy)
    try {
      let captured: UseSelectionCommitResult<string | null> | null = null

      function Probe() {
        captured = useSelectionCommit<string | null>({
          defaultValue: "09:00",
          emptyValue: null,
          open: true,
          isOpenControlled: true,
          surface: "drawer",
          defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
          dismissPolicy: "discard",
        })
        return null
      }

      renderToString(<Probe />)
      captured!.actions.select("15:00")
      setTimeoutSpy.mockClear()

      captured!.handleOpenChange(false, makeDetails("escape-key"), () => {})
      expect(setTimeoutSpy).not.toHaveBeenCalled()
      expect(rafSpy).toHaveBeenCalledTimes(1)
      expect(queuedFrames.size).toBe(1)

      // Advancing frame 1 without a new commit queues frame 2 (survives startTransition yields)
      const [firstId, firstCb] = [...queuedFrames.entries()][0]!
      queuedFrames.delete(firstId)
      firstCb(16)
      expect(rafSpy).toHaveBeenCalledTimes(2)
      expect(queuedFrames.size).toBe(1)

      // A new user selection cancels the queued frame 2 immediately
      const secondId = [...queuedFrames.keys()][0]!
      captured!.actions.select("16:00")
      expect(cafSpy).toHaveBeenCalledWith(secondId)
      expect(queuedFrames.size).toBe(0)

      // Re-scheduling and draining both frames clears cleanly without leaking
      captured!.handleOpenChange(false, makeDetails("outside-press"), () => {})
      const [f1Id, f1Cb] = [...queuedFrames.entries()][0]!
      queuedFrames.delete(f1Id)
      f1Cb(32)
      const [f2Id, f2Cb] = [...queuedFrames.entries()][0]!
      queuedFrames.delete(f2Id)
      f2Cb(48)
      expect(queuedFrames.size).toBe(0)
      expect(setTimeoutSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
      setTimeoutSpy.mockRestore()
    }
  })

  it("falls back to queueMicrotask when requestAnimationFrame is undefined so rejected controlled closes clear without leaking", () => {
    const queuedMicrotasks: Array<() => void> = []
    const microtaskSpy = vi.fn((cb: () => void) => {
      queuedMicrotasks.push(cb)
    })
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout")
    const onCancel = vi.fn()
    const onValueChange = vi.fn()
    const onDirtyDismissAttempt = vi.fn()

    vi.stubGlobal("requestAnimationFrame", undefined)
    vi.stubGlobal("queueMicrotask", microtaskSpy)
    try {
      let captured: UseSelectionCommitResult<string | null> | null = null

      function Probe() {
        captured = useSelectionCommit<string | null>({
          defaultValue: "09:00",
          emptyValue: null,
          open: true,
          isOpenControlled: true,
          onCancel,
          onValueChange,
          onDirtyDismissAttempt,
          surface: "drawer",
          defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
          dismissPolicy: "discard",
        })
        return null
      }

      renderToString(<Probe />)
      captured!.actions.select("15:00")
      setTimeoutSpy.mockClear()
      microtaskSpy.mockClear()

      // Rejected controlled close schedules microtask cleanup (never setTimeout)
      captured!.handleOpenChange(false, makeDetails("escape-key"), () => {})
      expect(setTimeoutSpy).not.toHaveBeenCalled()
      expect(microtaskSpy).toHaveBeenCalledTimes(1)
      expect(queuedMicrotasks).toHaveLength(1)

      // Superseding selection cancels the pending microtask cleanup before flush
      captured!.actions.select("16:00")
      queuedMicrotasks.shift()!()

      // Subsequent rejected controlled close schedules a fresh microtask and flushes cleanly
      captured!.handleOpenChange(false, makeDetails("outside-press"), () => {})
      expect(microtaskSpy).toHaveBeenCalledTimes(2)
      queuedMicrotasks.shift()!()
      expect(onCancel).not.toHaveBeenCalled()
      expect(onValueChange).not.toHaveBeenCalled()
      expect(onDirtyDismissAttempt).not.toHaveBeenCalled()
      expect(setTimeoutSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
      setTimeoutSpy.mockRestore()
    }
  })

  it("treats actions.clear() as a strict no-op when clearing is forbidden and discards dirty pending inputs when permitted on an already-empty value", () => {
    const onValueChangeDisabled = vi.fn()
    const onValueChangeInvalid = vi.fn()
    const onValueChangeEmpty = vi.fn()
    let disabledCommit: UseSelectionCommitResult<string | null> | null = null
    let invalidEmptyCommit: UseSelectionCommitResult<string | null> | null =
      null
    let permittedEmptyCommit: UseSelectionCommitResult<string | null> | null =
      null

    function Probe() {
      disabledCommit = useSelectionCommit<string | null>({
        defaultValue: "09:00",
        emptyValue: null,
        canClear: false,
        onValueChange: onValueChangeDisabled,
        surface: "popover",
      })
      invalidEmptyCommit = useSelectionCommit<string | null>({
        defaultValue: "09:00",
        emptyValue: null,
        isDraftValid: (draft) => draft !== null,
        onValueChange: onValueChangeInvalid,
        surface: "popover",
      })
      permittedEmptyCommit = useSelectionCommit<string | null>({
        defaultValue: null,
        emptyValue: null,
        onValueChange: onValueChangeEmpty,
        surface: "popover",
      })
      return null
    }

    renderToString(<Probe />)

    const discardDisabled = vi.fn()
    disabledCommit!.registerPendingInput({
      flushPendingInput: () => true,
      discardPendingInput: discardDisabled,
      hasDirtyPendingInput: () => true,
    })

    const discardInvalid = vi.fn()
    invalidEmptyCommit!.registerPendingInput({
      flushPendingInput: () => true,
      discardPendingInput: discardInvalid,
      hasDirtyPendingInput: () => true,
    })

    const discardPermitted = vi.fn()
    permittedEmptyCommit!.registerPendingInput({
      flushPendingInput: () => true,
      discardPendingInput: discardPermitted,
      hasDirtyPendingInput: () => true,
    })

    // 1. canClear: false -> strict no-op (never discards dirty pending inputs or emits change)
    disabledCommit!.actions.clear()
    expect(discardDisabled).not.toHaveBeenCalled()
    expect(onValueChangeDisabled).not.toHaveBeenCalled()

    // 2. emptyValue fails isDraftValid -> strict no-op (never discards dirty pending inputs or emits change)
    invalidEmptyCommit!.actions.clear()
    expect(discardInvalid).not.toHaveBeenCalled()
    expect(onValueChangeInvalid).not.toHaveBeenCalled()

    // 3. Clearing permitted & value already empty -> discards dirty pending inputs without emitting value change
    permittedEmptyCommit!.actions.clear()
    expect(discardPermitted).toHaveBeenCalledTimes(1)
    expect(onValueChangeEmpty).not.toHaveBeenCalled()
  })

  it("discards flushed pending inputs when dismissPolicy=commit is vetoed by onValueChange returning false", () => {
    const onValueChange = vi.fn(() => false as const)
    const onCancel = vi.fn()
    let captured: UseSelectionCommitResult<string | null> | null = null

    function Probe() {
      captured = useSelectionCommit<string | null>({
        defaultValue: "09:00",
        emptyValue: null,
        onValueChange,
        onCancel,
        surface: "drawer",
        defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
        dismissPolicy: "commit",
      })
      return null
    }

    renderToString(<Probe />)

    let pendingText: string | null = "15:00"
    const discardPendingInput = vi.fn(() => {
      pendingText = null
    })
    const flushPendingInput = vi.fn(() => {
      if (pendingText !== null) {
        captured!.actions.select(pendingText, { close: false })
      }
      return true
    })
    captured!.registerPendingInput({
      flushPendingInput,
      discardPendingInput,
      hasDirtyPendingInput: () => pendingText !== null,
    })

    const dismissDetails = makeDetails("outside-press")
    captured!.handleOpenChange(false, dismissDetails, () => {})

    expect(flushPendingInput).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith("15:00")
    expect(discardPendingInput).toHaveBeenCalledTimes(1)
    expect(pendingText).toBeNull()
    expect(onCancel).not.toHaveBeenCalled()

    // Committed value remains "09:00": selecting "09:00" and committing is a no-op.
    onValueChange.mockClear()
    captured!.actions.select("09:00", { close: false })
    expect(captured!.actions.commit()).toBe(true)
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it("keeps the active flush stable but skips listeners removed during notification", () => {
    let commit: UseSelectionCommitResult<string | null>
    function Probe() {
      commit = useSelectionCommit<string | null>({
        defaultValue: "09:00",
        emptyValue: null,
        surface: "drawer",
      })
      return null
    }
    renderToString(<Probe />)

    const calls: string[] = []
    const listener = vi.fn()
    const { subscribe } = commit!.inputGuard
    const unsubscribeFirst = subscribe(() => {
      unsubscribeSecond()
      subscribe(listener)
    })
    const unsubscribeSecond = subscribe(listener)
    const releaseFirst = commit!.registerPendingInput({
      flushPendingInput() {
        releaseSecond()
        calls.push("first")
        return false
      },
      discardPendingInput: vi.fn(),
    })
    expect(listener).not.toHaveBeenCalled()
    unsubscribeFirst()
    const releaseSecond = commit!.registerPendingInput({
      flushPendingInput() {
        calls.push("second")
        return true
      },
      discardPendingInput: vi.fn(),
    })

    expect(commit!.flushPendingInputs()).toBe(false)
    expect(calls).toEqual(["first", "second"])
    expect(commit!.flushPendingInputs()).toBe(false)
    expect(calls).toEqual(["first", "second", "first"])
    releaseFirst()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it("exposes an external-store SelectionCommitInputGuard notifying strictly on 0 <-> >0 transitions without root hasPendingInputRegistrations state", () => {
    let captured: UseSelectionCommitResult<string | null> | null = null

    function Probe() {
      captured = useSelectionCommit<string | null>({
        defaultValue: "09:00",
        emptyValue: null,
        surface: "drawer",
        edge: "bottom",
        defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
      })
      return null
    }

    renderToString(<Probe />)
    expect(captured).not.toBeNull()
    expect("hasPendingInputRegistrations" in captured!).toBe(false)
    expect("hasPendingInputRegistrations" in captured!.inputGuard).toBe(false)
    expect(Object.keys(captured!.meta)).toEqual(["activeSurface", "edge"])

    const guard = captured!.inputGuard
    expect(guard.getServerSnapshot()).toBe(false)
    expect(guard.getSnapshot()).toBe(false)
    expect(guard.hasRegisteredPendingInputs()).toBe(false)

    const listener = vi.fn()
    const unsubscribe = guard.subscribe(listener)

    // 0 -> 1 notifies once
    const unregister1 = captured!.registerPendingInput({
      flushPendingInput: () => true,
      discardPendingInput: () => {},
    })
    expect(guard.getSnapshot()).toBe(true)
    expect(guard.hasRegisteredPendingInputs()).toBe(true)
    expect(guard.getServerSnapshot()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(1)

    // 1 -> 2 does NOT notify
    const unregister2 = captured!.registerPendingInput({
      flushPendingInput: () => true,
      discardPendingInput: () => {},
    })
    expect(guard.getSnapshot()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)

    // 2 -> 1 does NOT notify
    unregister1()
    expect(guard.getSnapshot()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)

    // 1 -> 0 notifies once
    unregister2()
    expect(guard.getSnapshot()).toBe(false)
    expect(guard.hasRegisteredPendingInputs()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)

    // Idempotent duplicate unregister does NOT notify
    unregister2()
    expect(listener).toHaveBeenCalledTimes(2)

    // Unsubscribed listener receives no further notifications
    unsubscribe()
    const unregister3 = captured!.registerPendingInput({
      flushPendingInput: () => true,
      discardPendingInput: () => {},
    })
    expect(guard.getSnapshot()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(2)
    unregister3()
    expect(guard.getSnapshot()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)

    // Raw SelectionCommitContext fallback renders all action buttons cleanly without SelectionCommitInputGuardContext
    const fallbackHtml = renderToString(
      <SelectionCommitContext
        value={createContext("staged") as SelectionCommitContextValue}
      >
        <SelectionCommitFooter>
          <SelectionCommitClear />
          <SelectionCommitReset />
          <SelectionCommitCancel />
          <SelectionCommitApply />
        </SelectionCommitFooter>
      </SelectionCommitContext>,
    )
    expect(fallbackHtml).toContain('data-slot="selection-commit-clear"')
    expect(fallbackHtml).toContain('data-slot="selection-commit-reset"')
    expect(fallbackHtml).toContain('data-slot="selection-commit-cancel"')
    expect(fallbackHtml).toContain('data-slot="selection-commit-apply"')
    expect(fallbackHtml).not.toContain("data-selection-commit-discard-input")
  })

  it("bypasses staged item dismissal for an explicit close and rolls back a veto or throw", () => {
    let lastId = 0
    const pending = new Set<number>()
    vi.stubGlobal("requestAnimationFrame", () => {
      pending.add(++lastId)
      return lastId
    })
    vi.stubGlobal("cancelAnimationFrame", (id: number) => pending.delete(id))
    try {
      let picker: UseSelectionCommitResult<string | null>
      const notify = vi.fn(
        (_open: boolean, details: SelectionCommitOpenChangeDetails) => {
          expect(pending.size).toBe(1)
          details.cancel()
        },
      )

      function Probe() {
        picker = useSelectionCommit<string | null>({
          emptyValue: null,
          open: true,
          isOpenControlled: true,
          surface: "drawer",
          defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
          closeOnCommit: true,
          requestClose() {
            picker.handleOpenChange(false, makeDetails("item-press"), notify)
          },
        })
        return null
      }

      renderToString(<Probe />)
      picker!.actions.select("09:00")
      expect(picker!.actions.commit()).toBe(true)
      expect(notify).toHaveBeenCalledTimes(1)
      expect(pending.size).toBe(0)

      notify.mockImplementationOnce(() => {
        expect(pending.size).toBe(1)
        throw new Error("consumer failed")
      })
      picker!.actions.select("10:00")
      expect(() => picker.actions.commit()).toThrow("consumer failed")
      expect(pending.size).toBe(0)

      // A veto applies only to its own request, even during reentrant notification.
      for (const outcome of ["veto", "throw"]) {
        notify.mockImplementationOnce((_open, details) => {
          picker.handleOpenChange(false, makeDetails("outside-press"))
          if (outcome === "throw") throw new Error("outer close failed")
          details.cancel()
        })
        picker!.actions.select("11:00")
        if (outcome === "throw") {
          expect(() => picker.actions.commit()).toThrow("outer close failed")
        } else {
          expect(picker!.actions.commit()).toBe(true)
        }
        expect(pending).toEqual(new Set([lastId]))
        picker!.actions.select("12:00")
        expect(pending.size).toBe(0)
      }
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("arms pending controlled close before notifyOpenChange (supporting flushSync) and clears it on cancel or throw for dismissPolicy='commit' and 'discard' (astra:F2)", () => {
    for (const dismissPolicy of ["commit", "discard"] as const) {
      const queuedFrames = new Map<number, FrameRequestCallback>()
      let nextFrameId = 1
      const rafSpy = vi.fn((cb: FrameRequestCallback) => {
        const id = nextFrameId++
        queuedFrames.set(id, cb)
        return id
      })
      const cafSpy = vi.fn((id: number) => {
        queuedFrames.delete(id)
      })

      vi.stubGlobal("requestAnimationFrame", rafSpy)
      vi.stubGlobal("cancelAnimationFrame", cafSpy)
      try {
        let captured: UseSelectionCommitResult<string | null> | null = null

        function Probe() {
          captured = useSelectionCommit<string | null>({
            defaultValue: "09:00",
            emptyValue: null,
            open: true,
            isOpenControlled: true,
            surface: "drawer",
            defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
            dismissPolicy,
          })
          return null
        }

        renderToString(<Probe />)
        captured!.actions.select("15:00")
        rafSpy.mockClear()
        cafSpy.mockClear()

        // 1. Pending close MUST already be armed when notifyOpenChange executes
        //    (so flushSync(() => setOpen(false)) inside notifyOpenChange settles dismissal)
        let armedDuringNotify = false
        captured!.handleOpenChange(false, makeDetails("outside-press"), () => {
          armedDuringNotify = queuedFrames.size === 1
        })
        expect(armedDuringNotify).toBe(true)
        expect(queuedFrames.size).toBe(1)

        // 2. If notifyOpenChange cancels details, the armed pending close is cleared immediately
        captured!.handleOpenChange(
          false,
          makeDetails("escape-key"),
          (_open, details) => {
            expect(queuedFrames.size).toBe(1)
            details.cancel()
          },
        )
        expect(queuedFrames.size).toBe(0)
        expect(cafSpy).toHaveBeenCalled()

        // 3. If notifyOpenChange throws, the armed pending close is cleared before rethrowing
        expect(() =>
          captured!.handleOpenChange(
            false,
            makeDetails("outside-press"),
            () => {
              expect(queuedFrames.size).toBe(1)
              throw new Error("consumer boom")
            },
          ),
        ).toThrow("consumer boom")
        expect(queuedFrames.size).toBe(0)
      } finally {
        vi.unstubAllGlobals()
      }
    }
  })
})
