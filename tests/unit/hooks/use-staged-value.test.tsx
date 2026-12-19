// @vitest-environment jsdom
import { act, createElement, useState } from "react"
import { describe, expect, it, onTestFinished, vi } from "vitest"

import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import {
  useStagedValue,
  type StagedValueOverlayLike,
  type UseStagedValueOptions,
  type UseStagedValueResult,
} from "@/hooks/use-staged-value"
import { createCancelableChangeDetails } from "@/lib/react-utils"
import { createTestRoot, renderHook } from "../../setup/react-client"

function mountStagedValue<T>(
  initialOptions: UseStagedValueOptions<T>,
  renderOptions = (options: UseStagedValueOptions<T>) => options,
) {
  return renderHook(function useValue(options: UseStagedValueOptions<T>) {
    return useStagedValue<T>(renderOptions(options))
  }, initialOptions)
}

describe("useStagedValue — uncontrolled lifecycle", () => {
  it("stages draft edits, tracks isDirty, discards without notifying, commits, and resets", () => {
    const onValueChange = vi.fn()
    const hook = mountStagedValue<string>({
      defaultValue: "all",
      onValueChange,
    })

    expect(hook.current.committed).toBe("all")
    expect(hook.current.draft).toBe("all")
    expect(hook.current.isDirty).toBe(false)

    act(() => {
      hook.current.setDraft("open")
    })
    expect(hook.current.committed).toBe("all")
    expect(hook.current.draft).toBe("open")
    expect(hook.current.isDirty).toBe(true)
    expect(onValueChange).not.toHaveBeenCalled()

    act(() => {
      hook.current.setDraft((prev) => `${prev}:urgent`)
      hook.current.setDraft((prev) => `${prev}:mine`)
    })
    expect(hook.current.draft).toBe("open:urgent:mine")
    expect(hook.current.isDirty).toBe(true)

    act(() => {
      hook.current.discard()
    })
    expect(hook.current.committed).toBe("all")
    expect(hook.current.draft).toBe("all")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).not.toHaveBeenCalled()

    act(() => {
      hook.current.commit()
    })
    expect(onValueChange).not.toHaveBeenCalled()

    act(() => {
      hook.current.setDraft("closed")
    })
    act(() => {
      hook.current.commit()
    })
    expect(hook.current.committed).toBe("closed")
    expect(hook.current.draft).toBe("closed")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("closed")

    act(() => {
      hook.current.setDraft("ignored-draft")
    })
    act(() => {
      hook.current.commit("archived")
    })
    expect(hook.current.committed).toBe("archived")
    expect(hook.current.draft).toBe("archived")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith("archived")

    act(() => {
      hook.current.setDraft("pending")
    })
    act(() => {
      hook.current.reset("all")
    })
    expect(hook.current.committed).toBe("all")
    expect(hook.current.draft).toBe("all")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(3)
    expect(onValueChange).toHaveBeenLastCalledWith("all")

    act(() => {
      hook.current.setDraft("temp")
    })
    act(() => {
      hook.current.reset("all")
    })
    expect(hook.current.committed).toBe("all")
    expect(hook.current.draft).toBe("all")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(3)
  })

  it("supports same-tick setDraft followed immediately by commit()", () => {
    const onValueChange = vi.fn()
    const hook = mountStagedValue<number>({
      defaultValue: 1,
      onValueChange,
    })

    act(() => {
      hook.current.setDraft((n) => n + 4)
      hook.current.commit()
    })

    expect(hook.current.committed).toBe(5)
    expect(hook.current.draft).toBe(5)
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(5)
  })
})

