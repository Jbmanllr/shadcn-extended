// @vitest-environment jsdom
import {
  act,
  memo,
  StrictMode,
  useLayoutEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest"

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  AlertDrawer,
  AlertDrawerContent,
  AlertDrawerTrigger,
} from "@/components/ui/shadcn-extended/alert-drawer"
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"
import { Drawer, DrawerContent, DrawerTrigger } from "@/components/ui/drawer"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayFinalFocus,
  type AdaptiveOverlayNativeRootProps,
  type AdaptiveOverlayPrimitiveActions,
  type UseAdaptiveOverlayOptions,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"
import { useDrilldown, type UseDrilldownResult } from "@/hooks/use-drilldown"
import { useOverlayOutsideDismiss } from "@/hooks/use-overlay-outside-dismiss"
import {
  useStagedValue,
  type UseStagedValueResult,
} from "@/hooks/use-staged-value"
import {
  BarRetractionLockContext,
  createBarRetractionLockController,
  useBarRetractionLock,
} from "@/lib/bar-retraction-lock-context"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"
import { createCancelableChangeDetails } from "@/lib/react-utils"
import * as responsiveEngine from "@/lib/responsive-engine"
import { installMediaQueries } from "../../../setup/media-queries"
import { createTestRoot, renderHook } from "../../../setup/react-client"

function makeConnectedEl() {
  const button = document.body.appendChild(document.createElement("button"))
  onTestFinished(() => button.remove())
  return button
}

