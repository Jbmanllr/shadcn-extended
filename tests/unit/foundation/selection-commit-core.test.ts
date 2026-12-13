import fs from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"

import {
  areDateRangesEqual,
  areDatesEqual,
  areSetValuesEqual,
  areValuesEqual,
  createPendingInputRegistry,
  createSelectionEquality,
  IMMEDIATE_COMMIT_DEFAULTS,
  isUpdater,
  resolveCommitMode,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
} from "@/lib/selection-commit-core"

describe("selection-commit-core", () => {
  it("ignores an old cleanup after the same pending input registers again", () => {
    const registry = createPendingInputRegistry()
    const input = {
      flushPendingInput: vi.fn(() => false),
      discardPendingInput: vi.fn(),
    }
    const release = registry.registerPendingInput(input)
    const releaseDuplicate = registry.registerPendingInput(input)
    release()
    const releaseCurrent = registry.registerPendingInput(input)
    const listener = vi.fn()
    const unsubscribe = registry.inputGuard.subscribe(listener)

    release()
    releaseDuplicate()
    expect(registry.flushPendingInputs()).toBe(false)
    expect(input.flushPendingInput).toHaveBeenCalledOnce()
    expect(listener).not.toHaveBeenCalled()
    releaseCurrent()
    expect(registry.hasRegisteredPendingInputs()).toBe(false)
    expect(listener).toHaveBeenCalledOnce()
    unsubscribe()
  })

  it("resolves immediate and staged commit modes across surfaces without depending on responsive-engine", () => {
    expect(resolveCommitMode(undefined, "popover")).toBe("immediate")
    expect(
      resolveCommitMode(undefined, "drawer", STAGED_ADAPTED_COMMIT_DEFAULTS),
    ).toBe("staged")
    expect(
      resolveCommitMode(undefined, "sheet", STAGED_ADAPTED_COMMIT_DEFAULTS),
    ).toBe("staged")
    expect(
      resolveCommitMode(undefined, "popover", STAGED_ADAPTED_COMMIT_DEFAULTS),
    ).toBe("immediate")
    expect(resolveCommitMode("staged", "popover")).toBe("staged")
    expect(
      resolveCommitMode(
        { drawer: "staged" },
        "drawer",
        IMMEDIATE_COMMIT_DEFAULTS,
      ),
    ).toBe("staged")
    expect(
      resolveCommitMode(
        { drawer: "staged" },
        "sheet",
        IMMEDIATE_COMMIT_DEFAULTS,
      ),
    ).toBe("immediate")

    const source = fs.readFileSync(
      path.resolve("registry/core/lib/selection-commit-core.ts"),
      "utf8",
    )
    expect(source).not.toContain("@/lib/responsive-engine")
    expect(source).toContain("@/lib/runtime-primitives")
  })

  it("compares scalars, multi-select arrays, dates, and date ranges accurately", () => {
    expect(areValuesEqual(NaN, NaN)).toBe(true)
    expect(areValuesEqual(0, -0)).toBe(false)
    expect(isUpdater((n: number) => n + 1)).toBe(true)
    expect(isUpdater(5)).toBe(false)

    expect(areSetValuesEqual(["a", "b"], ["b", "a"])).toBe(true)
    expect(areSetValuesEqual(["a", "a"], ["a", "b"])).toBe(false)
    expect(areSetValuesEqual([1, 1, 2], [1, 2, 2])).toBe(false)
    expect(areSetValuesEqual([1, 1, 2], [1, 2, 2], Object.is)).toBe(false)
    expect(areSetValuesEqual([1, 2, 1], [1, 1, 2])).toBe(true)
    expect(areSetValuesEqual([1, 2, 1], [1, 1, 2], Object.is)).toBe(true)
    // SameValueZero consistency across length-1 and length>=2 default paths
    expect(areSetValuesEqual([-0], [0])).toBe(true)
    expect(areSetValuesEqual([0], [-0])).toBe(true)
    expect(areSetValuesEqual([-0, 1], [0, 1])).toBe(true)
    expect(areSetValuesEqual([NaN], [NaN])).toBe(true)
    expect(areSetValuesEqual([NaN, 1], [1, NaN])).toBe(true)
    expect(areSetValuesEqual([-0], [0], Object.is)).toBe(false)
    expect(
      areSetValuesEqual(
        [{ id: 1 }, { id: 2 }],
        [{ id: 2 }, { id: 1 }],
        (a, b) => a.id === b.id,
      ),
    ).toBe(true)

    const multiEq = createSelectionEquality<readonly string[]>(true)
    expect(multiEq(["x", "y"], ["y", "x"])).toBe(true)
    expect(multiEq(["x"], ["y"])).toBe(false)

    const d1 = new Date("2026-06-15T10:00:00Z")
    const d2 = new Date("2026-06-15T10:00:00Z")
    const d3 = new Date("2026-06-16T10:00:00Z")
    expect(areDatesEqual(d1, d2)).toBe(true)
    expect(areDatesEqual(d1, d3)).toBe(false)
    expect(areDatesEqual(null, undefined)).toBe(false)
    expect(areDateRangesEqual({ from: d1, to: d3 }, { from: d2, to: d3 })).toBe(
      true,
    )
    expect(areDateRangesEqual({ from: d1, to: d2 }, { from: d1, to: d3 })).toBe(
      false,
    )
  })
})
