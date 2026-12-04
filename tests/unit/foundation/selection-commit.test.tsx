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
  useSelectionCommitMeta,
  useSelectionCommitOpenChangeBridge,
  type SelectionCommitContextValue,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitOpenChangeHandler,
  type UseSelectionCommitOpenChangeBridgeResult,
  type UseSelectionCommitResult,
} from "@/components/ui/selection-commit"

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
        <SelectionCommitFooter visibility="always" />
      </SelectionCommitProvider>,
    )
    expect(alwaysHtml).toContain('data-slot="selection-commit-footer"')
    expect(alwaysHtml).toContain("Clear")
    expect(alwaysHtml).toContain("Apply")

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

    const makeDetails = (reason = "trigger-press") => {
      const details = {
        reason,
        isCanceled: false,
        cancel() {
          details.isCanceled = true
        },
      }
      return details
    }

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
})