describe("useStagedValue — controlled lifecycle & custom isEqual", () => {
  it("syncs external value updates, isolates setDraft, commits draft or override, and discards to controlled value", () => {
    const onValueChange = vi.fn()
    const hook = mountStagedValue<string>({
      value: "alpha",
      onValueChange,
    })

    expect(hook.current.committed).toBe("alpha")
    expect(hook.current.draft).toBe("alpha")
    expect(hook.current.isDirty).toBe(false)

    act(() => {
      hook.current.setDraft("beta")
    })
    expect(hook.current.committed).toBe("alpha")
    expect(hook.current.draft).toBe("beta")
    expect(hook.current.isDirty).toBe(true)
    expect(onValueChange).not.toHaveBeenCalled()

    // commit() notifies parent; committed stays parent-owned until rerender
    act(() => {
      hook.current.commit()
    })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("beta")
    expect(hook.current.committed).toBe("alpha")

    hook.rerender({ value: "beta", onValueChange })
    expect(hook.current.committed).toBe("beta")
    expect(hook.current.draft).toBe("beta")
    expect(hook.current.isDirty).toBe(false)

    act(() => {
      hook.current.setDraft("gamma")
    })
    expect(hook.current.isDirty).toBe(true)
    act(() => {
      hook.current.discard()
    })
    expect(hook.current.draft).toBe("beta")
    expect(hook.current.committed).toBe("beta")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(1)

    // External value change syncs committed AND draft immediately (even when dirty)
    act(() => {
      hook.current.setDraft("stale-draft")
    })
    expect(hook.current.isDirty).toBe(true)
    hook.rerender({ value: "external-reset", onValueChange })
    expect(hook.current.committed).toBe("external-reset")
    expect(hook.current.draft).toBe("external-reset")
    expect(hook.current.isDirty).toBe(false)

    act(() => {
      hook.current.commit("omega")
    })
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith("omega")
    expect(hook.current.draft).toBe("omega")
    hook.rerender({ value: "omega", onValueChange })
    expect(hook.current.committed).toBe("omega")
    expect(hook.current.isDirty).toBe(false)

    act(() => {
      hook.current.reset("alpha")
    })
    expect(onValueChange).toHaveBeenCalledTimes(3)
    expect(onValueChange).toHaveBeenLastCalledWith("alpha")
    hook.rerender({ value: "alpha", onValueChange })
    expect(hook.current.committed).toBe("alpha")
    expect(hook.current.draft).toBe("alpha")
    expect(hook.current.isDirty).toBe(false)
  })

  it("handles controlled undefined values and explicit commit(undefined) cleanly", () => {
    const onValueChange = vi.fn()
    const hook = mountStagedValue<string | undefined>({
      value: undefined,
      onValueChange,
    })

    expect(hook.current.committed).toBeUndefined()
    expect(hook.current.draft).toBeUndefined()
    expect(hook.current.isDirty).toBe(false)

    hook.rerender({ value: "selected", onValueChange })
    expect(hook.current.committed).toBe("selected")
    expect(hook.current.draft).toBe("selected")

    act(() => {
      hook.current.setDraft("drafted")
    })
    act(() => {
      hook.current.commit(undefined)
    })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(undefined)

    hook.rerender({ value: undefined, onValueChange })
    expect(hook.current.committed).toBeUndefined()
    expect(hook.current.draft).toBeUndefined()
    expect(hook.current.isDirty).toBe(false)
  })

  it("treats a new reference as a controlled change without looping on a fresh array", () => {
    const hook = mountStagedValue<string[]>({ value: [] }, () => ({
      value: [],
    }))
    act(() => hook.current.setDraft(["trial"]))
    expect(hook.current.draft).toEqual([])
    expect(hook.current.isDirty).toBe(false)
  })

  it("keeps a structural draft through equivalent caller and parent updates", () => {
    const isEqual = (a: string[], b: string[]) =>
      a.length === b.length && a.every((value, i) => value === b[i])
    const hook = mountStagedValue<string[]>({ value: [] }, (options) => ({
      value: [...(options.value ?? [])],
      isEqual,
    }))
    act(() => hook.current.setDraft(["todo"]))
    hook.rerender({ value: [] })
    expect(hook.current.draft).toEqual(["todo"])
    expect(hook.current.isDirty).toBe(true)
    hook.rerender({ value: ["done"] })
    expect(hook.current.draft).toEqual(["done"])
    expect(hook.current.isDirty).toBe(false)
    hook.rerender({ value: [] })
    expect(hook.current.draft).toEqual([])
    const stable = mountStagedValue<string[]>({ defaultValue: [] })
    act(() => stable.current.setDraft(["todo"]))
    stable.rerender({ defaultValue: [] })
    expect(stable.current.draft).toEqual(["todo"])
  })

  it("uses custom isEqual for Date timestamps and shallow arrays without redundant notifications", () => {
    const isSameDate = (a: Date | null, b: Date | null): boolean =>
      a === null || b === null ? a === b : a.getTime() === b.getTime()

    const onDateChange = vi.fn()
    const baseMs = Date.UTC(2026, 4, 15)
    const dateHook = mountStagedValue<Date | null>({
      value: new Date(baseMs),
      onValueChange: onDateChange,
      isEqual: isSameDate,
    })

    act(() => {
      dateHook.current.setDraft(new Date(baseMs))
    })
    expect(dateHook.current.isDirty).toBe(false)
    act(() => {
      dateHook.current.commit()
    })
    expect(onDateChange).not.toHaveBeenCalled()

    // In-progress draft survives a parent rerender passing a semantically equal Date
    const editedMs = Date.UTC(2026, 4, 20)
    act(() => {
      dateHook.current.setDraft(new Date(editedMs))
    })
    expect(dateHook.current.isDirty).toBe(true)
    dateHook.rerender({
      value: new Date(baseMs),
      onValueChange: onDateChange,
      isEqual: isSameDate,
    })
    expect(dateHook.current.draft?.getTime()).toBe(editedMs)
    expect(dateHook.current.isDirty).toBe(true)

    const areStringArraysEqual = (
      a: readonly string[],
      b: readonly string[],
    ): boolean => a.length === b.length && a.every((item, i) => item === b[i])

    const onTagsChange = vi.fn()
    const arrayHook = mountStagedValue<readonly string[]>({
      defaultValue: ["a", "b"],
      onValueChange: onTagsChange,
      isEqual: areStringArraysEqual,
    })

    act(() => {
      arrayHook.current.setDraft(["a", "b"])
    })
    expect(arrayHook.current.isDirty).toBe(false)
    act(() => {
      arrayHook.current.commit()
    })
    expect(onTagsChange).not.toHaveBeenCalled()

    act(() => {
      arrayHook.current.setDraft(["a", "b", "c"])
    })
    expect(arrayHook.current.isDirty).toBe(true)
    act(() => {
      arrayHook.current.commit()
    })
    expect(onTagsChange).toHaveBeenCalledTimes(1)
    expect(onTagsChange).toHaveBeenLastCalledWith(["a", "b", "c"])
  })
})

