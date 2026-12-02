import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  IMMEDIATE_COMMIT_DEFAULTS,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitActionsContext,
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitContext,
  SelectionCommitFooter,
  SelectionCommitMetaContext,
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
  type SelectionCommitContextValue,
  type SelectionCommitMeta,
  type UseSelectionCommitOptions,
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
      mode,
      isDirty: true,
      isEmpty: false,
      canCommit: true,
      ...overrides,
    },
    actions: {
      select: () => {},
      commit: () => true,
      clear: () => {},
      reset: () => {},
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

  it("applies 44px coarse-pointer touch targets across all four action buttons even on native surfaces", () => {
    const base = createContext("staged")
    const nativeCtx: SelectionCommitContextValue<string[]> = {
      ...base,
      meta: {
        ...base.meta,
        activeSurface: "native",
        edge: undefined,
      },
    }

    const html = renderToString(
      <SelectionCommitProvider value={nativeCtx}>
        <SelectionCommitFooter>
          <SelectionCommitClear />
          <SelectionCommitReset />
          <SelectionCommitCancel />
          <SelectionCommitApply />
        </SelectionCommitFooter>
      </SelectionCommitProvider>,
    )

    const coarseMinHeightMatches = html.match(/any-pointer-coarse:min-h-11/g)
    expect(coarseMinHeightMatches).toHaveLength(4)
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
    expect(Object.keys(captured!.meta).sort()).toEqual([
      "activeSurface",
      "edge",
    ])
    expect(SelectionCommitActionsContext).toBeDefined()
    expect(SelectionCommitMetaContext).toBeDefined()
  })

  it("narrows SelectionCommitMeta to { activeSurface, edge } and omits initialFocusRef/popupRef from UseSelectionCommitOptions", () => {
    const validMeta: SelectionCommitMeta = {
      activeSurface: "drawer",
      edge: "bottom",
    }
    const invalidMeta: SelectionCommitMeta = {
      activeSurface: "drawer",
      edge: "bottom",
      // @ts-expect-error SelectionCommitMeta only exposes activeSurface and edge
      hasVirtualKeyboardProvider: true,
    }
    const invalidOptions: UseSelectionCommitOptions<string[]> = {
      emptyValue: [],
      surface: "drawer",
      dismissPolicy: "discard",
      // @ts-expect-error UseSelectionCommitOptions no longer accepts initialFocusRef or popupRef
      popupRef: { current: null },
    }

    expect(validMeta).toEqual({ activeSurface: "drawer", edge: "bottom" })
    expect(invalidMeta.activeSurface).toBe("drawer")
    expect(invalidOptions.dismissPolicy).toBe("discard")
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
})