function createCancelableOverlayDetails(
  reason = "none",
): AdaptiveOverlayChangeEventDetails & {
  readonly preventUnmountSpy: ReturnType<typeof vi.fn>
} {
  let canceled = false
  let propagationAllowed = false
  const preventUnmountSpy = vi.fn()
  return {
    reason,
    event: new Event("change"),
    preventUnmountSpy,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose() {
      preventUnmountSpy()
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

function mountOverlayHook<TNative extends string = "dialog", Payload = unknown>(
  initialOptions: UseAdaptiveOverlayOptions<TNative, Payload>,
) {
  return renderHook(useAdaptiveOverlay<TNative, Payload>, initialOptions)
}

describe("useAdaptiveOverlay", () => {
  let media: ReturnType<typeof installMediaQueries>
  beforeEach(() => {
    media = installMediaQueries()
    media.setWidth(400)
  })

  it("enforces synchronous details.isCanceled vetoes before uncontrolled mutation and respects controlled open symmetry", () => {
    let blockOpen = true
    const blockClose = true
    const onOpenChange = vi.fn(
      (nextOpen: boolean, details: AdaptiveOverlayChangeEventDetails) => {
        if (nextOpen && blockOpen) {
          details.cancel()
        }
        if (!nextOpen && blockClose) {
          details.cancel()
        }
      },
    )

    const hook = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
      onOpenChange,
    })

    const openDetails = createCancelableOverlayDetails("trigger-press")
    act(() => {
      hook.current.getRootProps().onOpenChange(true, openDetails)
    })
    expect(openDetails.isCanceled).toBe(true)
    expect(hook.current.open).toBe(false)
    expect(hook.current.transitionGeneration).toBe(0)

    blockOpen = false
    act(() => {
      hook.current
        .getRootProps()
        .onOpenChange(true, createCancelableOverlayDetails("trigger-press"))
    })
    expect(hook.current.open).toBe(true)
    expect(hook.current.transitionGeneration).toBe(1)

    const closeDetails = createCancelableOverlayDetails("escape-key")
    act(() => {
      hook.current.getRootProps().onOpenChange(false, closeDetails)
    })
    expect(closeDetails.isCanceled).toBe(true)
    expect(hook.current.open).toBe(true)
    expect(hook.current.transitionGeneration).toBe(1)

    // Controlled open symmetry: parent refuses close -> transitionGeneration stays unchanged
    const controlledOnChange = vi.fn()
    const controlled = mountOverlayHook({
      nativeSurface: "dialog",
      open: true,
      onOpenChange: controlledOnChange,
    })
    const initialGen = controlled.current.transitionGeneration
    act(() => {
      controlled.current
        .getRootProps()
        .onOpenChange(false, createCancelableOverlayDetails("escape-key"))
    })
    expect(controlledOnChange).toHaveBeenCalledTimes(1)
    expect(controlled.current.open).toBe(true)
    expect(controlled.current.transitionGeneration).toBe(initialGen)

    // External controlled open: true -> false advances transitionGeneration once without calling onOpenChange
    controlled.rerender({
      nativeSurface: "dialog",
      open: false,
      onOpenChange: controlledOnChange,
    })
    expect(controlled.current.open).toBe(false)
    expect(controlled.current.transitionGeneration).toBe(initialGen + 1)
    expect(controlledOnChange).toHaveBeenCalledTimes(1)
  })

  it("deduplicates open-swap completions, synthesizes exact 1 close completion on mid-exit swap, ignores stale pre-swap roots, and keeps same-surface edge morph roots active", () => {
    const completions: boolean[] = []
    const hook = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: {
        base: "drawer-bottom",
        sm: "drawer-right",
        md: "dialog",
      },
      onOpenChangeComplete: (open) => {
        completions.push(open)
      },
    })

    expect(hook.current.surface).toBe("drawer")
    expect(hook.current.edge).toBe("bottom")
    expect(hook.current.content["data-adaptive-swapped"]).toBeUndefined()

    act(() => {
      hook.current.setOpen(true)
    })
    const preMorphRoot = hook.current.getRootProps()

    // Same-surface edge morph (drawer-bottom -> drawer-right): stays same host (no swapped entry, pre-morph root still accepted)
    act(() => media.setWidth(700)) // sm (>= 40rem = 640px)
    expect(hook.current.surface).toBe("drawer")
    expect(hook.current.edge).toBe("right")
    expect(hook.current.content["data-adaptive-swapped"]).toBeUndefined()
    act(() => {
      preMorphRoot.onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true])

    const preSwapDrawerRoot = hook.current.getRootProps()

    // Live Surface Swap (drawer -> dialog): stamps data-adaptive-swapped and drops duplicate complete(true)
    act(() => media.setWidth(900)) // md (>= 48rem = 768px)
    expect(hook.current.surface).toBe("dialog")
    expect(hook.current.content["data-adaptive-swapped"]).toBe("")
    expect(hook.current.getContentProps()["data-adaptive-swapped"]).toBe("")

    act(() => {
      hook.current.getRootProps().onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true]) // deduplicated!

    // Start closing on dialog (mid-exit), then verify stale pre-swap drawer root is ignored before swapping back
    act(() => {
      hook.current.setOpen(false)
    })
    expect(hook.current.open).toBe(false)
    expect(hook.current.content["data-adaptive-swapped"]).toBeUndefined()
    expect(completions).toEqual([true]) // exit still in flight

    act(() => {
      preSwapDrawerRoot.onOpenChangeComplete(false)
    })
    expect(completions).toEqual([true]) // stale pre-swap root ignored

    const departingDialogRoot = hook.current.getRootProps()
    act(() => media.setWidth(400)) // mid-exit swap dialog -> drawer
    expect(hook.current.surface).toBe("drawer")
    expect(completions).toEqual([true, false])

    // Reopen on drawer: stale departing dialog root completion is ignored while current root completion is accepted
    act(() => {
      hook.current.setOpen(true)
    })
    act(() => {
      departingDialogRoot.onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true, false])
    act(() => {
      hook.current.getRootProps().onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true, false, true])
  })

  it("supports optional createAdaptiveOverlayHandle with O(1) payload propagation", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly label: string }>()
    const cleanupA = handle.registerTrigger("row-a", {
      payload: { label: "Row A" },
    })

    try {
      const hook = mountOverlayHook({
        nativeSurface: "dialog",
        responsive: { base: "sheet", md: "dialog" },
        handle,
      })

      expect(hook.current.surface).toBe("sheet")

      act(() => {
        handle.open("row-a")
      })
      expect(hook.current.open).toBe(true)
      expect(hook.current.activeTriggerId).toBe("row-a")
      expect(hook.current.payload).toEqual({ label: "Row A" })

      act(() => {
        handle.close()
      })
      expect(hook.current.open).toBe(false)
    } finally {
      cleanupA()
    }
  })

  it("preserves the accepted invoice after an ignored controlled open", () => {
    const handle = createAdaptiveOverlayHandle<string>()
    handle.registerTrigger("A", { payload: "Invoice A" })
    handle.registerTrigger("B", { payload: "Invoice B" })
    handle.open("A")
    const hook = mountOverlayHook({ handle, open: false })
    act(() => handle.open("B"))
    expect(handle.getStateSnapshot()).toMatchObject({
      open: false,
      activeTriggerId: "A",
      payload: "Invoice A",
    })
    expect(hook.current.payload).toBe("Invoice A")
  })

  it("defers trigger metadata and lastOpenTriggerRef mutations until onOpenChange accepts and skips disabled triggers", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly label: string }>()
    let vetoOpen = true
    const onOpenChange = vi.fn(
      (nextOpen: boolean, details: AdaptiveOverlayChangeEventDetails) => {
        if (nextOpen && vetoOpen) {
          details.cancel()
        }
      },
    )

    // 1. With handle: vetoed trigger click & vetoed handle.open() must not mutate handle state or lastOpenTriggerRef
    const withHandle = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
      handle,
      onOpenChange,
    })

    const triggerElA = makeConnectedEl()
    const triggerElB = makeConnectedEl()
    const cleanupA = handle.registerTrigger("t-a", {
      element: triggerElA,
      payload: { label: "A" },
    })
    const cleanupB = handle.registerTrigger("t-b", {
      element: triggerElB,
      payload: { label: "B" },
    })

    try {
      act(() => {
        const triggerProps = withHandle.current.getTriggerProps({
          id: "t-a",
          payload: { label: "A" },
        })
        triggerProps.onClick({
          defaultPrevented: false,
          currentTarget: triggerElA,
        } as unknown as React.MouseEvent<HTMLElement>)
        withHandle.current
          .getRootProps()
          .onOpenChange(true, createCancelableOverlayDetails("trigger-press"))
      })

      expect(withHandle.current.open).toBe(false)
      expect(withHandle.current.activeTriggerId).toBeNull()
      expect(withHandle.current.payload).toBeUndefined()
      expect(handle.getSnapshot().activeTriggerId).toBeNull()
      expect(handle.getSnapshot().payload).toBeUndefined()
      const finalFocusAfterVetoClick = withHandle.current.getContentProps()
        .finalFocus as (t: "keyboard") => unknown
      expect(finalFocusAfterVetoClick("keyboard")).toBe(true)

      // Vetoed handle.open("t-b") must also NOT overwrite lastOpenTriggerRef
      act(() => {
        handle.open("t-b")
      })
      expect(withHandle.current.open).toBe(false)
      expect(withHandle.current.activeTriggerId).toBeNull()
      const finalFocusAfterVetoHandleOpen = withHandle.current.getContentProps()
        .finalFocus as (t: "keyboard") => unknown
      expect(finalFocusAfterVetoHandleOpen("keyboard")).toBe(true)

      vetoOpen = false
      act(() => {
        const triggerProps = withHandle.current.getTriggerProps({
          id: "t-a",
          payload: { label: "A" },
        })
        triggerProps.onClick({
          defaultPrevented: false,
          currentTarget: triggerElA,
        } as unknown as React.MouseEvent<HTMLElement>)
        withHandle.current
          .getRootProps()
          .onOpenChange(true, createCancelableOverlayDetails("trigger-press"))
      })
      expect(withHandle.current.open).toBe(true)
      expect(withHandle.current.activeTriggerId).toBe("t-a")
      expect(withHandle.current.payload).toEqual({ label: "A" })

      // Close, then re-enable veto and call handle.open("t-b") -> lastOpenTriggerRef must still point to t-a (not t-b)
      act(() => {
        handle.close()
      })
      vetoOpen = true
      cleanupA()
      act(() => {
        handle.open("t-b")
      })
      const finalFocusAfterSecondVeto = withHandle.current.getContentProps()
        .finalFocus as (t: "keyboard") => unknown
      // activeTriggerId is still "t-a" (whose registration was cleaned up), so fallback uses lastOpenTriggerRef
      expect(finalFocusAfterSecondVeto("keyboard")).toBe(triggerElA)
    } finally {
      cleanupA()
      cleanupB()
    }

    // 2. Inline (no handle): vetoed click and disabled click must not mutate inlineTriggerState or lastOpenTriggerRef
    let inlineVeto = true
    const inlineHook = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
      onOpenChange: (nextOpen, details) => {
        if (nextOpen && inlineVeto) {
          details.cancel()
        }
      },
    })

    const inlineEl = makeConnectedEl()

    act(() => {
      const triggerProps = inlineHook.current.getTriggerProps({
        id: "inline-1",
        payload: { label: "Inline 1" },
      })
      triggerProps.onClick({
        defaultPrevented: false,
        currentTarget: inlineEl,
      } as unknown as React.MouseEvent<HTMLElement>)
      inlineHook.current
        .getRootProps()
        .onOpenChange(true, createCancelableOverlayDetails("trigger-press"))
    })
    expect(inlineHook.current.open).toBe(false)
    expect(inlineHook.current.activeTriggerId).toBeNull()
    expect(inlineHook.current.payload).toBeUndefined()
    const inlineFinalFocusVeto = inlineHook.current.getContentProps()
      .finalFocus as (t: "keyboard") => unknown
    expect(inlineFinalFocusVeto("keyboard")).toBe(true)

    inlineVeto = false
    inlineHook.rerender({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
      disabled: true,
    })
    act(() => {
      const triggerProps = inlineHook.current.getTriggerProps({
        id: "inline-disabled",
        payload: { label: "Disabled" },
      })
      triggerProps.onClick({
        defaultPrevented: false,
        currentTarget: inlineEl,
      } as unknown as React.MouseEvent<HTMLElement>)
    })
    expect(inlineHook.current.activeTriggerId).toBeNull()
    expect(inlineHook.current.payload).toBeUndefined()
    const inlineFinalFocusDisabled = inlineHook.current.getContentProps()
      .finalFocus as (t: "keyboard") => unknown
    expect(inlineFinalFocusDisabled("keyboard")).toBe(true)

    inlineHook.rerender({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
      disabled: false,
    })
    act(() => {
      const triggerProps = inlineHook.current.getTriggerProps({
        id: "inline-ok",
        payload: { label: "Accepted" },
      })
      triggerProps.onClick({
        defaultPrevented: false,
        currentTarget: inlineEl,
      } as unknown as React.MouseEvent<HTMLElement>)
      inlineHook.current
        .getRootProps()
        .onOpenChange(true, createCancelableOverlayDetails("trigger-press"))
    })
    expect(inlineHook.current.open).toBe(true)
    expect(inlineHook.current.activeTriggerId).toBe("inline-ok")
    expect(inlineHook.current.payload).toEqual({ label: "Accepted" })
    const inlineFinalFocusAccepted = inlineHook.current.getContentProps()
      .finalFocus as (t: "keyboard") => unknown
    expect(inlineFinalFocusAccepted("keyboard")).toBe(inlineEl)
  })

  it("exposes Cas 2 spread-ready root/trigger/content props compatible with all unmodified stock overlay primitives and primitive actionsRef", () => {
    const primitiveActionsRef: {
      current: AdaptiveOverlayPrimitiveActions | null
    } = { current: null }
    const hook = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer-bottom", md: "dialog" },
      actionsRef: primitiveActionsRef,
    })

    expect(hook.current.root.open).toBe(false)
    expect("modal" in hook.current.root).toBe(false)
    expect(hook.current.root.modal).toBeUndefined()
    expect(hook.current.modal).toBe(true)
    expect(typeof hook.current.root.onOpenChange).toBe("function")
    expect(typeof hook.current.root.onOpenChangeComplete).toBe("function")
    expect(typeof hook.current.trigger.ref).toBe("function")
    expect(typeof hook.current.trigger.onClick).toBe("function")
    expect(typeof hook.current.content.ref).toBe("function")
    expect(typeof hook.current.content.finalFocus).toBe("function")
    expect(typeof hook.current.hoverCardContent.ref).toBe("function")
    expect("finalFocus" in hook.current.hoverCardContent).toBe(false)
    expect("data-non-modal" in hook.current.hoverCardContent).toBe(false)

    const explicitModalHook = mountOverlayHook({
      nativeSurface: "dialog",
      modal: false,
    })
    expect("modal" in explicitModalHook.current.root).toBe(true)
    expect(explicitModalHook.current.root.modal).toBe(false)
    expect(explicitModalHook.current.modal).toBe(false)
    expect("data-non-modal" in explicitModalHook.current.hoverCardContent).toBe(
      false,
    )

    const trapFocusModalHook = mountOverlayHook({
      nativeSurface: "dialog",
      modal: "trap-focus",
    })
    expect("modal" in trapFocusModalHook.current.root).toBe(true)
    expect(trapFocusModalHook.current.root.modal).toBe("trap-focus")
    expect(trapFocusModalHook.current.modal).toBe("trap-focus")
    expect(trapFocusModalHook.current.content["data-non-modal"]).toBe("")

    expect(primitiveActionsRef.current).not.toBeNull()
    act(() => {
      hook.current.root.onOpenChange(
        true,
        createCancelableOverlayDetails("trigger-press"),
      )
    })
    expect(hook.current.open).toBe(true)

    act(() => media.setWidth(900))
    expect(hook.current.hoverCardContent["data-adaptive-swapped"]).toBe("")
    expect("finalFocus" in hook.current.hoverCardContent).toBe(false)

    act(() => {
      primitiveActionsRef.current?.close()
    })
    expect(hook.current.open).toBe(false)

    function StockOverlays() {
      const overlay = useAdaptiveOverlay({
        responsive: { base: "drawer", md: "dialog" },
      })
      return (
        <>
          <Drawer
            {...overlay.root}
            swipeDirection={overlay.drawerSwipeDirection}
          >
            <DrawerTrigger {...overlay.trigger}>Open</DrawerTrigger>
            <DrawerContent {...overlay.content} />
          </Drawer>
          <Dialog {...overlay.root}>
            <DialogTrigger {...overlay.trigger}>Open</DialogTrigger>
            <DialogContent {...overlay.content} />
          </Dialog>
          <Popover {...overlay.root}>
            <PopoverTrigger {...overlay.trigger}>Open</PopoverTrigger>
            <PopoverContent {...overlay.content} />
          </Popover>
          <Sheet {...overlay.root}>
            <SheetTrigger {...overlay.trigger}>Open</SheetTrigger>
            <SheetContent {...overlay.content} />
          </Sheet>
          <AlertDialog {...overlay.root}>
            <AlertDialogTrigger {...overlay.trigger}>Open</AlertDialogTrigger>
            <AlertDialogContent {...overlay.content} />
          </AlertDialog>
          <AlertDrawer {...overlay.root} edge="bottom">
            <AlertDrawerTrigger {...overlay.trigger}>Open</AlertDrawerTrigger>
            <AlertDrawerContent {...overlay.content} edge="bottom" />
          </AlertDrawer>
          <HoverCard {...overlay.root}>
            <HoverCardTrigger {...overlay.trigger}>Open</HoverCardTrigger>
            <HoverCardContent {...overlay.hoverCardContent} />
          </HoverCard>
        </>
      )
    }
    const root = createTestRoot()
    root.render(<StockOverlays />)
    expect(root.container.textContent).toBe("Open".repeat(7))
  })

  it("guards setOpen, close, and actionsRef.close against duplicate onOpenChange while preserving same-tick open->close transitions", () => {
    const calls: boolean[] = []
    const hook = mountOverlayHook({
      nativeSurface: "dialog",
      onOpenChange: (nextOpen) => {
        calls.push(nextOpen)
      },
    })

    act(() => {
      hook.current.close()
      hook.current.setOpen(false)
      hook.current.actionsRef.current.close()
    })
    expect(calls).toEqual([])
    expect(hook.current.open).toBe(false)

    // Same-tick setOpen(true) -> setOpen(false) commits both transitions,
    // while a trailing duplicate close() is deduplicated
    act(() => {
      hook.current.setOpen(true)
      hook.current.setOpen(false)
      hook.current.close()
    })
    expect(calls).toEqual([true, false])
    expect(hook.current.open).toBe(false)

    calls.length = 0
    act(() => {
      hook.current.setOpen(true)
      hook.current.setOpen(true)
    })
    expect(calls).toEqual([true])
    expect(hook.current.open).toBe(true)

    act(() => {
      hook.current.close()
      hook.current.close()
      hook.current.actionsRef.current.close()
    })
    expect(calls).toEqual([true, false])
    expect(hook.current.open).toBe(false)

    const controlledCalls: boolean[] = []
    const controlled = mountOverlayHook({
      nativeSurface: "dialog",
      open: false,
      onOpenChange: (nextOpen) => {
        controlledCalls.push(nextOpen)
      },
    })
    act(() => {
      controlled.current.close()
      controlled.current.actionsRef.current.close()
    })
    expect(controlledCalls).toEqual([])
  })

  it("compiles responsive tables once and integrates directly with useOverlayOutsideDismiss via overlay.root.onOpenChange, triggerRef, and handle", () => {
    const compileSpy = vi.spyOn(responsiveEngine, "compileResponsiveTable")
    const handle = createAdaptiveOverlayHandle<{ readonly id: string }>()
    const onOpenChange = vi.fn()
    const popupEl = document.body.appendChild(document.createElement("div"))
    const outsideEl = document.body.appendChild(document.createElement("div"))
    const handleEl = makeConnectedEl()
    const inlineEl = makeConnectedEl()
    onTestFinished(() => {
      popupEl.remove()
      outsideEl.remove()
    })

    let latestOverlay!: UseAdaptiveOverlayResult<
      "dialog",
      { readonly id: string }
    >

    function OutsideDismissHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "drawer-bottom", md: "dialog" },
        modal: "trap-focus",
        handle,
        onOpenChange,
      })
      latestOverlay = overlay
      useOverlayOutsideDismiss({
        open: overlay.open,
        modal: overlay.modal,
        popupRef: overlay.contentRef,
        onOpenChange: overlay.root.onOpenChange,
        getTriggerElement: () => overlay.triggerRef.current,
        handle,
      })
      return null
    }

    const root = createTestRoot()
    const cleanupHandleTrigger = handle.registerTrigger("trig-1", {
      element: handleEl,
      payload: { id: "1" },
    })

    let cleanupInlineRef: (() => void) | undefined
    let cleanupContentRef: (() => void) | undefined

    const dispatchMouseDown = (target: HTMLElement) => {
      const event = new MouseEvent("pointerdown", {
        bubbles: true,
        button: 0,
      })
      Object.defineProperty(event, "pointerType", { value: "mouse" })
      target.dispatchEvent(event)
    }

    try {
      root.render(<OutsideDismissHarness />)
      expect(compileSpy).toHaveBeenCalledTimes(1)
      expect(latestOverlay.drawerSwipeDirection).toBe("down")

      cleanupInlineRef = latestOverlay.trigger.ref(inlineEl)
      cleanupContentRef = latestOverlay.content.ref(popupEl)

      act(() => {
        handle.open("trig-1")
      })
      expect(latestOverlay.open).toBe(true)

      // Pressing either the inline triggerRef or handle-registered trigger does not dismiss
      act(() => {
        dispatchMouseDown(inlineEl)
        dispatchMouseDown(handleEl)
      })
      expect(latestOverlay.open).toBe(true)

      // Pressing outside dismisses via overlay.root.onOpenChange with outside-press details
      act(() => {
        dispatchMouseDown(outsideEl)
      })
      expect(latestOverlay.open).toBe(false)
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "outside-press" }),
      )

      // Calling overlay.root.onOpenChange directly with createCancelableChangeDetails works symmetrically
      act(() => {
        latestOverlay.root.onOpenChange(
          true,
          createCancelableChangeDetails({
            reason: "trigger-press",
            event: new Event("change"),
          }),
        )
      })
      expect(latestOverlay.open).toBe(true)
      expect(onOpenChange).toHaveBeenLastCalledWith(
        true,
        expect.objectContaining({ reason: "trigger-press" }),
      )
    } finally {
      cleanupContentRef?.()
      cleanupInlineRef?.()
      cleanupHandleTrigger()
      compileSpy.mockRestore()
    }
  })

  it("resolves overlay finalFocus through getContentProps across booleans, Refs, callbacks, disconnected nodes, and cross-realm elements", () => {
    const connected = makeConnectedEl()
    const disconnected = document.createElement("button")
    const customTarget = makeConnectedEl()

    class CrossRealmHTMLElement {
      readonly isConnected = true
      readonly ownerDocument: {
        readonly defaultView: {
          readonly HTMLElement: typeof CrossRealmHTMLElement
        }
      }
      constructor() {
        this.ownerDocument = {
          defaultView: { HTMLElement: CrossRealmHTMLElement },
        }
      }
      focus() {}
    }
    const crossRealmEl = new CrossRealmHTMLElement() as unknown as HTMLElement

    const hook = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
    })

    const resolveWith = (
      finalFocus: AdaptiveOverlayFinalFocus,
      interactionType: "keyboard" | "mouse" = "keyboard",
    ) => {
      const prop = hook.current.getContentProps({ finalFocus }).finalFocus
      return typeof prop === "function" ? prop(interactionType) : prop
    }

    // Without a connected trigger fallback (null / disconnected), defaults fall back to `true`
    expect(resolveWith(undefined, "keyboard")).toBe(true)
    expect(resolveWith(true, "keyboard")).toBe(true)
    const cleanupDisconnectedTrigger = hook.current.trigger.ref(disconnected)
    expect(resolveWith(undefined, "keyboard")).toBe(true)
    expect(resolveWith(true, "keyboard")).toBe(true)
    cleanupDisconnectedTrigger()

    // With a connected trigger fallback via trigger.ref
    const cleanupConnectedTrigger = hook.current.trigger.ref(connected)
    try {
      expect(resolveWith(false, "keyboard")).toBe(false)
      expect(resolveWith(true, "keyboard")).toBe(connected)
      expect(resolveWith(undefined, "keyboard")).toBe(connected)
      expect(resolveWith({ current: customTarget }, "mouse")).toBe(customTarget)
      expect(resolveWith({ current: disconnected }, "mouse")).toBe(false)
      expect(resolveWith({ current: null }, "mouse")).toBe(false)
      expect(resolveWith({ current: crossRealmEl }, "mouse")).toBe(crossRealmEl)

      const cb = vi.fn((interactionType: string) =>
        interactionType === "keyboard" ? customTarget : null,
      )
      expect(resolveWith(cb, "keyboard")).toBe(customTarget)
      expect(resolveWith(cb, "mouse")).toBe(connected)
      expect(resolveWith(() => false, "keyboard")).toBe(false)
      expect(resolveWith(() => undefined, "keyboard")).toBe(false)
      expect(resolveWith(() => true, "keyboard")).toBe(connected)
      expect(resolveWith(() => disconnected, "keyboard")).toBe(false)
      expect(resolveWith(() => crossRealmEl, "keyboard")).toBe(crossRealmEl)
    } finally {
      cleanupConnectedTrigger()
    }

    // Cross-realm connected element is also accepted as a trigger.ref fallback
    const cleanupCrossRealmTrigger = hook.current.trigger.ref(crossRealmEl)
    try {
      expect(resolveWith(undefined, "keyboard")).toBe(crossRealmEl)
    } finally {
      cleanupCrossRealmTrigger()
    }
  })

  it("defers live Surface Swaps for composition, gesture, embed, and popup until interaction settles through content props", async () => {
    let nextFrameId = 1
    const pendingFrames = new Map<number, FrameRequestCallback>()
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((callback) => {
        const id = nextFrameId++
        pendingFrames.set(id, callback)
        return id
      })
    const cafSpy = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation((id) => {
        pendingFrames.delete(id)
      })
    onTestFinished(() => {
      rafSpy.mockRestore()
      cafSpy.mockRestore()
    })
    const flushFrame = () =>
      act(async () => {
        // Let jsdom MutationObserver microtasks queue the retry rAF first.
        await Promise.resolve()
        const callbacks = [...pendingFrames.values()]
        pendingFrames.clear()
        for (const callback of callbacks) {
          callback(16)
        }
      })

    const contentEl = document.body.appendChild(document.createElement("div"))
    onTestFinished(() => contentEl.remove())

    const hook = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
    })

    const detachContent = hook.current.content.ref(contentEl)
    try {
      act(() => {
        hook.current.setOpen(true)
      })
      expect(hook.current.surface).toBe("drawer")

      // 1. IME composition defers swap until compositionend
      const input = contentEl.appendChild(document.createElement("input"))
      act(() => {
        input.dispatchEvent(new Event("compositionstart", { bubbles: true }))
        media.setWidth(900)
      })
      expect(hook.current.surface).toBe("drawer")
      expect(hook.current.content["data-adaptive-deferred"]).toBe("composition")
      expect(hook.current.hoverCardContent["data-adaptive-deferred"]).toBe(
        "composition",
      )

      act(() => {
        input.dispatchEvent(new Event("compositionend", { bubbles: true }))
      })
      await flushFrame()
      expect(hook.current.surface).toBe("dialog")
      expect(hook.current.content["data-adaptive-deferred"]).toBeUndefined()

      // 2. Active pointer gesture defers swap until pointerup
      const pointerDown = new Event("pointerdown", { bubbles: true })
      Object.defineProperty(pointerDown, "pointerId", { value: 7 })
      act(() => {
        contentEl.dispatchEvent(pointerDown)
        media.setWidth(400)
      })
      expect(hook.current.surface).toBe("dialog")
      expect(hook.current.content["data-adaptive-deferred"]).toBe("gesture")

      const pointerUp = new Event("pointerup", { bubbles: true })
      Object.defineProperty(pointerUp, "pointerId", { value: 7 })
      act(() => {
        document.dispatchEvent(pointerUp)
      })
      await flushFrame()
      expect(hook.current.surface).toBe("drawer")
      expect(hook.current.content["data-adaptive-deferred"]).toBeUndefined()

      // 3. Embedded / data-adaptive-defer node defers swap until removed
      const embedEl = contentEl.appendChild(document.createElement("div"))
      embedEl.setAttribute("data-adaptive-defer", "")
      act(() => {
        media.setWidth(900)
      })
      expect(hook.current.surface).toBe("drawer")
      expect(hook.current.content["data-adaptive-deferred"]).toBe("embed")

      act(() => {
        embedEl.remove()
      })
      await flushFrame()
      expect(hook.current.surface).toBe("dialog")
      expect(hook.current.content["data-adaptive-deferred"]).toBeUndefined()

      // 4. Expanded nested popup trigger defers swap until aria-expanded closes
      const popupTrigger = contentEl.appendChild(
        document.createElement("button"),
      )
      popupTrigger.setAttribute("aria-haspopup", "listbox")
      popupTrigger.setAttribute("aria-expanded", "true")
      act(() => {
        media.setWidth(400)
      })
      expect(hook.current.surface).toBe("dialog")
      expect(hook.current.content["data-adaptive-deferred"]).toBe("popup")

      act(() => {
        popupTrigger.setAttribute("aria-expanded", "false")
      })
      await flushFrame()
      expect(hook.current.surface).toBe("drawer")
      expect(hook.current.content["data-adaptive-deferred"]).toBeUndefined()
    } finally {
      detachContent()
    }
  })

  it("synthesizes live cancelable and propagation-tracking details when onOpenChange receives undefined details", () => {
    let observedDetails: AdaptiveOverlayChangeEventDetails | undefined
    const hook = mountOverlayHook({
      nativeSurface: "dialog",
      onOpenChange: (_nextOpen, details) => {
        observedDetails = details
        expect(details.isCanceled).toBe(false)
        expect(details.isPropagationAllowed).toBe(false)
        details.allowPropagation()
        details.cancel()
        details.preventUnmountOnClose?.()
      },
    })

    act(() => {
      hook.current.root.onOpenChange(true, undefined)
    })

    expect(hook.current.open).toBe(false)
    expect(observedDetails?.reason).toBe("none")
    expect(observedDetails?.event).toBeInstanceOf(Event)
    expect(observedDetails?.trigger).toBeUndefined()
    expect(observedDetails?.isCanceled).toBe(true)
    expect(observedDetails?.isPropagationAllowed).toBe(true)
  })

  it("resets useDrilldown owned by a RetainedBranch-held child on destination-missing close even when RetainedBranch bails out the child render", () => {
    const onStackChange = vi.fn()
    let latestOverlay!: UseAdaptiveOverlayResult
    let latestDrilldown!: UseDrilldownResult<string>
    let childRenders = 0

    function BranchChild({
      overlay,
    }: {
      readonly overlay: UseAdaptiveOverlayResult
    }) {
      childRenders += 1
      const drilldown = useDrilldown<string>({ onStackChange })
      latestDrilldown = drilldown
      drilldown.bindOverlay(overlay.root)
      return <span>retained-child</span>
    }

    function Harness({ available }: { readonly available: boolean }) {
      const overlay = useAdaptiveOverlay()
      latestOverlay = overlay
      return (
        <Adaptive
          overlay={overlay}
          base={available ? <BranchChild overlay={overlay} /> : null}
        />
      )
    }

    const root = createTestRoot()
    root.render(<Harness available={true} />)

    act(() => {
      latestOverlay.setOpen(true)
    })
    act(() => {
      latestDrilldown.push("details")
    })
    expect(latestDrilldown.depth).toBe(1)
    expect(onStackChange).toHaveBeenLastCalledWith(["root", "details"])
    onStackChange.mockClear()

    const rendersBeforeMissing = childRenders
    // Removing the branch while open makes RetainedBranch return the held element
    // reference so BranchChild bails out of rendering during destination-missing close.
    // Persistent effect-subscribed observeClose must still run drilldown.reset().
    root.render(<Harness available={false} />)
    expect(latestOverlay.open).toBe(false)
    expect(childRenders).toBe(rendersBeforeMissing)
    expect(onStackChange).toHaveBeenCalledTimes(1)
    expect(onStackChange).toHaveBeenLastCalledWith(["root"])
  })

  it("keeps persistent observeClose active for bailed-out memoized/children subtrees across normal close, mid-exit swap, and clean unmount", () => {
    let latestOverlay!: UseAdaptiveOverlayResult
    let latestDrilldown!: UseDrilldownResult<string>
    let latestStaged!: UseStagedValueResult<string>
    let memoRenders = 0
    const onStackChange = vi.fn()

    const MemoObserver = memo(
      function MemoObserver({
        getOverlay,
      }: {
        readonly getOverlay: () => UseAdaptiveOverlayResult
      }) {
        memoRenders += 1
        const overlay = getOverlay()
        const drilldown = useDrilldown<string>({ onStackChange })
        const staged = useStagedValue({ defaultValue: "committed" })
        latestDrilldown = drilldown
        latestStaged = staged
        const stagedOverlay = staged.bindOverlay(overlay)
        drilldown.bindOverlay(stagedOverlay.root)
        return <span>memo-child</span>
      },
      () => true,
    )

    function HostShell({
      children,
    }: {
      readonly children?: ReactNode | undefined
    }) {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "drawer", md: "dialog" },
      })
      latestOverlay = overlay
      return <>{children}</>
    }

    const getOverlay = () => latestOverlay
    const stableChild = <MemoObserver getOverlay={getOverlay} />

    const root = createTestRoot()
    root.render(<HostShell>{stableChild}</HostShell>)
    expect(memoRenders).toBe(1)

    // 1. Normal close while memoized child bails out of HostShell's open/close renders
    act(() => {
      latestOverlay.setOpen(true)
    })
    expect(memoRenders).toBe(1)
    act(() => {
      latestDrilldown.push("sub")
      latestStaged.setDraft("draft-1")
    })
    const rendersBeforeClose = memoRenders

    act(() => {
      latestOverlay.setOpen(false)
    })
    expect(memoRenders).toBe(rendersBeforeClose)
    act(() => {
      latestOverlay.root.onOpenChangeComplete(false)
    })
    expect(latestDrilldown.stack).toEqual(["root"])
    expect(latestStaged.draft).toBe("committed")

    // 2. Mid-exit Surface Swap synthesizes close while memoized child bails out
    act(() => {
      latestOverlay.setOpen(true)
    })
    act(() => {
      latestDrilldown.push("sub-2")
      latestStaged.setDraft("draft-2")
    })
    act(() => {
      latestOverlay.setOpen(false)
    })
    act(() => {
      media.setWidth(900)
    })
    expect(latestOverlay.surface).toBe("dialog")
    expect(latestDrilldown.stack).toEqual(["root"])
    expect(latestStaged.draft).toBe("committed")

    // 3. Unmounting the observer child unsubscribes it cleanly
    onStackChange.mockClear()
    root.render(<HostShell />)
    act(() => {
      latestOverlay.setOpen(true)
    })
    act(() => {
      latestOverlay.setOpen(false)
    })
    act(() => {
      latestOverlay.root.onOpenChangeComplete(false)
    })
    expect(onStackChange).not.toHaveBeenCalled()

    // 4. StrictMode double-effect mount -> cleanup -> remount preserves persistent observeClose
    const strictRoot = createTestRoot()
    strictRoot.render(
      <StrictMode>
        <HostShell>{stableChild}</HostShell>
      </StrictMode>,
    )
    act(() => {
      latestOverlay.setOpen(true)
    })
    act(() => {
      latestDrilldown.push("strict-sub")
      latestStaged.setDraft("strict-draft")
    })
    act(() => {
      latestOverlay.setOpen(false)
    })
    act(() => {
      latestOverlay.root.onOpenChangeComplete(false)
    })
    expect(latestDrilldown.stack).toEqual(["root"])
    expect(latestStaged.draft).toBe("committed")
  })

  it("preserves useDrilldown and useStagedValue return/bindOverlay identity and keeps observeClose active when a memoized child calls parent bindOverlay", () => {
    let latestOverlay!: UseAdaptiveOverlayResult
    const seenDrilldown: UseDrilldownResult<string>[] = []
    const seenStaged: UseStagedValueResult<string>[] = []
    let memoChildRenders = 0

    const MemoBinder = memo(
      function MemoBinder({
        bindStaged,
        bindDrilldown,
        getOverlay,
      }: {
        readonly bindStaged: UseStagedValueResult<string>["bindOverlay"]
        readonly bindDrilldown: UseDrilldownResult<string>["bindOverlay"]
        readonly getOverlay: () => UseAdaptiveOverlayResult
      }) {
        memoChildRenders += 1
        const stagedOverlay = bindStaged(getOverlay())
        bindDrilldown(stagedOverlay.root)
        return <span>memo-binder</span>
      },
      () => true,
    )

    function ParentHarness({ tick }: { readonly tick: number }) {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "drawer", md: "dialog" },
      })
      const drilldown = useDrilldown<string>()
      const staged = useStagedValue({ defaultValue: "committed" })
      latestOverlay = overlay
      seenDrilldown.push(drilldown)
      seenStaged.push(staged)
      return (
        <div data-tick={tick}>
          <MemoBinder
            bindStaged={staged.bindOverlay}
            bindDrilldown={drilldown.bindOverlay}
            getOverlay={() => latestOverlay}
          />
        </div>
      )
    }

    const root = createTestRoot()
    root.render(<ParentHarness tick={0} />)
    root.render(<ParentHarness tick={1} />)

    // Unrelated parent re-renders preserve referential identity of both hooks and bindOverlay
    expect(seenDrilldown[1]).toBe(seenDrilldown[0])
    expect(seenStaged[1]).toBe(seenStaged[0])
    expect(memoChildRenders).toBe(1)

    act(() => {
      latestOverlay.setOpen(true)
      seenDrilldown[0]!.push("step-2")
      seenStaged[0]!.setDraft("dirty")
    })
    // Parent re-rendered multiple times while MemoBinder bailed out; close must still reset both
    expect(memoChildRenders).toBe(1)
    act(() => {
      latestOverlay.setOpen(false)
    })
    act(() => {
      latestOverlay.root.onOpenChangeComplete(false)
    })
    expect(seenDrilldown.at(-1)?.stack).toEqual(["root"])
    expect(seenStaged.at(-1)?.draft).toBe("committed")
  })

  it("preserves single-mounted-root getRootProps({ onOpenChangeComplete }) isolation across Drawer and Dialog branches", () => {
    const drawerComplete = vi.fn()
    const dialogComplete = vi.fn()
    const sessionComplete = vi.fn()
    let latestOverlay!: UseAdaptiveOverlayResult

    function MockRoot({
      actionsRef,
      children,
    }: {
      readonly actionsRef: UseAdaptiveOverlayResult["root"]["actionsRef"]
      readonly children?: ReactNode | undefined
    }) {
      useLayoutEffect(() => {
        actionsRef.current = {
          close: () => {},
          unmount: () => {},
        }
        return () => {
          actionsRef.current = null
        }
      }, [actionsRef])
      return <>{children}</>
    }

    function Harness() {
      const overlay = useAdaptiveOverlay({
        onOpenChangeComplete: sessionComplete,
      })
      latestOverlay = overlay
      return (
        <Adaptive
          overlay={overlay}
          base={
            <MockRoot
              {...overlay.getRootProps({
                onOpenChangeComplete: drawerComplete,
              })}
            >
              drawer
            </MockRoot>
          }
          md={
            <MockRoot
              {...overlay.getRootProps({
                onOpenChangeComplete: dialogComplete,
              })}
            >
              dialog
            </MockRoot>
          }
        />
      )
    }

    const root = createTestRoot()
    root.render(<Harness />)
    expect(root.container.textContent).toBe("drawer")

    // Mid-exit swap on base synthesizes close ONLY for the mounted Drawer root, never Dialog
    act(() => {
      latestOverlay.setOpen(true)
    })
    act(() => {
      latestOverlay.setOpen(false)
    })
    act(() => {
      media.setWidth(900)
    })
    expect(root.container.textContent).toBe("dialog")
    expect(drawerComplete).toHaveBeenCalledTimes(1)
    expect(drawerComplete).toHaveBeenCalledWith(false)
    expect(dialogComplete).not.toHaveBeenCalled()
    expect(sessionComplete).toHaveBeenCalledTimes(1)
    expect(sessionComplete).toHaveBeenCalledWith(false)
  })

  it("publishes a memoized session descriptor whose id advances only on accepted openings and tracks ended, live, and withdrawing", () => {
    const observedPhases: Array<{ id: number; phase: string }> = []
    let vetoOpen = true
    let latestOverlay!: UseAdaptiveOverlayResult

    function SessionHarness({
      tick = 0,
      open,
    }: {
      readonly tick?: number
      readonly open?: boolean
    }) {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: {
          base: "drawer-bottom",
          sm: "drawer-right",
          md: "dialog",
        },
        open,
        onOpenChange(nextOpen, details) {
          if (nextOpen && vetoOpen) details.cancel()
        },
      })
      latestOverlay = overlay
      observedPhases.push({
        id: overlay.session.id,
        phase: overlay.session.phase,
      })
      return <span data-tick={tick}>{overlay.surface}</span>
    }

    const initiallyOpen = mountOverlayHook({ defaultOpen: true })
    expect(initiallyOpen.current.session).toEqual({ id: 1, phase: "live" })

    const root = createTestRoot()
    root.render(<SessionHarness tick={0} />)
    const initialSession = latestOverlay.session
    expect(initialSession).toEqual({ id: 0, phase: "ended" })

    // Unrelated re-render preserves exact session reference identity
    root.render(<SessionHarness tick={1} />)
    expect(latestOverlay.session).toBe(initialSession)

    // Vetoed open leaves id and phase untouched
    act(() => {
      latestOverlay.setOpen(true)
    })
    expect(latestOverlay.session).toBe(initialSession)

    // Accepted open advances session.id 0 -> 1 and enters live phase
    vetoOpen = false
    act(() => {
      latestOverlay.setOpen(true)
    })
    const openSession = latestOverlay.session
    expect(openSession).toEqual({ id: 1, phase: "live" })

    // Same-surface edge morph keeps the same session id and reference
    act(() => media.setWidth(700))
    expect(latestOverlay.edge).toBe("right")
    expect(latestOverlay.session).toBe(openSession)

    // Live Surface Swap transitions through withdrawing without bumping session.id
    observedPhases.length = 0
    act(() => media.setWidth(900))
    expect(latestOverlay.surface).toBe("dialog")
    expect(observedPhases).toContainEqual({ id: 1, phase: "withdrawing" })
    expect(latestOverlay.session).toEqual({ id: 1, phase: "live" })

    // Close edge bumps transitionGeneration while keeping session.id=1 and phase="live" until exit finishes
    const genBeforeClose = latestOverlay.transitionGeneration
    act(() => {
      latestOverlay.setOpen(false)
    })
    expect(latestOverlay.transitionGeneration).toBe(genBeforeClose + 1)
    expect(latestOverlay.session).toEqual({ id: 1, phase: "live" })

    // Completing exit transitions phase -> "ended" with the same id
    act(() => {
      latestOverlay.root.onOpenChangeComplete(false)
    })
    expect(latestOverlay.session).toEqual({ id: 1, phase: "ended" })

    // Fresh reopen advances id -> 2
    act(() => {
      latestOverlay.setOpen(true)
    })
    expect(latestOverlay.session).toEqual({ id: 2, phase: "live" })

    // Mid-exit reopen advances id -> 3 without passing through ended
    act(() => {
      latestOverlay.setOpen(false)
    })
    expect(latestOverlay.session).toEqual({ id: 2, phase: "live" })
    act(() => {
      latestOverlay.setOpen(true)
    })
    expect(latestOverlay.session).toEqual({ id: 3, phase: "live" })

    // Mid-exit Surface Swap passes through withdrawing then settles to ended
    observedPhases.length = 0
    act(() => {
      latestOverlay.setOpen(false)
    })
    act(() => media.setWidth(400))
    expect(observedPhases).toContainEqual({ id: 3, phase: "withdrawing" })
    expect(latestOverlay.session).toEqual({ id: 3, phase: "ended" })

    // Controlled close symmetry: rejected dismissal keeps id/phase; external close ends after completion
    const controlled = mountOverlayHook({
      nativeSurface: "dialog",
      open: true,
    })
    expect(controlled.current.session).toEqual({ id: 1, phase: "live" })
    act(() => {
      controlled.current.close()
    })
    expect(controlled.current.session).toEqual({ id: 1, phase: "live" })
    controlled.rerender({ nativeSurface: "dialog", open: false })
    expect(controlled.current.session).toEqual({ id: 1, phase: "live" })
    act(() => {
      controlled.current.root.onOpenChangeComplete(false)
    })
    expect(controlled.current.session).toEqual({ id: 1, phase: "ended" })
  })

  it("keeps overlay.root and keyed getRootProps({ onOpenChangeComplete }) actionsRef stable across re-renders", () => {
    const stableA = vi.fn()
    const stableB = vi.fn()
    const inlineLog: Array<{ tick: number; open: boolean }> = []
    const snapshots: Array<{
      root: UseAdaptiveOverlayResult["root"]
      defaultGetRoot: UseAdaptiveOverlayResult["root"]
      refA: UseAdaptiveOverlayResult["root"]["actionsRef"]
      refB: UseAdaptiveOverlayResult["root"]["actionsRef"]
      refInline: UseAdaptiveOverlayResult["root"]["actionsRef"]
    }> = []
    let latestOverlay!: UseAdaptiveOverlayResult

    function MountedInlineRoot({
      actionsRef,
    }: {
      readonly actionsRef: UseAdaptiveOverlayResult["root"]["actionsRef"]
    }) {
      useLayoutEffect(() => {
        actionsRef.current = { close: () => {}, unmount: () => {} }
        return () => {
          actionsRef.current = null
        }
      }, [actionsRef])
      return null
    }

    function StabilityHarness({ tick }: { readonly tick: number }) {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "drawer", md: "dialog" },
      })
      latestOverlay = overlay
      const defaultGetRoot = overlay.getRootProps()
      const propsA = overlay.getRootProps({ onOpenChangeComplete: stableA })
      const propsB = overlay.getRootProps({ onOpenChangeComplete: stableB })
      const propsInline = overlay.getRootProps({
        onOpenChangeComplete: (open: boolean) => {
          inlineLog.push({ tick, open })
        },
      })
      snapshots.push({
        root: overlay.root,
        defaultGetRoot,
        refA: propsA.actionsRef,
        refB: propsB.actionsRef,
        refInline: propsInline.actionsRef,
      })
      return <MountedInlineRoot actionsRef={propsInline.actionsRef} />
    }

    const root = createTestRoot()
    root.render(<StabilityHarness tick={0} />)
    root.render(<StabilityHarness tick={1} />)
    root.render(<StabilityHarness tick={2} />)

    expect(snapshots).toHaveLength(3)
    expect(snapshots[0]!.defaultGetRoot).toBe(snapshots[0]!.root)
    expect(snapshots[1]!.root).toBe(snapshots[0]!.root)
    expect(snapshots[2]!.root).toBe(snapshots[0]!.root)
    expect(snapshots[1]!.refA).toBe(snapshots[0]!.refA)
    expect(snapshots[2]!.refA).toBe(snapshots[0]!.refA)
    expect(snapshots[1]!.refB).toBe(snapshots[0]!.refB)
    expect(snapshots[2]!.refB).toBe(snapshots[0]!.refB)
    expect(snapshots[1]!.refInline).toBe(snapshots[0]!.refInline)
    expect(snapshots[2]!.refInline).toBe(snapshots[0]!.refInline)
    expect(snapshots[0]!.refA).not.toBe(snapshots[0]!.refB)
    expect(snapshots[0]!.refA).not.toBe(snapshots[0]!.refInline)
    expect(snapshots[0]!.refB).not.toBe(snapshots[0]!.refInline)

    // Latest inline callback (tick=2) receives synthesized close on mid-exit swap
    act(() => {
      latestOverlay.setOpen(true)
    })
    act(() => {
      latestOverlay.setOpen(false)
    })
    act(() => media.setWidth(900))
    expect(inlineLog).toEqual([{ tick: 2, open: false }])
    expect(stableA).not.toHaveBeenCalled()
    expect(stableB).not.toHaveBeenCalled()
  })

  it("attaches observeClose on getNativeRootProps so bound drilldown and staged value survive Surface Swaps and slot switches and reset once on real close", () => {
    media.setWidth(1024)
    const onStackChange = vi.fn()
    let latestOverlay!: UseAdaptiveOverlayResult<"menubar">
    let latestDrilldown!: UseDrilldownResult<string>
    let fileNativeRoot!: AdaptiveOverlayNativeRootProps
    let editNativeRoot!: AdaptiveOverlayNativeRootProps

    function MultiSlotNativeHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "menubar",
        responsive: { base: "drawer", md: "menubar" },
      })
      const drilldown = useDrilldown<string>({ onStackChange })
      latestOverlay = overlay
      latestDrilldown = drilldown
      fileNativeRoot = drilldown.bindOverlay(overlay.getNativeRootProps("file"))
      editNativeRoot = drilldown.bindOverlay(overlay.getNativeRootProps("edit"))
      return null
    }

    const root = createTestRoot()
    root.render(<MultiSlotNativeHarness />)

    const rootObserve = (
      latestOverlay.root.onOpenChangeComplete as unknown as {
        observeClose?: unknown
      }
    ).observeClose
    const nativeObserve = (
      fileNativeRoot.onOpenChangeComplete as unknown as {
        observeClose?: unknown
      }
    ).observeClose
    expect(typeof nativeObserve).toBe("function")
    expect(nativeObserve).toBe(rootObserve)

    // Open slot "file" and advance drilldown
    act(() => {
      fileNativeRoot.onOpenChange(
        true,
        createCancelableOverlayDetails("trigger-press"),
      )
    })
    act(() => {
      latestDrilldown.push("export")
    })
    expect(latestOverlay.open).toBe(true)
    expect(latestOverlay.activeTriggerId).toBe("file")
    expect(latestDrilldown.stack).toEqual(["root", "export"])
    onStackChange.mockClear()

    // Switch slot "file" -> "edit" and simulate departing "file" popup finishing close:
    // bound drilldown MUST stay intact.
    const departingFileRoot = fileNativeRoot
    act(() => {
      editNativeRoot.onOpenChange(
        true,
        createCancelableOverlayDetails("trigger-press"),
      )
    })
    act(() => {
      departingFileRoot.onOpenChangeComplete(false)
    })
    expect(latestOverlay.activeTriggerId).toBe("edit")
    expect(latestDrilldown.stack).toEqual(["root", "export"])

    // Live Surface Swap menubar -> drawer: departing native root firing complete(false)
    // MUST NOT reset drilldown.
    const departingEditRoot = editNativeRoot
    act(() => media.setWidth(400))
    expect(latestOverlay.surface).toBe("drawer")
    act(() => {
      departingEditRoot.onOpenChangeComplete(false)
    })
    expect(latestDrilldown.stack).toEqual(["root", "export"])

    // Real close resets drilldown exactly once
    act(() => {
      latestOverlay.setOpen(false)
    })
    act(() => {
      latestOverlay.root.onOpenChangeComplete(false)
    })
    expect(latestDrilldown.stack).toEqual(["root"])
    expect(onStackChange).toHaveBeenCalledTimes(1)
    root.unmount()

    // Single-slot persistent native root (e.g. Select / ContextMenu) composed with useStagedValue:
    // survives live Surface Swap (departing native complete(false)) and discards on real close.
    act(() => media.setWidth(1024))
    let singleOverlay!: UseAdaptiveOverlayResult<"select">
    let latestStaged!: UseStagedValueResult<string>
    let boundNativeRoot!: AdaptiveOverlayNativeRootProps

    function SingleSlotStagedHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "select",
        responsive: { base: "drawer", md: "select" },
      })
      const staged = useStagedValue({ defaultValue: "committed" })
      singleOverlay = overlay
      latestStaged = staged
      boundNativeRoot = staged.bindOverlay({
        root: overlay.getNativeRootProps(),
      }).root
      return null
    }

    const singleRoot = createTestRoot()
    singleRoot.render(<SingleSlotStagedHarness />)
    act(() => {
      boundNativeRoot.onOpenChange(
        true,
        createCancelableOverlayDetails("trigger-press"),
      )
    })
    act(() => {
      latestStaged.setDraft("dirty")
    })
    expect(singleOverlay.open).toBe(true)
    expect(latestStaged.draft).toBe("dirty")

    // Live Surface Swap select -> drawer: departing select firing complete(false) keeps draft
    const departingSelectRoot = boundNativeRoot
    act(() => media.setWidth(400))
    expect(singleOverlay.surface).toBe("drawer")
    act(() => {
      departingSelectRoot.onOpenChangeComplete(false)
    })
    expect(latestStaged.draft).toBe("dirty")

    // Mid-exit swap synthesizes close and discards draft
    act(() => {
      singleOverlay.setOpen(false)
    })
    act(() => media.setWidth(1024))
    expect(singleOverlay.surface).toBe("select")
    expect(latestStaged.draft).toBe("committed")
  })

  it("drives useBarRetractionLock through overlay.session across live, withdrawing, exiting, and ended phases", async () => {
    const controller = createBarRetractionLockController()
    const triggerEl = makeConnectedEl()
    const fallbackEl = makeConnectedEl()
    const fallbackRef = { current: fallbackEl }
    let latestOverlay!: UseAdaptiveOverlayResult

    function LockHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "drawer", md: "dialog" },
      })
      latestOverlay = overlay
      useBarRetractionLock(overlay, fallbackRef)
      return null
    }

    const root = createTestRoot()
    root.render(
      <BarRetractionLockContext value={controller}>
        <LockHarness />
      </BarRetractionLockContext>,
    )
    const detachTrigger = latestOverlay.trigger.ref(triggerEl)
    try {
      expect(controller.isLocked()).toBe(false)

      act(() => {
        latestOverlay.setOpen(true)
      })
      expect(controller.isLocked()).toBe(true)

      // Live Surface Swap keeps the same Retraction Lock active
      act(() => media.setWidth(900))
      expect(latestOverlay.surface).toBe("dialog")
      expect(controller.isLocked()).toBe(true)

      // Closing keeps lock active while exiting until exit completes
      act(() => {
        latestOverlay.setOpen(false)
      })
      expect(controller.isLocked()).toBe(true)

      // Disconnect trigger before exit completes -> fallback receives focus
      triggerEl.remove()
      document.body.focus()
      act(() => {
        latestOverlay.root.onOpenChangeComplete(false)
      })
      expect(controller.isLocked()).toBe(false)
      await Promise.resolve()
      expect(document.activeElement).toBe(fallbackEl)
    } finally {
      detachTrigger()
    }
  })

  it("stabilizes getTriggerProps refs and fast-paths empty overrides without handle subscription loops", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly x: number }>()
    const fullNotifications = vi.fn()
    onTestFinished(handle.subscribe(fullNotifications))

    const callerRef = vi.fn()
    const seenRefs: unknown[] = []
    const seenMergedRefs: unknown[] = []
    let latestOverlay!: UseAdaptiveOverlayResult<
      "dialog",
      { readonly x: number }
    >
    let renderCount = 0

    function Harness({
      x,
      mounted = true,
    }: {
      readonly x: number
      readonly mounted?: boolean
    }) {
      renderCount += 1
      const snapshot = useSyncExternalStore(
        handle.subscribe,
        handle.getSnapshot,
        handle.getServerSnapshot,
      )
      const overlay = useAdaptiveOverlay<"dialog", { readonly x: number }>({
        handle,
        nativeSurface: "dialog",
        responsive: { base: "drawer", md: "dialog" },
      })
      latestOverlay = overlay
      expect(overlay.getTriggerProps()).toBe(overlay.trigger)
      expect(overlay.getTriggerProps({})).toBe(overlay.trigger)

      const base = overlay.getTriggerProps({ id: "a", payload: { x } })
      const merged = overlay.getTriggerProps({
        id: "a",
        payload: { x },
        ref: callerRef,
      })
      seenRefs.push(base.ref)
      seenMergedRefs.push(merged.ref)
      return (
        <div data-count={snapshot.triggerCount}>
          {mounted ? <button {...merged}>Open</button> : null}
        </div>
      )
    }

    const root = createTestRoot()
    root.render(<Harness x={1} />)
    expect(handle.getSnapshot().triggerCount).toBe(1)
    expect(handle.getTrigger("a")?.payload).toEqual({ x: 1 })
    expect(callerRef).toHaveBeenCalledTimes(1)

    const rendersAfterMount = renderCount
    fullNotifications.mockClear()
    callerRef.mockClear()

    // Unchanged inline payload across parent re-render: stable ref, 0 fullSlice notifications, 0 callerRef churn
    root.render(<Harness x={1} />)
    expect(renderCount).toBe(rendersAfterMount + 1)
    expect(seenRefs[1]).toBe(seenRefs[0])
    expect(seenMergedRefs[1]).toBe(seenMergedRefs[0])
    expect(handle.getSnapshot().triggerCount).toBe(1)
    expect(fullNotifications).not.toHaveBeenCalled()
    expect(callerRef).not.toHaveBeenCalled()

    // Open via trigger "a" and update payload: syncs live without unregistering trigger
    act(() => handle.open("a"))
    expect(latestOverlay.payload).toEqual({ x: 1 })
    fullNotifications.mockClear()

    root.render(<Harness x={2} />)
    expect(handle.getSnapshot().triggerCount).toBe(1)
    expect(handle.getTrigger("a")?.payload).toEqual({ x: 2 })
    expect(latestOverlay.payload).toEqual({ x: 2 })
    expect(callerRef).not.toHaveBeenCalled()
    expect(fullNotifications).toHaveBeenCalledTimes(1)

    root.render(<Harness x={2} mounted={false} />)
    expect(handle.getSnapshot().triggerCount).toBe(0)
    expect(handle.getTrigger("a")).toBeUndefined()
  })

  it("unblocks deferred Surface Swaps when an editable trigger detaches mid-gesture or mid-composition while preserving live drag reattach", async () => {
    const pendingFrames = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        const id = nextFrameId++
        pendingFrames.set(id, cb)
        return id
      })
    const cafSpy = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation((id: number) => {
        pendingFrames.delete(id)
      })
    onTestFinished(() => {
      rafSpy.mockRestore()
      cafSpy.mockRestore()
    })
    const flushFrame = () =>
      act(async () => {
        await Promise.resolve()
        const callbacks = [...pendingFrames.values()]
        pendingFrames.clear()
        for (const cb of callbacks) cb(16)
      })
    const pointerEvent = (type: string, pointerId: number) => {
      const event = new Event(type, { bubbles: true })
      Object.defineProperty(event, "pointerId", { value: pointerId })
      return event
    }

    const contentEl = document.body.appendChild(document.createElement("div"))
    const triggerInput = document.body.appendChild(
      document.createElement("input"),
    )
    onTestFinished(() => {
      contentEl.remove()
      triggerInput.remove()
    })

    const hook = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
    })

    let detachContent = hook.current.content.ref(contentEl)
    let detachTrigger = hook.current.trigger.ref(triggerInput)
    try {
      act(() => hook.current.setOpen(true))
      expect(hook.current.surface).toBe("drawer")

      // 1. Gesture wedge: pointerdown on editable trigger -> detach -> pointerup on document unblocks swap
      act(() => {
        triggerInput.dispatchEvent(pointerEvent("pointerdown", 11))
        media.setWidth(900)
      })
      expect(hook.current.surface).toBe("drawer")
      expect(hook.current.content["data-adaptive-deferred"]).toBe("gesture")
      act(() => detachTrigger())
      act(() => document.dispatchEvent(pointerEvent("pointerup", 11)))
      await flushFrame()
      expect(hook.current.surface).toBe("dialog")
      expect(hook.current.content["data-adaptive-deferred"]).toBeUndefined()

      // 2. Composition wedge: compositionstart on editable trigger -> detach unblocks swap
      detachTrigger = hook.current.trigger.ref(triggerInput)
      act(() => {
        triggerInput.dispatchEvent(
          new Event("compositionstart", { bubbles: true }),
        )
        media.setWidth(400)
      })
      expect(hook.current.surface).toBe("dialog")
      expect(hook.current.content["data-adaptive-deferred"]).toBe("composition")
      act(() => detachTrigger())
      await flushFrame()
      expect(hook.current.surface).toBe("drawer")
      expect(hook.current.content["data-adaptive-deferred"]).toBeUndefined()

      // 3. Reattaching content ref mid-drag must NOT drop active pointers prematurely
      act(() => {
        contentEl.dispatchEvent(pointerEvent("pointerdown", 12))
        detachContent()
        detachContent = hook.current.content.ref(contentEl)
        media.setWidth(900)
      })
      expect(hook.current.surface).toBe("drawer")
      expect(hook.current.content["data-adaptive-deferred"]).toBe("gesture")
      act(() => document.dispatchEvent(pointerEvent("pointerup", 12)))
      await flushFrame()
      expect(hook.current.surface).toBe("dialog")
      expect(hook.current.content["data-adaptive-deferred"]).toBeUndefined()
    } finally {
      detachTrigger()
      detachContent()
    }
  })

  it("renders OverlayBranch once per parent re-render without setHeld double-renders while preserving mid-open withdrawal fallback", () => {
    let latestOverlay!: UseAdaptiveOverlayResult
    let overlayBranchReads = 0
    let parentRenders = 0

    function BranchHarness({
      tick,
      available = true,
      vetoClose = false,
    }: {
      readonly tick: number
      readonly available?: boolean
      readonly vetoClose?: boolean
    }) {
      parentRenders += 1
      const overlay = useAdaptiveOverlay({
        onOpenChange(nextOpen, details) {
          if (!nextOpen && vetoClose) details.cancel()
        },
      })
      latestOverlay = overlay
      const branchEl = <span data-tick={tick}>branch-{tick}</span>
      let inRenderBranch = true
      const branches: Record<string, ReactNode> = {}
      if (available) {
        Object.defineProperty(branches, "base", {
          enumerable: true,
          get() {
            if (!inRenderBranch) overlayBranchReads += 1
            return branchEl
          },
        })
      }
      const element = overlay.renderBranch("base", branches)
      inRenderBranch = false
      return <>{element}</>
    }

    const root = createTestRoot()
    root.render(<BranchHarness tick={0} />)
    expect(root.container.textContent).toBe("branch-0")

    const rendersBeforeClosed = parentRenders
    overlayBranchReads = 0
    root.render(<BranchHarness tick={1} />)
    expect(parentRenders).toBe(rendersBeforeClosed + 1)
    expect(root.container.textContent).toBe("branch-1")
    expect(overlayBranchReads).toBe(1)

    act(() => latestOverlay.setOpen(true))
    const rendersBeforeOpen = parentRenders
    overlayBranchReads = 0
    root.render(<BranchHarness tick={2} />)
    expect(parentRenders).toBe(rendersBeforeOpen + 1)
    expect(root.container.textContent).toBe("branch-2")
    expect(overlayBranchReads).toBe(1)

    root.render(<BranchHarness tick={3} available={false} vetoClose />)
    expect(latestOverlay.open).toBe(true)
    expect(root.container.textContent).toBe("branch-2")
    root.render(<BranchHarness tick={4} available={false} />)
    act(() => latestOverlay.setOpen(false))
    expect(root.container.textContent).toBe("")
  })
})
