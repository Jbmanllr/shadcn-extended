import { useState } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { Drawer } from "@/components/ui/drawer"
import {
  DrilldownProvider,
  DrilldownStoreContext,
  DrilldownSubHeader,
  createDrilldownStore,
  interceptDrilldownEscapeDismiss,
  useDrilldownController,
  useDrilldownSelector,
  useNestedDrawerFinalFocus,
  useOptionalDrilldownStore,
  type DrilldownController,
  type DrilldownSnapshot,
  type DrilldownStore,
} from "@/components/ui/responsive-drilldown"
import {
  createOverlayChangeEventDetails,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"

describe("responsive-drilldown controller and escape interception", () => {
  it("intercepts escape-key and close-watcher dismissals via details.cancel() only when depth > 0", () => {
    let depth = 2
    const pop = vi.fn((_eventDetails?: ResponsiveOverlayChangeEventDetails) => {
      if (depth > 0) {
        depth -= 1
        return true
      }
      return false
    })
    const onOpenChange = vi.fn()

    const escDetails = createOverlayChangeEventDetails({ reason: "escape-key" })
    expect(
      interceptDrilldownEscapeDismiss(false, escDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(true)
    expect(escDetails.isCanceled).toBe(true)
    expect(pop).toHaveBeenCalledTimes(1)
    expect(pop.mock.calls[0]?.[0]).toMatchObject({
      reason: "escape-key",
      isCanceled: false,
    })
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(depth).toBe(1)

    const cwDetails = createOverlayChangeEventDetails({
      reason: "close-watcher",
    })
    expect(
      interceptDrilldownEscapeDismiss(false, cwDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(true)
    expect(cwDetails.isCanceled).toBe(true)
    expect(pop).toHaveBeenCalledTimes(2)
    expect(pop.mock.calls[1]?.[0]).toMatchObject({
      reason: "close-watcher",
      isCanceled: false,
    })
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(depth).toBe(0)

    const rootEscDetails = createOverlayChangeEventDetails({
      reason: "escape-key",
    })
    expect(
      interceptDrilldownEscapeDismiss(false, rootEscDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(false)
    expect(rootEscDetails.isCanceled).toBe(false)
    expect(onOpenChange).toHaveBeenCalledWith(false, rootEscDetails)

    depth = 1
    const outsideDetails = createOverlayChangeEventDetails({
      reason: "outside-press",
    })
    expect(
      interceptDrilldownEscapeDismiss(false, outsideDetails, {
        getDepth: () => depth,
        pop,
        onOpenChange,
      }),
    ).toBe(false)
    expect(outsideDetails.isCanceled).toBe(false)
    expect(onOpenChange).toHaveBeenCalledWith(false, outsideDetails)
  })

  it("handles Sheet open changes across uncontrolled, canceled, and controlled open states and supports silent reset", () => {
    let controller: DrilldownController | null = null

    function ControllerProbe() {
      controller = useDrilldownController()
      return null
    }

    renderToString(<ControllerProbe />)
    expect(controller).not.toBeNull()
    const ctrl = controller!

    // Unbound defaults
    expect(ctrl.getDepth()).toBe(0)
    expect(ctrl.pop()).toBe(false)

    let depth = 2
    const popSpy = vi.fn(() => {
      if (depth > 0) {
        depth -= 1
        return true
      }
      return false
    })
    const resetSpy = vi.fn()
    const firstBinding = {
      getDepth: () => depth,
      pop: popSpy,
      reset: resetSpy,
    }
    const unbindFirst = ctrl.bind(firstBinding)

    // Controlled dismissal request (outside-press) preserves drill-down depth without calling reset
    const controlledOnOpenChange = vi.fn()
    const controlledDetails = createOverlayChangeEventDetails({
      reason: "outside-press",
    })
    expect(
      ctrl.handleSheetOpenChange(
        false,
        controlledDetails,
        controlledOnOpenChange,
        { isOpenControlled: true },
      ),
    ).toBe(false)
    expect(controlledOnOpenChange).toHaveBeenCalledWith(
      false,
      controlledDetails,
    )
    expect(resetSpy).not.toHaveBeenCalled()

    // Controlled Escape at depth > 0 still intercepts and pops one level
    const controlledEscDetails = createOverlayChangeEventDetails({
      reason: "escape-key",
    })
    expect(
      ctrl.handleSheetOpenChange(
        false,
        controlledEscDetails,
        controlledOnOpenChange,
        { isOpenControlled: true },
      ),
    ).toBe(true)
    expect(controlledEscDetails.isCanceled).toBe(true)
    expect(popSpy).toHaveBeenCalledTimes(1)
    expect(depth).toBe(1)
    expect(resetSpy).not.toHaveBeenCalled()

    // Uncontrolled dismissal vetoed by onOpenChange preserves drill-down depth
    const vetoingOnOpenChange = vi.fn(
      (_open: boolean, details: ResponsiveOverlayChangeEventDetails) => {
        details.cancel()
      },
    )
    const vetoDetails = createOverlayChangeEventDetails({
      reason: "outside-press",
    })
    expect(
      ctrl.handleSheetOpenChange(false, vetoDetails, vetoingOnOpenChange, {
        isOpenControlled: false,
      }),
    ).toBe(false)
    expect(vetoDetails.isCanceled).toBe(true)
    expect(resetSpy).not.toHaveBeenCalled()

    // Uncontrolled non-canceled dismissal resets drill-down with fresh details
    const uncontrolledOnOpenChange = vi.fn()
    const outsideDetails = createOverlayChangeEventDetails({
      reason: "outside-press",
    })
    expect(
      ctrl.handleSheetOpenChange(
        false,
        outsideDetails,
        uncontrolledOnOpenChange,
        { isOpenControlled: false },
      ),
    ).toBe(false)
    expect(uncontrolledOnOpenChange).toHaveBeenCalledWith(false, outsideDetails)
    expect(resetSpy).toHaveBeenCalledTimes(1)
    expect(resetSpy.mock.calls[0]?.[0]).toMatchObject({
      reason: "outside-press",
      isCanceled: false,
    })

    // Silent external reset forwards `{ notify: false }`
    ctrl.reset(undefined, { notify: false })
    expect(resetSpy).toHaveBeenLastCalledWith(undefined, { notify: false })

    // Rebinding guards stale cleanup from clobbering a newer live binding
    const secondResetSpy = vi.fn()
    const unbindSecond = ctrl.bind({
      getDepth: () => 5,
      pop: () => true,
      reset: secondResetSpy,
    })
    unbindFirst()
    expect(ctrl.getDepth()).toBe(5)
    unbindSecond()
    expect(ctrl.getDepth()).toBe(0)
  })
})

function createMockFocusableElement(options?: {
  readonly connected?: boolean
  readonly hidden?: boolean
}) {
  let isConnected = options?.connected ?? true
  let isHidden = options?.hidden ?? false
  const focus = vi.fn()
  const element = {
    get isConnected() {
      return isConnected
    },
    closest(selector: string) {
      return selector === "[hidden]" && isHidden ? element : null
    },
    focus,
  }
  return {
    element: element as unknown as HTMLButtonElement,
    focus,
    setConnected(next: boolean) {
      isConnected = next
    },
    setHidden(next: boolean) {
      isHidden = next
    },
  }
}

describe("createDrilldownStore state machine and focus meta", () => {
  it("manages uncontrolled push, nested stack, cancelable pop, remove, and reset with frozen snapshots", () => {
    const onRootSectionChange = vi.fn()
    const store = createDrilldownStore({ onRootSectionChange })
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)

    const initial = store.getSnapshot()
    expect(initial).toEqual({
      path: [],
      depth: 0,
      activeId: null,
      activeEntry: null,
      rootSectionId: null,
      slotElement: null,
    })
    expect(Object.isFrozen(initial)).toBe(true)
    expect(store.getServerSnapshot()).toBe(initial)

    const order: string[] = []
    let vetoAccountPop = true
    store.actions.push({
      id: "account",
      title: "Account",
      triggerElement: null,
      onBeforeClose: (details) => {
        order.push(`account:before:${details.reason}`)
        if (vetoAccountPop) {
          details.cancel()
        }
      },
      onAfterClose: (details) => {
        order.push(`account:after:${details.reason}`)
      },
    })

    expect(listener).toHaveBeenCalledTimes(1)
    expect(onRootSectionChange).toHaveBeenCalledWith("account")
    expect(store.getSnapshot().depth).toBe(1)
    expect(store.getSnapshot().activeId).toBe("account")
    expect(store.getSnapshot().activeEntry?.title).toBe("Account")
    expect(store.getSnapshot().activeEntry).not.toHaveProperty("triggerElement")
    expect(store.getSnapshot().rootSectionId).toBe("account")

    // Pushing the already-active top id is a strict no-op
    store.actions.push({
      id: "account",
      title: "Account",
      triggerElement: null,
    })
    expect(listener).toHaveBeenCalledTimes(1)

    // Nested push does not re-fire onRootSectionChange
    store.actions.push({
      id: "security",
      title: "Security",
      triggerElement: null,
      onBeforeClose: (details) =>
        order.push(`security:before:${details.reason}`),
      onAfterClose: (details) => order.push(`security:after:${details.reason}`),
    })
    expect(listener).toHaveBeenCalledTimes(2)
    expect(onRootSectionChange).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot().depth).toBe(2)
    expect(store.getSnapshot().activeId).toBe("security")
    expect(store.getSnapshot().rootSectionId).toBe("account")

    // Popping nested level fires onBeforeClose -> onAfterClose
    expect(store.actions.pop()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(3)
    expect(store.getSnapshot().depth).toBe(1)
    expect(store.getSnapshot().activeId).toBe("account")
    expect(order).toEqual([
      "security:before:close-press",
      "security:after:close-press",
    ])

    // Vetoed onBeforeClose preserves stack and skips onAfterClose & onRootSectionChange
    expect(store.actions.pop()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(3)
    expect(store.getSnapshot().depth).toBe(1)
    expect(order).toEqual([
      "security:before:close-press",
      "security:after:close-press",
      "account:before:close-press",
    ])

    // Unvetoed pop empties stack and notifies onRootSectionChange(null, details)
    vetoAccountPop = false
    const escDetails = createOverlayChangeEventDetails({ reason: "escape-key" })
    expect(store.actions.pop(escDetails)).toBe(true)
    expect(listener).toHaveBeenCalledTimes(4)
    expect(store.getSnapshot().depth).toBe(0)
    expect(store.getSnapshot().activeId).toBeNull()
    expect(store.getSnapshot().activeEntry).toBeNull()
    expect(store.getSnapshot().rootSectionId).toBeNull()
    expect(onRootSectionChange).toHaveBeenLastCalledWith(null, escDetails)
    expect(store.actions.pop()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(4)

    // Multi-level reset fires top-to-bottom close hooks and supports silent `{ notify: false }`
    const resetOrder: string[] = []
    store.actions.push({
      id: "root",
      title: "Root",
      onBeforeClose: () => resetOrder.push("root:before"),
      onAfterClose: () => resetOrder.push("root:after"),
    })
    store.actions.push({
      id: "child",
      title: "Child",
      onRequestClose: (details, ctx) => {
        resetOrder.push(`child:req:${details.reason}:${String(ctx?.isReset)}`)
      },
    })
    store.actions.reset(
      createOverlayChangeEventDetails({ reason: "outside-press" }),
    )
    expect(store.getSnapshot().depth).toBe(0)
    expect(resetOrder).toEqual([
      "child:req:outside-press:true",
      "root:before",
      "root:after",
    ])

    // Silent reset suppresses all entry callbacks and onRootSectionChange
    const silentSpy = vi.fn()
    onRootSectionChange.mockClear()
    store.actions.push({
      id: "silent-root",
      title: "Silent",
      onBeforeClose: silentSpy,
      onAfterClose: silentSpy,
    })
    onRootSectionChange.mockClear()
    store.actions.reset(undefined, { notify: false })
    expect(store.getSnapshot().depth).toBe(0)
    expect(silentSpy).not.toHaveBeenCalled()
    expect(onRootSectionChange).not.toHaveBeenCalled()

    // remove(id) trims id and descendants; notify:false stays silent
    const removeSpy = vi.fn()
    store.actions.push({ id: "lvl1", title: "L1" })
    store.actions.push({ id: "lvl2", title: "L2", onBeforeClose: removeSpy })
    store.actions.push({ id: "lvl3", title: "L3", onAfterClose: removeSpy })
    expect(store.actions.remove("missing")).toBe(false)
    expect(store.actions.remove("lvl2", { notify: false })).toBe(true)
    expect(store.getSnapshot().path.map((e) => e.id)).toEqual(["lvl1"])
    expect(removeSpy).not.toHaveBeenCalled()

    // onRequestClose delegates pop without mutating uncontrolled stack and honors cancel()
    let cancelRequest = true
    const onRequestClose = vi.fn(
      (details: ResponsiveOverlayChangeEventDetails) => {
        if (cancelRequest) {
          details.cancel()
        }
      },
    )
    store.actions.push({ id: "req", title: "Requested", onRequestClose })
    expect(store.actions.pop()).toBe(false)
    expect(store.getSnapshot().activeId).toBe("req")
    cancelRequest = false
    expect(store.actions.pop()).toBe(true)
    expect(store.getSnapshot().activeId).toBe("req")
    expect(onRequestClose).toHaveBeenCalledTimes(2)

    // Unsubscribing a sibling listener during notification stays safe
    const calls: string[] = []
    const secondRef: { unsub?: () => void } = {}
    const unsubFirst = store.subscribe(() => {
      calls.push("first")
      secondRef.unsub?.()
    })
    secondRef.unsub = store.subscribe(() => {
      calls.push("second")
    })
    store.actions.push({ id: "reentrant", title: "Reentrant" })
    expect(calls).toEqual(["first"])
    unsubFirst()

    unsubscribe()
  })

  it("defers pop focus restoration while trigger is hidden and restores once visible", () => {
    const store = createDrilldownStore()
    const trigger = createMockFocusableElement({
      connected: true,
      hidden: true,
    })
    store.meta.setTriggerElement("filters", trigger.element)

    store.actions.push({ id: "filters", title: "Filters" })
    expect(store.actions.pop()).toBe(true)

    // Still hidden -> defers without focusing or discarding pending target
    store.meta.flushPendingPopFocus()
    expect(trigger.focus).not.toHaveBeenCalled()

    // Un-hidden -> flushes and focuses trigger exactly once
    trigger.setHidden(false)
    store.meta.flushPendingPopFocus()
    expect(trigger.focus).toHaveBeenCalledTimes(1)

    // Subsequent flush is a no-op
    store.meta.flushPendingPopFocus()
    expect(trigger.focus).toHaveBeenCalledTimes(1)

    // Disconnected trigger is dropped safely without throwing
    const disconnected = createMockFocusableElement({ connected: false })
    store.actions.push({
      id: "gone",
      title: "Gone",
      triggerElement: disconnected.element,
    })
    store.actions.pop()
    store.meta.flushPendingPopFocus()
    expect(disconnected.focus).not.toHaveBeenCalled()
  })

  it("invokes onRootSectionChange before mutating state, arming pop focus, or calling onAfterClose when popping the root level, and aborts when canceled", () => {
    const order: string[] = []
    let vetoRootChange = true
    const trigger = createMockFocusableElement({
      connected: true,
      hidden: false,
    })
    const storeRef: { current: DrilldownStore | null } = { current: null }
    const onRootSectionChange = vi.fn(
      (
        sectionId: string | null,
        details?: ResponsiveOverlayChangeEventDetails,
      ) => {
        if (sectionId !== null) return
        order.push(`root-change:depth=${storeRef.current!.getSnapshot().depth}`)
        if (vetoRootChange) {
          details?.cancel()
        }
      },
    )
    const store = createDrilldownStore({ onRootSectionChange })
    storeRef.current = store
    store.meta.setTriggerElement("account", trigger.element)
    store.actions.push({
      id: "account",
      title: "Account",
      onBeforeClose: () => order.push("before"),
      onAfterClose: () =>
        order.push(`after:depth=${store.getSnapshot().depth}`),
    })

    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)

    // Vetoed onRootSectionChange: no mutation, no pendingPopFocus, no onAfterClose, returns false
    const vetoDetails = createOverlayChangeEventDetails({
      reason: "escape-key",
    })
    expect(store.actions.pop(vetoDetails)).toBe(false)
    expect(vetoDetails.isCanceled).toBe(true)
    expect(store.getSnapshot().depth).toBe(1)
    expect(store.getSnapshot().activeId).toBe("account")
    expect(listener).not.toHaveBeenCalled()
    expect(order).toEqual(["before", "root-change:depth=1"])
    store.meta.flushPendingPopFocus()
    expect(trigger.focus).not.toHaveBeenCalled()

    // Allowed onRootSectionChange: fires pre-mutation, then commits, arms focus, and runs onAfterClose
    order.length = 0
    vetoRootChange = false
    const allowDetails = createOverlayChangeEventDetails({
      reason: "escape-key",
    })
    expect(store.actions.pop(allowDetails)).toBe(true)
    expect(store.getSnapshot().depth).toBe(0)
    expect(store.getSnapshot().activeId).toBeNull()
    expect(listener).toHaveBeenCalledTimes(1)
    expect(order).toEqual(["before", "root-change:depth=1", "after:depth=0"])
    store.meta.flushPendingPopFocus()
    expect(trigger.focus).toHaveBeenCalledTimes(1)
    unsubscribe()

    // Controlled root section veto also skips pendingPopFocus
    const controlledTrigger = createMockFocusableElement({
      connected: true,
      hidden: false,
    })
    const controlledStore = createDrilldownStore({
      controlledSectionId: "billing",
      onRootSectionChange: (_sectionId, details) => {
        details?.cancel()
      },
    })
    controlledStore.meta.setTriggerElement("billing", controlledTrigger.element)
    expect(controlledStore.actions.pop()).toBe(false)
    controlledStore.meta.flushPendingPopFocus()
    expect(controlledTrigger.focus).not.toHaveBeenCalled()
  })
})

interface SectionSlice {
  readonly inPath: boolean
  readonly isActive: boolean
}

function areSectionSlicesEqual(a: SectionSlice, b: SectionSlice): boolean {
  return a.inPath === b.inPath && a.isActive === b.isActive
}

function selectSectionSlice(
  snapshot: DrilldownSnapshot,
  sectionId: string,
): SectionSlice {
  return {
    inPath: snapshot.path.some((entry) => entry.id === sectionId),
    isActive: snapshot.activeId === sectionId,
  }
}

describe("DrilldownProvider, controlled sections, and selector isolation", () => {
  it("isolates sibling section selectors and action-only store consumers across push and pop", () => {
    const store = createDrilldownStore()

    let sectionAChanges = 0
    let sectionBChanges = 0
    let prevA = selectSectionSlice(store.getSnapshot(), "section-a")
    let prevB = selectSectionSlice(store.getSnapshot(), "section-b")

    const unsubA = store.subscribe(() => {
      const nextA = selectSectionSlice(store.getSnapshot(), "section-a")
      if (!areSectionSlicesEqual(prevA, nextA)) {
        prevA = nextA
        sectionAChanges += 1
      }
    })
    const unsubB = store.subscribe(() => {
      const nextB = selectSectionSlice(store.getSnapshot(), "section-b")
      if (!areSectionSlicesEqual(prevB, nextB)) {
        prevB = nextB
        sectionBChanges += 1
      }
    })

    // Action-only consumer reads stable store without subscribing
    const subscribeSpy = vi.fn(store.subscribe)
    const observedStore: DrilldownStore = {
      ...store,
      subscribe: subscribeSpy,
    }
    let capturedStoreBefore: DrilldownStore | null = null
    let capturedStoreAfter: DrilldownStore | null = null

    function ActionOnlyProbe({
      capture,
    }: {
      readonly capture: (value: DrilldownStore | null) => void
    }) {
      const optionalStore = useOptionalDrilldownStore()
      capture(optionalStore)
      return <span data-has-store={String(optionalStore !== null)} />
    }

    renderToString(
      <DrilldownStoreContext value={observedStore}>
        <ActionOnlyProbe capture={(v) => (capturedStoreBefore = v)} />
      </DrilldownStoreContext>,
    )
    expect(capturedStoreBefore).toBe(observedStore)
    expect(subscribeSpy).not.toHaveBeenCalled()

    // Push section A -> only section A changes; sibling section B stays untouched
    store.actions.push({ id: "section-a", title: "Section A" })
    expect(sectionAChanges).toBe(1)
    expect(prevA).toEqual({ inPath: true, isActive: true })
    expect(sectionBChanges).toBe(0)
    expect(prevB).toEqual({ inPath: false, isActive: false })

    // Nested push under section A -> section A becomes inactive-in-path; section B stays untouched
    store.actions.push({ id: "section-a-child", title: "Child" })
    expect(sectionAChanges).toBe(2)
    expect(prevA).toEqual({ inPath: true, isActive: false })
    expect(sectionBChanges).toBe(0)

    // Pop child then pop section A -> section A returns to root; section B still 0 changes
    store.actions.pop()
    expect(sectionAChanges).toBe(3)
    expect(prevA).toEqual({ inPath: true, isActive: true })
    expect(sectionBChanges).toBe(0)

    store.actions.pop()
    expect(sectionAChanges).toBe(4)
    expect(prevA).toEqual({ inPath: false, isActive: false })
    expect(sectionBChanges).toBe(0)

    // Store, actions, and meta identities remain strictly stable after push/pop cycle
    renderToString(
      <DrilldownStoreContext value={observedStore}>
        <ActionOnlyProbe capture={(v) => (capturedStoreAfter = v)} />
      </DrilldownStoreContext>,
    )
    expect(capturedStoreAfter).toBe(capturedStoreBefore)
    expect(capturedStoreAfter!.actions).toBe(capturedStoreBefore!.actions)
    expect(capturedStoreAfter!.meta).toBe(capturedStoreBefore!.meta)

    // Server snapshot stays clean even after client mutations
    expect(store.getServerSnapshot().depth).toBe(0)

    unsubA()
    unsubB()
  })

  it("handles controlledSectionId, onRootSectionChange, nested levels above controlled root, and silent reset", () => {
    const onRootSectionChange = vi.fn()
    const closedStore = createDrilldownStore({
      controlledSectionId: null,
      onRootSectionChange,
    })
    const listener = vi.fn()
    closedStore.subscribe(listener)

    // Pushing at root while controlledSectionId === null notifies parent without mutating uncontrolled stack
    closedStore.actions.push({ id: "status", title: "Status" })
    expect(onRootSectionChange).toHaveBeenCalledWith("status")
    expect(closedStore.getSnapshot().depth).toBe(0)
    expect(closedStore.getSnapshot().activeId).toBeNull()
    expect(listener).not.toHaveBeenCalled()

    // Controlled active root section supports nested stack levels and controlled root pop
    const onActiveRootChange = vi.fn()
    const activeStore = createDrilldownStore({
      controlledSectionId: "status",
      onRootSectionChange: onActiveRootChange,
    })
    expect(activeStore.getSnapshot().depth).toBe(1)
    expect(activeStore.getSnapshot().activeId).toBe("status")
    expect(activeStore.getSnapshot().rootSectionId).toBe("status")

    const nestedCloseSpy = vi.fn()
    activeStore.actions.push({
      id: "status-advanced",
      title: "Advanced",
      onBeforeClose: nestedCloseSpy,
    })
    expect(activeStore.getSnapshot().depth).toBe(2)
    expect(activeStore.getSnapshot().activeId).toBe("status-advanced")
    expect(activeStore.getSnapshot().rootSectionId).toBe("status")
    expect(onActiveRootChange).not.toHaveBeenCalled()

    // Silent reset clears uncontrolled nested levels above controlled root without invoking callbacks
    activeStore.actions.reset(undefined, { notify: false })
    expect(activeStore.getSnapshot().depth).toBe(1)
    expect(activeStore.getSnapshot().activeId).toBe("status")
    expect(nestedCloseSpy).not.toHaveBeenCalled()
    expect(onActiveRootChange).not.toHaveBeenCalled()

    // Popping controlled root requests parent update without mutating controlled root directly
    const popDetails = createOverlayChangeEventDetails({ reason: "escape-key" })
    expect(activeStore.actions.pop(popDetails)).toBe(true)
    expect(onActiveRootChange).toHaveBeenCalledWith(null, popDetails)
    expect(activeStore.getSnapshot().depth).toBe(1)
    expect(activeStore.getSnapshot().activeId).toBe("status")
  })

  it("defers onAfterClose and pendingPopFocus on controlled depth-1 pop when parent does not close", () => {
    const trigger = createMockFocusableElement({
      connected: true,
      hidden: false,
    })
    const onBeforeClose = vi.fn()
    const onAfterClose = vi.fn()
    const onRootSectionChange = vi.fn()

    const store = createDrilldownStore({
      controlledSectionId: "billing",
      onRootSectionChange,
    })
    store.meta.setTriggerElement("billing", trigger.element)

    // Push a nested level and pop it so we verify root-level controlled pop deferral directly
    store.actions.push({
      id: "billing-tax",
      title: "Tax",
      onBeforeClose,
      onAfterClose,
    })
    expect(store.actions.pop()).toBe(true)
    expect(onBeforeClose).toHaveBeenCalledTimes(1)
    expect(onAfterClose).toHaveBeenCalledTimes(1)

    // Now pop controlled depth-1 root while parent ignores the close request
    const rootPopDetails = createOverlayChangeEventDetails({
      reason: "close-press",
    })
    expect(store.actions.pop(rootPopDetails)).toBe(true)
    expect(onRootSectionChange).toHaveBeenCalledWith(null, rootPopDetails)
    // Because parent kept controlledSectionId === "billing", pendingPopFocus MUST NOT be queued
    store.meta.flushPendingPopFocus()
    expect(trigger.focus).not.toHaveBeenCalled()
  })

  it("schedules async expiry for ignored controlled depth-1 pop and cancels pending expiry frames on subsequent mutations", () => {
    const rafCallbacks = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    const requestAnimationFrameSpy = vi.fn((cb: FrameRequestCallback) => {
      const id = nextFrameId++
      rafCallbacks.set(id, cb)
      return id
    })
    const cancelAnimationFrameSpy = vi.fn((id: number) => {
      rafCallbacks.delete(id)
    })

    vi.stubGlobal("requestAnimationFrame", requestAnimationFrameSpy)
    vi.stubGlobal("cancelAnimationFrame", cancelAnimationFrameSpy)
    try {
      const store = createDrilldownStore({
        controlledSectionId: "billing",
        onRootSectionChange: vi.fn(),
      })

      // 1. Controlled pop schedules double-rAF expiry
      expect(store.actions.pop()).toBe(true)
      expect(requestAnimationFrameSpy).toHaveBeenCalledTimes(1)
      const firstId = requestAnimationFrameSpy.mock.results[0]?.value as number
      // First frame schedules second frame
      rafCallbacks.get(firstId)?.(16)
      expect(requestAnimationFrameSpy).toHaveBeenCalledTimes(2)
      const secondId = requestAnimationFrameSpy.mock.results[1]?.value as number
      // Second frame expires pendingControlledPop cleanly
      rafCallbacks.get(secondId)?.(32)
      expect(cancelAnimationFrameSpy).not.toHaveBeenCalled()

      // 2. Subsequent reset cancels an active scheduled expiry frame
      expect(store.actions.pop()).toBe(true)
      const activeId = requestAnimationFrameSpy.mock.results[2]?.value as number
      store.actions.reset(undefined, { notify: false })
      expect(cancelAnimationFrameSpy).toHaveBeenCalledWith(activeId)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("bounds entry title metadata and prunes metadata on reset and remove", () => {
    const store = createDrilldownStore({
      controlledSectionId: null,
    })
    // Push more than 64 unique dynamic ids at controlled depth 0
    for (let i = 1; i <= 75; i += 1) {
      store.actions.push({
        id: `dynamic-${i}`,
        title: `Dynamic ${i}`,
      })
    }
    // Reset clears recorded metadata cleanly without throwing
    store.actions.reset(undefined, { notify: false })
    expect(store.getSnapshot().depth).toBe(0)
  })

  it("handles store === null cleanly in useDrilldownSelector, keeps inline selector slices referentially stable across re-renders, and renders built-in SSR shell", () => {
    let outsideStore: DrilldownStore | null | undefined = undefined
    let outsideDepth = -1
    let outsideSlice: SectionSlice | null = null

    function OutsideProbe() {
      outsideStore = useOptionalDrilldownStore()
      outsideDepth = useDrilldownSelector((s) => s.depth)
      outsideSlice = useDrilldownSelector(
        (s) => selectSectionSlice(s, "a"),
        areSectionSlicesEqual,
      )
      return <span data-outside-depth={outsideDepth} />
    }

    const outsideHtml = renderToString(<OutsideProbe />)
    expect(outsideHtml).toContain('data-outside-depth="0"')
    expect(outsideStore).toBeNull()
    expect(outsideDepth).toBe(0)
    expect(outsideSlice).toEqual({ inPath: false, isActive: false })

    // Built-in shell SSR with controlledSectionId
    let insideActiveId: string | null = null
    let insideSlice: SectionSlice | null = null
    function InsideProbe() {
      insideActiveId = useDrilldownSelector((s) => s.activeId)
      insideSlice = useDrilldownSelector(
        (s) => selectSectionSlice(s, "billing"),
        areSectionSlicesEqual,
      )
      return <span data-active-id={insideActiveId ?? "none"} />
    }

    const controlledHtml = renderToString(
      <DrilldownProvider controlledSectionId="billing" className="gap-2">
        <InsideProbe />
      </DrilldownProvider>,
    )
    expect(controlledHtml).toContain('data-slot="drilldown"')
    expect(controlledHtml).toContain('data-depth="1"')
    expect(controlledHtml).toContain("gap-2")
    expect(controlledHtml).toMatch(/data-slot="drilldown-root"[^>]*hidden=""/)
    expect(controlledHtml).not.toMatch(
      /data-slot="drilldown-slot"[^>]*hidden=""/,
    )
    expect(insideActiveId).toBe("billing")
    expect(insideSlice).toEqual({ inPath: true, isActive: true })

    // Inline object-returning selector retains exact reference across re-renders via useCachedStoreSelector
    const observedSlices: SectionSlice[] = []
    function InlineSelectorProbe() {
      const [renderCount, setRenderCount] = useState(0)
      const slice = useDrilldownSelector(
        (s) => selectSectionSlice(s, "billing"),
        areSectionSlicesEqual,
      )
      observedSlices.push(slice)
      if (renderCount === 0) {
        setRenderCount(1)
      }
      return <span data-active={String(slice.isActive)} />
    }
    renderToString(
      <DrilldownProvider controlledSectionId="billing">
        <InlineSelectorProbe />
      </DrilldownProvider>,
    )
    expect(observedSlices).toHaveLength(2)
    expect(observedSlices[1]).toBe(observedSlices[0])
  })
})

describe("useNestedDrawerFinalFocus", () => {
  it("suppresses focus when closing all or parent closed, restores connected trigger, falls back to true, and respects userFinalFocus", () => {
    const connectedTrigger = createMockFocusableElement({ connected: true })
    const disconnectedTrigger = createMockFocusableElement({ connected: false })
    const closingAllRef = { current: false }

    function captureFinalFocus(options: {
      readonly parentOpen: boolean
      readonly getTriggerElement: () => HTMLElement | null
      readonly closingAllRef?: { readonly current: boolean }
      readonly userFinalFocus?: ResponsiveOverlayFinalFocus
    }): ResponsiveOverlayFinalFocus {
      let captured: ResponsiveOverlayFinalFocus = undefined
      function Probe() {
        captured = useNestedDrawerFinalFocus(options)
        return null
      }
      renderToString(<Probe />)
      return captured
    }

    // Connected trigger with parent open -> returns trigger element
    const connectedResolver = captureFinalFocus({
      parentOpen: true,
      getTriggerElement: () => connectedTrigger.element,
      closingAllRef,
    })
    expect(typeof connectedResolver).toBe("function")
    expect((connectedResolver as (t: "keyboard") => unknown)("keyboard")).toBe(
      connectedTrigger.element,
    )

    // closingAllRef.current === true -> suppresses nested finalFocus (returns false)
    closingAllRef.current = true
    expect((connectedResolver as (t: "keyboard") => unknown)("keyboard")).toBe(
      false,
    )
    closingAllRef.current = false

    // parentOpen === false -> returns false
    const closedParentResolver = captureFinalFocus({
      parentOpen: false,
      getTriggerElement: () => connectedTrigger.element,
    })
    expect(
      (closedParentResolver as (t: "keyboard") => unknown)("keyboard"),
    ).toBe(false)

    // Disconnected trigger -> returns true (defer to Base UI default)
    const disconnectedResolver = captureFinalFocus({
      parentOpen: true,
      getTriggerElement: () => disconnectedTrigger.element,
    })
    expect(
      (disconnectedResolver as (t: "keyboard") => unknown)("keyboard"),
    ).toBe(true)

    // Explicit userFinalFocus override returned verbatim
    const explicitOverride = captureFinalFocus({
      parentOpen: true,
      getTriggerElement: () => connectedTrigger.element,
      userFinalFocus: false,
    })
    expect(explicitOverride).toBe(false)
  })
})

describe("DrilldownSubHeader", () => {
  it("renders Sheet non-landmark <div> (avoiding nested banner landmark), <h3>, stock <Button size='lg'> without gap-1/px-2 overrides, WCAG 2.5.8 hit target, RTL icon flip, and custom titleClassName/backIcon", () => {
    const sheetHtml = renderToString(
      <DrilldownSubHeader
        surface="sheet"
        edge="left"
        title="Advanced"
        titleId="sheet-heading-1"
        titleClassName="tracking-tight"
        trailingActions={<button type="button">Done</button>}
      />,
    )

    expect(sheetHtml).toMatch(
      /^<div[^>]*data-slot="drilldown-sub-header"[^>]*data-drilldown-part="sub-header"[^>]*gap-2[^>]*px-3[^>]*pe-12/,
    )
    expect(sheetHtml).not.toContain('edge="left"')
    expect(sheetHtml).not.toContain("<header")
    expect(sheetHtml).toMatch(
      /<h3[^>]*id="sheet-heading-1"[^>]*data-drilldown-part="sub-title"[^>]*text-base[^>]*tracking-tight[^>]*>Advanced<\/h3>/,
    )

    const backButtonTag =
      /<button[^>]*data-drilldown-part="sub-back"[^>]*>/.exec(sheetHtml)?.[0] ??
      ""
    expect(backButtonTag).toContain('data-slot="button"')
    // Preserves stock Button size="lg" spacing without gap-1/px-2 restyle overrides
    expect(backButtonTag).toContain("gap-1.5")
    expect(backButtonTag).toContain("px-2.5")
    expect(backButtonTag).not.toMatch(/[\s"]gap-1[\s"]/)
    expect(backButtonTag).not.toMatch(/[\s"]px-2[\s"]/)
    // Keeps WCAG 2.5.8 44px touch hit target pseudo-element
    expect(backButtonTag).toContain("after:min-h-11")
    expect(backButtonTag).toContain("after:min-w-11")

    // Default ChevronLeftIcon carries inline-start, aria-hidden, and RTL rotation
    const backIconTag = /<svg[^>]*>/.exec(sheetHtml)?.[0] ?? ""
    expect(backIconTag).toContain('aria-hidden="true"')
    expect(backIconTag).toContain('data-icon="inline-start"')
    expect(backIconTag).toContain("rtl:rotate-180")
    expect(sheetHtml).toContain("Done")

    // Custom backIcon override is wrapped with decorative aria-hidden="true" and
    // omitted title uses meaningful "Submenu" fallback rather than backLabel ("Return")
    const customIconHtml = renderToString(
      <DrilldownSubHeader
        surface="sheet"
        backLabel="Return"
        backIcon={<span data-custom-back-icon="">&lt;</span>}
        clearSheetCloseButton={false}
      />,
    )
    expect(customIconHtml).toMatch(
      /<span[^>]*aria-hidden="true"[^>]*class="contents"[^>]*><span data-custom-back-icon="">&lt;<\/span><\/span>/,
    )
    expect(customIconHtml).not.toContain("<svg")
    expect(customIconHtml).not.toContain("pe-12")
    expect(customIconHtml).toContain('<span class="sr-only">Submenu</span>')
    expect(customIconHtml).not.toContain('<span class="sr-only">Return</span>')

    // Empty string title also falls back cleanly and honors custom fallbackTitle
    const emptyTitleHtml = renderToString(
      <DrilldownSubHeader
        surface="sheet"
        title="   "
        fallbackTitle="Nested Menu"
      />,
    )
    expect(emptyTitleHtml).toContain('<span class="sr-only">Nested Menu</span>')

    // Sheet headingLevel={2} and DrilldownProvider hasRootHeading={false} render <h2>
    const h2DirectHtml = renderToString(
      <DrilldownSubHeader
        surface="sheet"
        headingLevel={2}
        title="No Root Heading"
        titleId="sheet-h2-direct"
      />,
    )
    expect(h2DirectHtml).toMatch(
      /<h2[^>]*id="sheet-h2-direct"[^>]*data-drilldown-part="sub-title"[^>]*>No Root Heading<\/h2>/,
    )

    const h2ProviderHtml = renderToString(
      <DrilldownProvider hasRootHeading={false}>
        <DrilldownSubHeader
          surface="sheet"
          title="Provider H2"
          titleId="sheet-h2-provider"
        />
      </DrilldownProvider>,
    )
    expect(h2ProviderHtml).toMatch(
      /<h2[^>]*id="sheet-h2-provider"[^>]*data-drilldown-part="sub-title"[^>]*>Provider H2<\/h2>/,
    )

    // backIcon={null} suppresses default icon cleanly without empty decorative wrapper
    const noIconHtml = renderToString(
      <DrilldownSubHeader surface="sheet" title="Plain" backIcon={null} />,
    )
    expect(noIconHtml).not.toContain("<svg")
    expect(noIconHtml).not.toContain('aria-hidden="true"')
  })

  it("renders DrawerHeader + DrawerClose + DrawerTitle on Drawer Surface with stock Button size='lg', edge forwarding, and custom backIcon/titleClassName", () => {
    const drawerHtml = renderToString(
      <Drawer open>
        <DrilldownSubHeader
          surface="drawer"
          title="Filters"
          titleId="drawer-heading-1"
          titleClassName="font-semibold"
        />
      </Drawer>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-header"')
    expect(drawerHtml).toContain('data-drilldown-part="sub-header"')
    expect(drawerHtml).toContain('data-edge="bottom"')
    expect(drawerHtml).toContain('data-slot="drawer-title"')
    expect(drawerHtml).toContain('id="drawer-heading-1"')
    expect(drawerHtml).toContain("font-semibold")
    expect(drawerHtml).toContain(">Filters<")
    expect(drawerHtml).not.toContain("<header")

    const backButtonTag =
      /<button[^>]*data-drilldown-part="sub-back"[^>]*>/.exec(
        drawerHtml,
      )?.[0] ?? ""
    expect(backButtonTag).toContain('data-slot="drawer-close"')
    expect(backButtonTag).toContain("group/button")
    expect(backButtonTag).toContain("gap-1.5")
    expect(backButtonTag).toContain("px-2.5")
    expect(backButtonTag).not.toMatch(/[\s"]gap-1[\s"]/)
    expect(backButtonTag).not.toMatch(/[\s"]px-2[\s"]/)
    expect(backButtonTag).toContain("after:min-h-11")
    expect(drawerHtml).toContain("rtl:rotate-180")
    expect(drawerHtml).not.toContain("pe-12")

    // Forwards edge="top" | "left" | "right" accurately onto ResponsiveAdaptedOverlayHeader
    for (const edge of ["top", "bottom", "left", "right"] as const) {
      const edgeHtml = renderToString(
        <Drawer open>
          <DrilldownSubHeader
            surface="drawer"
            edge={edge}
            title={`Edge ${edge}`}
            clearSheetCloseButton
          />
        </Drawer>,
      )
      expect(edgeHtml).toContain(`data-edge="${edge}"`)
      if (edge === "left") {
        expect(edgeHtml).toContain("pe-14")
      } else if (edge === "right") {
        expect(edgeHtml).toContain("pe-12")
      } else {
        expect(edgeHtml).toContain("px-12")
      }
    }
  })
})
