// @vitest-environment jsdom
import { act } from "react"
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest"

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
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
  type AdaptiveOverlayPrimitiveActions,
  type UseAdaptiveOverlayOptions,
} from "@/hooks/use-adaptive-overlay"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"
import { createOverlayChangeEventDetails } from "@/lib/overlay-surface-contract"
import * as responsiveEngine from "@/lib/responsive-engine"
import { installMediaQueries } from "../../../setup/media-queries"
import { renderHook } from "../../../setup/react-client"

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

    // Open vetoed synchronously -> stays closed, transitionGeneration unchanged
    const openDetails = createCancelableOverlayDetails("trigger-press")
    act(() => {
      hook.current.getRootProps().onOpenChange(true, openDetails)
    })
    expect(openDetails.isCanceled).toBe(true)
    expect(hook.current.open).toBe(false)
    expect(hook.current.transitionGeneration).toBe(0)

    // Allow open -> commits
    blockOpen = false
    act(() => {
      hook.current
        .getRootProps()
        .onOpenChange(true, createCancelableOverlayDetails("trigger-press"))
    })
    expect(hook.current.open).toBe(true)
    expect(hook.current.transitionGeneration).toBe(1)

    // Close vetoed synchronously -> stays open, transitionGeneration unchanged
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

  it("deduplicates open-swap completions, synthesizes exact 1 close completion on mid-exit swap, and preserves hostGeneration on same-surface edge morphs", () => {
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
    expect(hook.current.hostGeneration).toBe(0)

    // Open on drawer-bottom
    act(() => {
      hook.current.setOpen(true)
    })
    act(() => {
      hook.current.getRootProps().onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true])

    // Same-surface edge morph (drawer-bottom -> drawer-right): hostGeneration stays 0, no swappedEntry
    act(() => media.setWidth(700)) // sm (>= 40rem = 640px)
    expect(hook.current.surface).toBe("drawer")
    expect(hook.current.edge).toBe("right")
    expect(hook.current.hostGeneration).toBe(0)
    expect(hook.current.isSwappedEntry).toBe(false)

    // Live Surface Swap (drawer -> dialog): hostGeneration increments, swappedEntry stamped, duplicate complete(true) dropped
    act(() => media.setWidth(900)) // md (>= 48rem = 768px)
    expect(hook.current.surface).toBe("dialog")
    expect(hook.current.hostGeneration).toBe(1)
    expect(hook.current.isSwappedEntry).toBe(true)
    expect(hook.current.getContentProps()["data-adaptive-swapped"]).toBe("")

    act(() => {
      hook.current.getRootProps().onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true]) // deduplicated!

    // Start closing on dialog (mid-exit), then swap back to drawer BEFORE onOpenChangeComplete(false) fires
    act(() => {
      hook.current.setOpen(false)
    })
    expect(hook.current.open).toBe(false)
    expect(hook.current.isSwappedEntry).toBe(false)
    expect(completions).toEqual([true]) // exit still in flight

    act(() => media.setWidth(400)) // mid-exit swap dialog -> drawer
    expect(hook.current.surface).toBe("drawer")
    expect(hook.current.hostGeneration).toBe(2)
    // Synthesized exactly once!
    expect(completions).toEqual([true, false])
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

      // Opening via handle routes through hook lifecycle and surfaces payload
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
      // Vetoed click on t-a via getTriggerProps().onClick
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

      // Allow open on t-a -> commits activeTriggerId, payload, and lastOpenTriggerRef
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

    // Disabled overlay: clicking trigger must be ignored completely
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

    // Enabled + accepted open -> commits inline trigger metadata and lastOpenTriggerRef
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

    // Explicit modal / defaultModal opts back into emitting root.modal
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

    const defaultModalHook = mountOverlayHook({
      nativeSurface: "dialog",
      defaultModal: "trap-focus",
    })
    expect("modal" in defaultModalHook.current.root).toBe(true)
    expect(defaultModalHook.current.root.modal).toBe("trap-focus")
    expect(defaultModalHook.current.modal).toBe("trap-focus")

    // Primitive actionsRef synced on mount and closes overlay cleanly
    expect(primitiveActionsRef.current).not.toBeNull()
    act(() => {
      hook.current.root.onOpenChange(
        true,
        createCancelableOverlayDetails("trigger-press"),
      )
    })
    expect(hook.current.open).toBe(true)

    // Live swap stamps data-adaptive-swapped onto hoverCardContent too (without finalFocus)
    act(() => media.setWidth(900))
    expect(hook.current.hoverCardContent["data-adaptive-swapped"]).toBe("")
    expect("finalFocus" in hook.current.hoverCardContent).toBe(false)

    act(() => {
      primitiveActionsRef.current?.close()
    })
    expect(hook.current.open).toBe(false)

    // Compile-time check: direct spread onto all 6 unmodified stock overlays + AlertDrawer
    function StockSpreadCompileCheck() {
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
    expect(typeof StockSpreadCompileCheck).toBe("function")
  })

  it("guards setOpen, close, and actionsRef.close against duplicate onOpenChange while preserving same-tick open->close transitions", () => {
    const calls: boolean[] = []
    const hook = mountOverlayHook({
      nativeSurface: "dialog",
      onOpenChange: (nextOpen) => {
        calls.push(nextOpen)
      },
    })

    // Already closed: close(), setOpen(false), and actionsRef.close() are no-ops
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

    // Open once, then duplicate setOpen(true) is ignored; duplicate close() fires once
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

    // Controlled closed overlay: close() does not emit redundant onOpenChange(false)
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

  it("exposes hasVerticalDrawer (without duplicate compileResponsiveTable), stable getDismissTriggerElement, and stable onOutsideDismissOpenChange", () => {
    const compileSpy = vi.spyOn(responsiveEngine, "compileResponsiveTable")
    const handle = createAdaptiveOverlayHandle<{ readonly id: string }>()
    const onOpenChange = vi.fn()

    const verticalHook = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer-bottom", md: "dialog" },
      handle,
      onOpenChange,
    })

    expect(verticalHook.current.hasVerticalDrawer).toBe(true)
    expect(compileSpy).toHaveBeenCalledTimes(1)

    const initialGetDismiss = verticalHook.current.getDismissTriggerElement
    const initialOutsideChange = verticalHook.current.onOutsideDismissOpenChange

    const horizontalHook = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer-right", md: "dialog" },
    })
    expect(horizontalHook.current.hasVerticalDrawer).toBe(false)

    // Wire a connected handle trigger and inline fallback trigger
    const handleEl = makeConnectedEl()
    const inlineEl = makeConnectedEl()
    const cleanupHandleTrigger = handle.registerTrigger("trig-1", {
      element: handleEl,
      payload: { id: "1" },
    })
    const cleanupInlineRef = verticalHook.current.trigger.ref(inlineEl)

    try {
      // Before opening via handle trigger, falls back to inline triggerRef
      expect(verticalHook.current.getDismissTriggerElement()).toBe(inlineEl)

      act(() => {
        handle.open("trig-1")
      })
      expect(verticalHook.current.open).toBe(true)
      expect(verticalHook.current.getDismissTriggerElement()).toBe(handleEl)

      // Callback identities stay stable across state changes
      expect(verticalHook.current.getDismissTriggerElement).toBe(
        initialGetDismiss,
      )
      expect(verticalHook.current.onOutsideDismissOpenChange).toBe(
        initialOutsideChange,
      )

      // onOutsideDismissOpenChange forwards cleanly through onOpenChange and closes
      act(() => {
        verticalHook.current.onOutsideDismissOpenChange(
          false,
          createOverlayChangeEventDetails({ reason: "outside-press" }),
        )
      })
      expect(verticalHook.current.open).toBe(false)
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "outside-press" }),
      )
    } finally {
      cleanupInlineRef()
      cleanupHandleTrigger()
      compileSpy.mockRestore()
    }
  })
})