describe("useStagedValue — bindOverlay() & SSR", () => {
  it("discards uncommitted draft on onOpenChangeComplete(false), preserves original callback, and keeps committed values intact", () => {
    const onValueChange = vi.fn()
    const rawOnOpenChangeComplete = vi.fn()
    const hook = mountStagedValue<string>({
      defaultValue: "initial",
      onValueChange,
    })

    const sentinel = { tag: "preserved" }
    const bound = hook.current.bindOverlay({
      meta: sentinel,
      root: {
        onOpenChangeComplete: rawOnOpenChangeComplete,
      },
    })

    expect(bound.meta).toBe(sentinel)

    act(() => {
      hook.current.setDraft("unsaved")
    })
    expect(hook.current.draft).toBe("unsaved")
    expect(hook.current.isDirty).toBe(true)

    act(() => {
      bound.root.onOpenChangeComplete?.(true)
    })
    expect(rawOnOpenChangeComplete).toHaveBeenCalledWith(true)
    expect(hook.current.draft).toBe("unsaved")
    expect(hook.current.isDirty).toBe(true)

    act(() => {
      bound.root.onOpenChangeComplete?.(false)
    })
    expect(rawOnOpenChangeComplete).toHaveBeenCalledWith(false)
    expect(hook.current.committed).toBe("initial")
    expect(hook.current.draft).toBe("initial")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).not.toHaveBeenCalled()

    act(() => {
      hook.current.setDraft("saved")
      hook.current.commit()
    })
    act(() => {
      bound.root.onOpenChangeComplete?.(false)
    })
    expect(hook.current.committed).toBe("saved")
    expect(hook.current.draft).toBe("saved")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("saved")
  })

  it("syncs draft on false -> true open transitions, respects onOpenChange cancellation, and avoids premature exit flash", () => {
    const rawOnOpenChange = vi.fn()
    const rawOnOpenChangeComplete = vi.fn()
    const onValueChange = vi.fn()

    let staged!: UseStagedValueResult<string>
    let bound!: StagedValueOverlayLike

    function BoundHost({ open }: { readonly open: boolean }) {
      staged = useStagedValue<string>({
        defaultValue: "v1",
        onValueChange,
      })
      bound = staged.bindOverlay({
        root: {
          open,
          onOpenChange: rawOnOpenChange,
          onOpenChangeComplete: rawOnOpenChangeComplete,
        },
      })
      return null
    }

    const root = createTestRoot()

    root.render(createElement(BoundHost, { open: false }))
    act(() => {
      staged.setDraft("stale-while-closed")
    })
    expect(staged.draft).toBe("stale-while-closed")

    root.render(createElement(BoundHost, { open: true }))
    expect(staged.draft).toBe("v1")
    expect(staged.isDirty).toBe(false)

    act(() => {
      staged.setDraft("editing")
    })
    root.render(createElement(BoundHost, { open: true }))
    expect(staged.draft).toBe("editing")
    expect(staged.isDirty).toBe(true)

    // Dismissal request via onOpenChange(false) does NOT discard before exit completes
    act(() => {
      bound.root.onOpenChange?.(false, { reason: "outside-press" })
    })
    expect(rawOnOpenChange).toHaveBeenCalledWith(false, {
      reason: "outside-press",
    })
    expect(staged.draft).toBe("editing")

    // Transition open true -> false (exit animation running) still preserves draft
    root.render(createElement(BoundHost, { open: false }))
    expect(staged.draft).toBe("editing")

    rawOnOpenChange.mockImplementationOnce(
      (_nextOpen: boolean, details?: { isCanceled?: boolean }) => {
        if (details) {
          details.isCanceled = true
        }
      },
    )
    act(() => {
      bound.root.onOpenChange?.(true, { isCanceled: false })
    })
    expect(staged.draft).toBe("editing")

    act(() => {
      bound.root.onOpenChange?.(true, { isCanceled: false })
    })
    expect(staged.draft).toBe("v1")
    expect(staged.isDirty).toBe(false)
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it("type-checks structurally with useAdaptiveOverlay() without importing overlay modules in core hook", () => {
    const hook = renderHook(function useBoundOverlay() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "dialog" },
      })
      const staged = useStagedValue({ defaultValue: "all" })
      return staged.bindOverlay(overlay)
    }, undefined)
    expect(hook.current.open).toBe(false)
    expect(hook.current.root.open).toBe(false)
    expect(hook.current.surface).toBe("dialog")
    expect(hook.current.trigger.onClick).toBeTypeOf("function")
    act(() =>
      hook.current.root.onOpenChange(
        true,
        createCancelableChangeDetails({
          reason: "trigger-press",
          event: new Event("change"),
        }),
      ),
    )
    expect(hook.current.open).toBe(true)
  })

  it("avoids cross-component render setState, keeps bindOverlay stable across draft edits, and prunes stale overlay registrars", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    onTestFinished(() => errorSpy.mockRestore())

    let latestStaged!: UseStagedValueResult<string>
    let setChildOpen!: (next: boolean) => void
    const seenBindOverlay: Array<UseStagedValueResult<string>["bindOverlay"]> =
      []

    function ChildBinder({
      bindOverlay,
      openProp,
      initialOpen,
    }: {
      readonly bindOverlay: UseStagedValueResult<string>["bindOverlay"]
      readonly openProp?: boolean | undefined
      readonly initialOpen: boolean
    }) {
      const [localOpen, setLocalOpen] = useState(initialOpen)
      setChildOpen = setLocalOpen
      bindOverlay({ root: { open: openProp ?? localOpen } })
      return null
    }

    function ParentHost({
      openProp,
      initialOpen,
    }: {
      readonly openProp?: boolean | undefined
      readonly initialOpen: boolean
    }) {
      const staged = useStagedValue({ defaultValue: "committed" })
      latestStaged = staged
      seenBindOverlay.push(staged.bindOverlay)
      return createElement(ChildBinder, {
        bindOverlay: staged.bindOverlay,
        openProp,
        initialOpen,
      })
    }

    // 1. Child calling parent's bindOverlay when open starts true: 0 console.error warnings
    const openRoot = createTestRoot()
    openRoot.render(createElement(ParentHost, { initialOpen: true }))
    expect(errorSpy).not.toHaveBeenCalled()

    // 2. Stable bindOverlay identity across setDraft edits
    const initialBind = seenBindOverlay[0]
    act(() => {
      latestStaged.setDraft("draft-1")
    })
    act(() => {
      latestStaged.setDraft("draft-2")
    })
    expect(latestStaged.draft).toBe("draft-2")
    expect(seenBindOverlay.every((fn) => fn === initialBind)).toBe(true)
    openRoot.unmount()

    // 3a. Parent flipping open false -> true passed to child reconciles synchronously with 0 console.error warnings
    const parentFlipRoot = createTestRoot()
    parentFlipRoot.render(
      createElement(ParentHost, { openProp: false, initialOpen: false }),
    )
    act(() => {
      latestStaged.setDraft("stale-parent-open")
    })
    parentFlipRoot.render(
      createElement(ParentHost, { openProp: true, initialOpen: false }),
    )
    expect(latestStaged.draft).toBe("committed")
    expect(latestStaged.isDirty).toBe(false)
    expect(errorSpy).not.toHaveBeenCalled()
    parentFlipRoot.unmount()

    // 3b. Child-owned open flipping false -> true (without parent re-render) reconciles via microtask with 0 warnings
    const flipRoot = createTestRoot()
    flipRoot.render(createElement(ParentHost, { initialOpen: false }))
    act(() => {
      latestStaged.setDraft("stale-while-closed")
    })
    expect(latestStaged.draft).toBe("stale-while-closed")
    await act(async () => {
      setChildOpen(true)
      await Promise.resolve()
    })
    expect(latestStaged.draft).toBe("committed")
    expect(latestStaged.isDirty).toBe(false)
    expect(errorSpy).not.toHaveBeenCalled()
    flipRoot.unmount()

    // 4. Switching bound overlay A -> B prunes A's observeClose registrar
    const observersA = new Set<() => void>()
    const observersB = new Set<() => void>()
    const overlayA: StagedValueOverlayLike = {
      root: {
        onOpenChangeComplete: Object.assign(vi.fn(), {
          observeClose: (cb: () => void) => {
            observersA.add(cb)
            return () => {
              observersA.delete(cb)
            }
          },
        }),
      },
    }
    const overlayB: StagedValueOverlayLike = {
      root: {
        onOpenChangeComplete: Object.assign(vi.fn(), {
          observeClose: (cb: () => void) => {
            observersB.add(cb)
            return () => {
              observersB.delete(cb)
            }
          },
        }),
      },
    }

    function SwitchHost({
      active,
    }: {
      readonly active: StagedValueOverlayLike
    }) {
      const staged = useStagedValue({ defaultValue: "committed" })
      latestStaged = staged
      staged.bindOverlay(active)
      return null
    }

    const switchRoot = createTestRoot()
    switchRoot.render(createElement(SwitchHost, { active: overlayA }))
    expect(observersA.size).toBe(1)
    expect(observersB.size).toBe(0)

    switchRoot.render(createElement(SwitchHost, { active: overlayB }))
    expect(observersA.size).toBe(0)
    expect(observersB.size).toBe(1)

    act(() => {
      latestStaged.setDraft("editing-b")
    })
    act(() => {
      for (const cb of observersA) cb()
    })
    expect(latestStaged.draft).toBe("editing-b")

    act(() => {
      for (const cb of observersB) cb()
    })
    expect(latestStaged.draft).toBe("committed")
  })

  it("resets non-identical custom-equal pre-open drafts symmetrically across controlled open transitions and onOpenChange(true)", () => {
    interface TaggedItem {
      readonly id: number
      readonly tag: string
    }
    const isSameId = (a: TaggedItem, b: TaggedItem) => a.id === b.id
    const committed: TaggedItem = { id: 1, tag: "clean" }

    let staged!: UseStagedValueResult<TaggedItem>
    let bound!: StagedValueOverlayLike

    function ControlledOpenHost({ open }: { readonly open: boolean }) {
      staged = useStagedValue<TaggedItem>({
        value: committed,
        isEqual: isSameId,
      })
      bound = staged.bindOverlay({
        root: {
          open,
          onOpenChange: () => {},
          onOpenChangeComplete: () => {},
        },
      })
      return null
    }

    const root = createTestRoot()

    // 1. Controlled open: false -> true clears a pre-open custom-equal non-identical draft
    root.render(createElement(ControlledOpenHost, { open: false }))
    act(() => {
      staged.setDraft({ id: 1, tag: "dirty" })
    })
    expect(staged.draft).toEqual({ id: 1, tag: "dirty" })
    expect(staged.isDirty).toBe(false)

    root.render(createElement(ControlledOpenHost, { open: true }))
    expect(staged.draft).toBe(committed)
    expect(staged.draft).toEqual({ id: 1, tag: "clean" })

    // 2. Same behavior via onOpenChange(true)
    root.render(createElement(ControlledOpenHost, { open: false }))
    act(() => {
      staged.setDraft({ id: 1, tag: "dirty-via-callback" })
    })
    expect(staged.draft).toEqual({ id: 1, tag: "dirty-via-callback" })

    act(() => {
      bound.root.onOpenChange?.(true, { isCanceled: false })
    })
    expect(staged.draft).toBe(committed)
    expect(staged.draft).toEqual({ id: 1, tag: "clean" })
  })
})
