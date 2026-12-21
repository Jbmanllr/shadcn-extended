// @vitest-environment jsdom
import {
  act,
  createElement,
  memo,
  startTransition,
  useRef,
  useState,
} from "react"
import { describe, expect, it, vi } from "vitest"

import { Dialog } from "@/components/ui/dialog"
import { Drawer } from "@/components/ui/drawer"
import { Sheet } from "@/components/ui/sheet"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import {
  useDrilldown,
  type DrilldownOverlayBindableProps,
  type UseDrilldownResult,
} from "@/hooks/use-drilldown"

import { createTestRoot, renderHook } from "../../../setup/react-client"

describe("useDrilldown core hook", () => {
  it("initializes with default root view and supports push, no-op duplicate push, pop, popTo, and reset", () => {
    type View = "root" | "notifications" | "quiet-hours" | "security"
    const onStackChange = vi.fn<(next: readonly View[]) => void>()
    const hook = renderHook(useDrilldown<View>, { onStackChange })

    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.currentView).toBe("root")
    expect(hook.current.depth).toBe(0)
    expect(hook.current.canGoBack).toBe(false)
    expect(hook.current.direction).toBe("idle")

    let popped = true
    act(() => {
      popped = hook.current.pop()
    })
    expect(popped).toBe(false)
    expect(hook.current.stack).toEqual(["root"])
    expect(onStackChange).not.toHaveBeenCalled()

    act(() => {
      hook.current.push("root")
    })
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.direction).toBe("idle")
    expect(onStackChange).not.toHaveBeenCalled()

    act(() => {
      hook.current.push("notifications")
    })
    expect(hook.current.stack).toEqual(["root", "notifications"])
    expect(hook.current.currentView).toBe("notifications")
    expect(hook.current.depth).toBe(1)
    expect(hook.current.canGoBack).toBe(true)
    expect(hook.current.direction).toBe("forward")
    expect(onStackChange).toHaveBeenLastCalledWith(["root", "notifications"])

    act(() => {
      hook.current.push("quiet-hours")
    })
    expect(hook.current.stack).toEqual(["root", "notifications", "quiet-hours"])
    expect(hook.current.currentView).toBe("quiet-hours")
    expect(hook.current.depth).toBe(2)
    expect(hook.current.direction).toBe("forward")

    act(() => {
      popped = hook.current.pop()
    })
    expect(popped).toBe(true)
    expect(hook.current.stack).toEqual(["root", "notifications"])
    expect(hook.current.currentView).toBe("notifications")
    expect(hook.current.depth).toBe(1)
    expect(hook.current.direction).toBe("back")

    act(() => {
      hook.current.push("security")
    })
    expect(hook.current.depth).toBe(2)

    act(() => {
      hook.current.popTo(0)
    })
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.currentView).toBe("root")
    expect(hook.current.depth).toBe(0)
    expect(hook.current.canGoBack).toBe(false)
    expect(hook.current.direction).toBe("back")

    act(() => {
      hook.current.push("notifications")
    })
    act(() => {
      hook.current.reset()
    })
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.depth).toBe(0)
    expect(hook.current.direction).toBe("idle")
  })

  it("supports custom defaultView, tracks pure derived lastPoppedView across pop/popTo/reset, and guards cyclic pushes", () => {
    const onStackChange = vi.fn()
    const hook = renderHook(useDrilldown<"home" | "level-1" | "level-2">, {
      defaultView: "home",
      onStackChange,
    })
    expect(hook.current.stack).toEqual(["home"])
    expect(hook.current.currentView).toBe("home")
    expect(hook.current.lastPoppedView).toBeNull()

    act(() => {
      hook.current.push("level-1")
    })
    expect(hook.current.lastPoppedView).toBeNull()
    act(() => {
      hook.current.push("level-2")
    })
    expect(hook.current.lastPoppedView).toBeNull()

    // Cyclic pushes to any existing ancestor in the stack are ignored
    const callsBeforeCyclic = onStackChange.mock.calls.length
    act(() => {
      hook.current.push("home")
      hook.current.push("level-1")
    })
    expect(hook.current.stack).toEqual(["home", "level-1", "level-2"])
    expect(onStackChange).toHaveBeenCalledTimes(callsBeforeCyclic)

    act(() => {
      hook.current.pop()
    })
    expect(hook.current.lastPoppedView).toBe("level-2")
    // Derived state is idempotent on repeated reads
    expect(hook.current.lastPoppedView).toBe("level-2")

    act(() => {
      hook.current.pop()
    })
    expect(hook.current.lastPoppedView).toBe("level-1")
    expect(hook.current.direction).toBe("back")

    // Calling reset() while already at root resets direction and lastPoppedView
    act(() => {
      hook.current.reset()
    })
    expect(hook.current.direction).toBe("idle")
    expect(hook.current.lastPoppedView).toBeNull()

    // popTo(0) from depth 2 reports level-1 as lastPoppedView
    act(() => {
      hook.current.push("level-1")
      hook.current.push("level-2")
    })
    expect(hook.current.lastPoppedView).toBeNull()
    act(() => {
      hook.current.popTo(0)
    })
    expect(hook.current.lastPoppedView).toBe("level-1")
    expect(hook.current.direction).toBe("back")

    act(() => {
      hook.current.push("level-1")
      hook.current.reset()
    })
    expect(hook.current.lastPoppedView).toBeNull()
    expect(hook.current.direction).toBe("idle")
    expect(hook.current.stack).toEqual(["home"])
  })

  it("supports controlled stack mode without mutating internal stack when parent rejects or owns transitions", () => {
    type View = "root" | "a" | "b"
    let controlledStack: readonly View[] = ["root"]
    const onStackChange = vi.fn((next: readonly View[]) => {
      controlledStack = next
    })

    const hook = renderHook(useDrilldown<View>, {
      stack: controlledStack,
      onStackChange,
    })

    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.direction).toBe("idle")

    act(() => {
      hook.current.push("a")
    })
    expect(onStackChange).toHaveBeenLastCalledWith(["root", "a"])
    // Controlled prop has not yet been re-rendered with new stack
    expect(hook.current.stack).toEqual(["root"])

    hook.rerender({ stack: controlledStack, onStackChange })
    expect(hook.current.stack).toEqual(["root", "a"])
    expect(hook.current.depth).toBe(1)
    expect(hook.current.direction).toBe("forward")

    act(() => {
      hook.current.pop()
    })
    expect(onStackChange).toHaveBeenLastCalledWith(["root"])
    hook.rerender({ stack: controlledStack, onStackChange })
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.depth).toBe(0)
    expect(hook.current.direction).toBe("back")

    hook.rerender({ defaultView: "root", stack: [], onStackChange })
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.currentView).toBe("root")
  })

  it("bindOverlay intercepts escape-key and close-watcher at depth > 0 via details.cancel(), allows close at depth === 0, forwards outside-press/close-press, and resets on onOpenChangeComplete(false)", () => {
    const hook = renderHook(useDrilldown<string>, undefined)
    const rawOnOpenChange = vi.fn()
    const rawOnOpenChangeComplete = vi.fn()

    const rawProps = {
      open: true,
      modal: true as const,
      "data-extra": "preserved",
      onOpenChange: rawOnOpenChange,
      onOpenChangeComplete: rawOnOpenChangeComplete,
    }

    act(() => {
      hook.current.push("notifications")
      hook.current.push("quiet-hours")
    })
    expect(hook.current.depth).toBe(2)

    const bound = hook.current.bindOverlay(rawProps)
    expect(bound.open).toBe(true)
    expect(bound.modal).toBe(true)
    expect(bound["data-extra"]).toBe("preserved")

    // Escape at depth 2 cancels overlay close and pops to depth 1
    const cancelEsc = vi.fn()
    act(() => {
      bound.onOpenChange?.(false, { reason: "escape-key", cancel: cancelEsc })
    })
    expect(cancelEsc).toHaveBeenCalledTimes(1)
    expect(rawOnOpenChange).not.toHaveBeenCalled()
    expect(hook.current.stack).toEqual(["root", "notifications"])
    expect(hook.current.depth).toBe(1)

    // CloseWatcher at depth 1 cancels overlay close and pops to depth 0
    const cancelWatcher = vi.fn()
    act(() => {
      bound.onOpenChange?.(false, {
        reason: "close-watcher",
        cancel: cancelWatcher,
      })
    })
    expect(cancelWatcher).toHaveBeenCalledTimes(1)
    expect(rawOnOpenChange).not.toHaveBeenCalled()
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.depth).toBe(0)

    // Escape at depth 0 is NOT intercepted — forwards to overlay root
    const cancelRootEsc = vi.fn()
    act(() => {
      bound.onOpenChange?.(false, {
        reason: "escape-key",
        cancel: cancelRootEsc,
      })
    })
    expect(cancelRootEsc).not.toHaveBeenCalled()
    expect(rawOnOpenChange).toHaveBeenCalledTimes(1)
    expect(rawOnOpenChange).toHaveBeenLastCalledWith(false, {
      reason: "escape-key",
      cancel: cancelRootEsc,
    })

    // Push again and verify outside-press / close-press at depth > 0 are forwarded WITHOUT resetting yet
    act(() => {
      hook.current.push("notifications")
    })
    expect(hook.current.depth).toBe(1)

    const cancelOutside = vi.fn()
    act(() => {
      bound.onOpenChange?.(false, {
        reason: "outside-press",
        cancel: cancelOutside,
      })
    })
    expect(cancelOutside).not.toHaveBeenCalled()
    expect(rawOnOpenChange).toHaveBeenCalledTimes(2)
    // Stack MUST NOT reset before exit animation completes
    expect(hook.current.depth).toBe(1)

    const cancelClosePress = vi.fn()
    act(() => {
      bound.onOpenChange?.(false, {
        reason: "close-press",
        cancel: cancelClosePress,
      })
    })
    expect(cancelClosePress).not.toHaveBeenCalled()
    expect(rawOnOpenChange).toHaveBeenCalledTimes(3)
    expect(hook.current.depth).toBe(1)

    act(() => {
      bound.onOpenChangeComplete?.(true)
    })
    expect(rawOnOpenChangeComplete).toHaveBeenCalledWith(true)
    expect(hook.current.depth).toBe(1)

    act(() => {
      bound.onOpenChangeComplete?.(false)
    })
    expect(rawOnOpenChangeComplete).toHaveBeenCalledWith(false)
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.depth).toBe(0)
    expect(hook.current.direction).toBe("idle")
  })

  it("respects resetOnClose: false when onOpenChangeComplete(false) fires", () => {
    const hook = renderHook(useDrilldown<string>, { resetOnClose: false })
    const rawOnOpenChangeComplete = vi.fn()
    const bound = hook.current.bindOverlay({
      onOpenChangeComplete: rawOnOpenChangeComplete,
    })

    act(() => {
      hook.current.push("notifications")
    })
    expect(hook.current.depth).toBe(1)

    act(() => {
      bound.onOpenChangeComplete?.(false)
    })
    expect(rawOnOpenChangeComplete).toHaveBeenCalledWith(false)
    expect(hook.current.stack).toEqual(["root", "notifications"])
    expect(hook.current.depth).toBe(1)
  })

  it("type-checks structurally with useAdaptiveOverlay().root and stock Dialog, Sheet, and Drawer props", () => {
    const bound = renderHook(function useBoundOverlays() {
      const overlay = useAdaptiveOverlay({ nativeSurface: "dialog" })
      const drilldown = useDrilldown()
      const boundOverlayRoot = drilldown.bindOverlay(overlay.root)
      const boundRawDialog = drilldown.bindOverlay({
        open: true,
        onOpenChange: (_open: boolean) => {},
      })
      return [
        createElement(Dialog, boundOverlayRoot),
        createElement(Sheet, boundOverlayRoot),
        createElement(Drawer, {
          ...boundOverlayRoot,
          swipeDirection: overlay.drawerSwipeDirection,
        }),
        createElement(Dialog, boundRawDialog),
      ] as const
    }, undefined)
    const [dialog, sheet, drawer, rawDialog] = bound.current
    expect(dialog.props.open).toBe(false)
    expect(sheet.props.open).toBe(false)
    expect(drawer.props.open).toBe(false)
    expect(rawDialog.props.open).toBe(true)
  })

  it("supports registerBackGuard and requestBack vetoes while keeping pop() and popTo() unconditional", () => {
    const hook = renderHook(useDrilldown<"root" | "a" | "b">, undefined)
    const order: string[] = []
    const trigger = document.createElement("button")
    const nativeEvent = new KeyboardEvent("keydown", { key: "Escape" })

    // At depth 0, requestBack returns false without invoking registered guards
    const rootGuard = vi.fn(() => {
      order.push("rootGuard")
    })
    const unregisterRootGuard = hook.current.registerBackGuard(rootGuard)
    let result = true
    act(() => {
      result = hook.current.requestBack()
    })
    expect(result).toBe(false)
    expect(rootGuard).not.toHaveBeenCalled()
    unregisterRootGuard()

    act(() => {
      hook.current.push("a")
      hook.current.push("b")
    })
    expect(hook.current.stack).toEqual(["root", "a", "b"])

    // Multiple guards run FIFO; details.cancel() vetoes and short-circuits later guards
    let seenDetails: {
      reason: string
      event: Event
      trigger?: Element
      isPropagationAllowed: boolean
    } | null = null
    const unregisterFirst = hook.current.registerBackGuard((details) => {
      order.push("first")
      details.allowPropagation()
      seenDetails = {
        reason: details.reason,
        event: details.event,
        trigger: details.trigger,
        isPropagationAllowed: details.isPropagationAllowed,
      }
      details.cancel()
    })
    const secondGuard = vi.fn(() => {
      order.push("second")
    })
    const unregisterSecond = hook.current.registerBackGuard(secondGuard)

    act(() => {
      result = hook.current.requestBack({
        reason: "escape-key",
        event: nativeEvent,
        trigger,
      })
    })
    expect(result).toBe(false)
    expect(order).toEqual(["first"])
    expect(secondGuard).not.toHaveBeenCalled()
    expect(seenDetails).toEqual({
      reason: "escape-key",
      event: nativeEvent,
      trigger,
      isPropagationAllowed: true,
    })
    expect(hook.current.stack).toEqual(["root", "a", "b"])

    // Returning false also vetoes; duplicate registrations of the same function use distinct tokens
    unregisterFirst()
    unregisterSecond()
    const sharedCalls: number[] = []
    const sharedVeto = () => {
      sharedCalls.push(1)
      return false
    }
    const unregisterA = hook.current.registerBackGuard(sharedVeto)
    const unregisterB = hook.current.registerBackGuard(sharedVeto)
    unregisterA()

    act(() => {
      result = hook.current.requestBack()
    })
    expect(result).toBe(false)
    expect(sharedCalls).toHaveLength(1)
    expect(hook.current.stack).toEqual(["root", "a", "b"])

    // bindOverlay cancels host close FIRST and honors registered back guards
    const hostCancel = vi.fn()
    const hostOnOpenChange = vi.fn()
    const bound = hook.current.bindOverlay({ onOpenChange: hostOnOpenChange })
    act(() => {
      bound.onOpenChange?.(false, {
        reason: "escape-key",
        event: nativeEvent,
        trigger,
        cancel: hostCancel,
      })
    })
    expect(hostCancel).toHaveBeenCalledTimes(1)
    expect(hostOnOpenChange).not.toHaveBeenCalled()
    expect(hook.current.stack).toEqual(["root", "a", "b"])

    // Programmatic pop() and popTo() bypass user back guards unconditionally
    act(() => {
      result = hook.current.pop()
    })
    expect(result).toBe(true)
    expect(hook.current.stack).toEqual(["root", "a"])

    act(() => {
      hook.current.push("b")
    })
    act(() => {
      hook.current.popTo(0)
    })
    expect(hook.current.stack).toEqual(["root"])

    // Removing last veto allows requestBack() to pop cleanly
    unregisterB()
    act(() => {
      hook.current.push("a")
    })
    act(() => {
      result = hook.current.requestBack()
    })
    expect(result).toBe(true)
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.lastPoppedView).toBe("a")

    // If an earlier guard unregisters a later guard during requestBack, the later guard is skipped
    act(() => {
      hook.current.push("a")
    })
    const skippedGuard = vi.fn(() => false)
    let unregisterLater: () => void = () => {}
    const unregisterEarly = hook.current.registerBackGuard(() => {
      unregisterLater()
    })
    unregisterLater = hook.current.registerBackGuard(skippedGuard)
    act(() => {
      result = hook.current.requestBack()
    })
    expect(result).toBe(true)
    expect(skippedGuard).not.toHaveBeenCalled()
    expect(hook.current.stack).toEqual(["root"])
    unregisterEarly()
  })

  it("deduplicates observeClose across multi-branch bindOverlay calls and registers 0 observers when resetOnClose is false", () => {
    const observers = new Set<() => void>()
    const observeClose = vi.fn((cb: () => void) => {
      observers.add(cb)
      return () => {
        observers.delete(cb)
      }
    })
    const complete = Object.assign(vi.fn(), { observeClose })

    const onStackChange = vi.fn()
    renderHook(() => {
      const drilldown = useDrilldown<string>({
        stack: ["root", "notifications"],
        onStackChange,
        resetOnClose: true,
      })
      // Simulate 3 <Adaptive> surface branches calling bindOverlay(overlay.root) in one render
      drilldown.bindOverlay({ onOpenChangeComplete: complete })
      drilldown.bindOverlay({ onOpenChangeComplete: complete })
      drilldown.bindOverlay({ onOpenChangeComplete: complete })
      return drilldown
    }, undefined)

    expect(observeClose).toHaveBeenCalledTimes(1)
    expect(observers.size).toBe(1)
    act(() => {
      for (const cb of observers) cb()
    })
    expect(onStackChange).toHaveBeenCalledTimes(1)
    expect(onStackChange).toHaveBeenLastCalledWith(["root"])

    // resetOnClose: false registers 0 close observers
    const disabledObservers = new Set<() => void>()
    const disabledObserveClose = vi.fn((cb: () => void) => {
      disabledObservers.add(cb)
    })
    const disabledComplete = Object.assign(vi.fn(), {
      observeClose: disabledObserveClose,
    })
    renderHook(() => {
      const drilldown = useDrilldown<string>({
        defaultView: "root",
        resetOnClose: false,
      })
      drilldown.bindOverlay({ onOpenChangeComplete: disabledComplete })
      return drilldown
    }, undefined)
    expect(disabledObserveClose).not.toHaveBeenCalled()
    expect(disabledObservers.size).toBe(0)
  })

  it("handles controlled reset, ignored reset cleanup, custom stack[0], at-root reset, and controlled lastPoppedView", () => {
    type View = "root" | "products" | "tools" | "sdk"
    const stackChanges = vi.fn<(next: readonly View[]) => void>()

    function useControlledHarness(options: {
      readonly initialStack: readonly View[]
      readonly acceptChanges: boolean
    }) {
      const [stack, setStack] = useState<readonly View[]>(options.initialStack)
      const drilldown = useDrilldown<View>({
        defaultView: "root",
        stack,
        onStackChange(next) {
          stackChanges(next)
          if (options.acceptChanges) {
            setStack(next)
          }
        },
      })
      return { drilldown, setStack }
    }

    // 1. Custom stack[0] ("products") is preserved on reset() and reports direction: "idle"
    const accepted = renderHook(useControlledHarness, {
      initialStack: ["products", "tools", "sdk"],
      acceptChanges: true,
    })
    act(() => {
      accepted.current.drilldown.reset()
    })
    expect(stackChanges).toHaveBeenLastCalledWith(["products"])
    expect(accepted.current.drilldown.stack).toEqual(["products"])
    expect(accepted.current.drilldown.direction).toBe("idle")
    expect(accepted.current.drilldown.lastPoppedView).toBeNull()

    // 2. Pop sets direction: "back" and lastPoppedView, then reset() at root clears both
    act(() => {
      accepted.current.drilldown.push("tools")
    })
    expect(accepted.current.drilldown.stack).toEqual(["products", "tools"])
    expect(accepted.current.drilldown.direction).toBe("forward")
    expect(accepted.current.drilldown.lastPoppedView).toBeNull()

    // Cyclic push is ignored in controlled mode too
    const callsBeforeCyclic = stackChanges.mock.calls.length
    act(() => {
      accepted.current.drilldown.push("products")
    })
    expect(stackChanges).toHaveBeenCalledTimes(callsBeforeCyclic)

    act(() => {
      accepted.current.drilldown.pop()
    })
    expect(accepted.current.drilldown.stack).toEqual(["products"])
    expect(accepted.current.drilldown.direction).toBe("back")
    expect(accepted.current.drilldown.lastPoppedView).toBe("tools")

    const callsBeforeAtRootReset = stackChanges.mock.calls.length
    act(() => {
      accepted.current.drilldown.reset()
    })
    expect(stackChanges).toHaveBeenCalledTimes(callsBeforeAtRootReset)
    expect(accepted.current.drilldown.direction).toBe("idle")
    expect(accepted.current.drilldown.lastPoppedView).toBeNull()

    // 3. Ignored controlled reset() clears pendingControlledReset after commit so a later pop is "back"
    const ignored = renderHook(useControlledHarness, {
      initialStack: ["root", "products"],
      acceptChanges: false,
    })
    act(() => {
      ignored.current.drilldown.reset()
    })
    expect(ignored.current.drilldown.stack).toEqual(["root", "products"])

    // Later external pop to ["root"] MUST classify as "back" with lastPoppedView: "products", not "idle"
    act(() => {
      ignored.current.setStack(["root"])
    })
    expect(ignored.current.drilldown.stack).toEqual(["root"])
    expect(ignored.current.drilldown.direction).toBe("back")
    expect(ignored.current.drilldown.lastPoppedView).toBe("products")
  })

  it("prunes stale observeClose registrars when switching overlays and subscribes when resetOnClose flips false -> true with a memoized child", () => {
    const observersA = new Set<() => void>()
    const observersB = new Set<() => void>()
    const rootA: DrilldownOverlayBindableProps = {
      onOpenChangeComplete: Object.assign(vi.fn(), {
        observeClose: (cb: () => void) => {
          observersA.add(cb)
          return () => {
            observersA.delete(cb)
          }
        },
      }),
    }
    const rootB: DrilldownOverlayBindableProps = {
      onOpenChangeComplete: Object.assign(vi.fn(), {
        observeClose: (cb: () => void) => {
          observersB.add(cb)
          return () => {
            observersB.delete(cb)
          }
        },
      }),
    }

    let latestDrilldown!: UseDrilldownResult<string>

    function SwitchHost({
      activeRoot,
    }: {
      readonly activeRoot: DrilldownOverlayBindableProps
    }) {
      const drilldown = useDrilldown<string>()
      latestDrilldown = drilldown
      drilldown.bindOverlay(activeRoot)
      return null
    }

    const switchRoot = createTestRoot()
    switchRoot.render(createElement(SwitchHost, { activeRoot: rootA }))
    expect(observersA.size).toBe(1)
    expect(observersB.size).toBe(0)

    switchRoot.render(createElement(SwitchHost, { activeRoot: rootB }))
    expect(observersA.size).toBe(0)
    expect(observersB.size).toBe(1)

    act(() => {
      latestDrilldown.push("sub-b")
    })
    act(() => {
      for (const cb of observersA) cb()
    })
    expect(latestDrilldown.stack).toEqual(["root", "sub-b"])

    act(() => {
      for (const cb of observersB) cb()
    })
    expect(latestDrilldown.stack).toEqual(["root"])
    switchRoot.unmount()

    // Toggling resetOnClose: false -> true without memoized child re-calling bindOverlay
    const toggleObservers = new Set<() => void>()
    const toggleRootProps: DrilldownOverlayBindableProps = {
      onOpenChangeComplete: Object.assign(vi.fn(), {
        observeClose: (cb: () => void) => {
          toggleObservers.add(cb)
          return () => {
            toggleObservers.delete(cb)
          }
        },
      }),
    }

    let childRenders = 0
    const seenBindOverlay: Array<UseDrilldownResult<string>["bindOverlay"]> = []
    const MemoBinder = memo(function MemoBinder({
      bindOverlay,
    }: {
      readonly bindOverlay: UseDrilldownResult<string>["bindOverlay"]
    }) {
      childRenders += 1
      bindOverlay(toggleRootProps)
      return null
    })

    function ToggleHost({ resetOnClose }: { readonly resetOnClose: boolean }) {
      const drilldown = useDrilldown<string>({ resetOnClose })
      latestDrilldown = drilldown
      seenBindOverlay.push(drilldown.bindOverlay)
      return createElement(MemoBinder, { bindOverlay: drilldown.bindOverlay })
    }

    const toggleRoot = createTestRoot()
    toggleRoot.render(createElement(ToggleHost, { resetOnClose: false }))
    expect(childRenders).toBe(1)
    expect(toggleObservers.size).toBe(0)

    act(() => {
      latestDrilldown.push("details")
    })
    toggleRoot.render(createElement(ToggleHost, { resetOnClose: true }))
    expect(childRenders).toBe(1)
    expect(seenBindOverlay[seenBindOverlay.length - 1]).toBe(seenBindOverlay[0])
    expect(toggleObservers.size).toBe(1)

    act(() => {
      for (const cb of toggleObservers) cb()
    })
    expect(latestDrilldown.stack).toEqual(["root"])
  })

  it("preserves idle direction on controlled reset() across intermediate parent commits and startTransition stack delivery without misclassifying ignored resets", () => {
    type View = "root" | "a" | "b"
    let latest!: UseDrilldownResult<View>
    let deliverDeferred!: () => void

    function DeferredResetHarness() {
      const [stack, setStack] = useState<readonly View[]>(["root", "a"])
      const [tick, setTick] = useState(0)
      const pendingStackRef = useRef<readonly View[] | null>(null)

      deliverDeferred = () => {
        if (pendingStackRef.current !== null) {
          const next = pendingStackRef.current
          pendingStackRef.current = null
          setStack(next)
        }
      }

      latest = useDrilldown<View>({
        stack,
        onStackChange(next) {
          pendingStackRef.current = next
          setTick((value) => value + 1)
        },
      })
      return createElement("div", { "data-tick": tick }, latest.currentView)
    }

    const deferredRoot = createTestRoot()
    deferredRoot.render(createElement(DeferredResetHarness))
    expect(latest.stack).toEqual(["root", "a"])

    act(() => {
      latest.reset()
    })
    // Intermediate unrelated commit happened before stack updated
    expect(latest.stack).toEqual(["root", "a"])

    act(() => {
      deliverDeferred()
    })
    expect(latest.stack).toEqual(["root"])
    expect(latest.direction).toBe("idle")
    expect(latest.lastPoppedView).toBeNull()

    // Also verify urgent state + startTransition(() => setStack(next))
    let transitionLatest!: UseDrilldownResult<View>
    function TransitionResetHarness() {
      const [stack, setStack] = useState<readonly View[]>(["root", "a", "b"])
      const [closing, setClosing] = useState(false)
      transitionLatest = useDrilldown<View>({
        stack,
        onStackChange(next) {
          setClosing(true)
          startTransition(() => {
            setStack(next)
          })
        },
      })
      return createElement("div", { "data-closing": String(closing) })
    }

    const transitionRoot = createTestRoot()
    transitionRoot.render(createElement(TransitionResetHarness))
    act(() => {
      transitionLatest.reset()
    })
    expect(transitionLatest.stack).toEqual(["root"])
    expect(transitionLatest.direction).toBe("idle")
    expect(transitionLatest.lastPoppedView).toBeNull()
  })
})
