import { memo, useEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import { Drawer } from "@/components/ui/drawer"
import {
  OverlaySlotsProvider,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayCloseButton,
  useNonModalFocusRestoration,
  useOverlayShowCloseButton,
  useOverlaySlotActions,
  useOverlaySlotElements,
  useResponsiveOverlayController,
  useTrapFocusOutsideDismiss,
  type ResponsiveOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "@/components/ui/responsive-dialog"
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"
import { createOverlayChangeEventDetails } from "@/lib/responsive-overlay-helpers"

function parsePx(value: string): number {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? Math.round(parsed) : 0
}

describe("ResponsiveOverlay hardening (#228)", () => {
  afterEach(async () => {
    await page.viewport(1280, 800)
    document.documentElement.dir = "ltr"
  })

  it("exempts detached handle triggers under trap-focus, captures stopPropagation, and uses ownerDocument", async () => {
    await page.viewport(1280, 800)
    type ItemPayload = { readonly id: string; readonly label: string }
    const handle = createResponsiveOverlayHandle<ItemPayload>()
    const openChanges: Array<{
      readonly open: boolean
      readonly reason: string
    }> = []

    function MultiTriggerTrapFocusHarness() {
      const [open, setOpen] = useState(false)
      return (
        <div>
          <ResponsiveDialogTrigger
            handle={handle}
            id="trap-trigger-a"
            payload={{ id: "a", label: "Record Alpha" }}
          >
            <span>Open Alpha</span>
          </ResponsiveDialogTrigger>
          <ResponsiveDialogTrigger
            handle={handle}
            id="trap-trigger-b"
            data-testid="trap-trigger-b"
            payload={{ id: "b", label: "Record Beta" }}
          >
            <span>Open Beta</span>
          </ResponsiveDialogTrigger>
          <button
            type="button"
            data-testid="stop-prop-outside"
            onPointerDown={(event) => {
              event.stopPropagation()
            }}
          >
            Outside Stop Propagation
          </button>
          <ResponsiveDialog
            handle={handle}
            open={open}
            onOpenChange={(nextOpen, details) => {
              openChanges.push({ open: nextOpen, reason: details.reason })
              setOpen(nextOpen)
            }}
            responsive={{ base: "sheet", lg: "sheet" }}
            modal="trap-focus"
          >
            {({ payload }) => (
              <ResponsiveDialogContent>
                <ResponsiveDialogTitle>
                  {payload?.label ?? "Empty"}
                </ResponsiveDialogTitle>
                <ResponsiveDialogDescription>
                  Trap focus multi-trigger test
                </ResponsiveDialogDescription>
              </ResponsiveDialogContent>
            )}
          </ResponsiveDialog>
        </div>
      )
    }

    const view = await render(<MultiTriggerTrapFocusHarness />)
    try {
      await page.getByRole("button", { name: "Open Alpha" }).click()
      await expect
        .element(page.getByRole("heading", { name: "Record Alpha" }))
        .toBeVisible()

      openChanges.length = 0

      // Click second detached trigger while open -> transitions cleanly with ZERO outside-press close flicker
      await page.getByTestId("trap-trigger-b").click()
      await expect
        .element(page.getByRole("heading", { name: "Record Beta" }))
        .toBeVisible()
      expect(
        openChanges.some(
          (entry) => !entry.open && entry.reason === "outside-press",
        ),
      ).toBe(false)

      // Clicking outside widget that calls stopPropagation() STILL dismisses via capture phase
      await page.getByTestId("stop-prop-outside").click()
      await expect
        .element(page.getByRole("heading", { name: "Record Beta" }))
        .not.toBeInTheDocument()
      expect(
        openChanges.some(
          (entry) => !entry.open && entry.reason === "outside-press",
        ),
      ).toBe(true)
    } finally {
      await view.unmount()
    }

    // Verify popup.ownerDocument capture listener inside an iframe document
    const iframe = document.createElement("iframe")
    document.body.appendChild(iframe)
    try {
      const iframeDoc = iframe.contentDocument!
      const mountHost = iframeDoc.createElement("div")
      const outsideBtn = iframeDoc.createElement("button")
      outsideBtn.textContent = "Iframe Outside"
      outsideBtn.addEventListener("pointerdown", (e) => {
        e.stopPropagation()
      })
      iframeDoc.body.appendChild(mountHost)
      iframeDoc.body.appendChild(outsideBtn)

      const onIframeOpenChange = vi.fn()
      function IframeTrapProbe() {
        const popupRef = useRef<HTMLDivElement | null>(null)
        useTrapFocusOutsideDismiss({
          open: true,
          modal: "trap-focus",
          popupRef,
          onOpenChange: onIframeOpenChange,
        })
        return createPortal(
          <div ref={popupRef} data-testid="iframe-popup">
            Inside iframe popup
          </div>,
          mountHost,
        )
      }

      const iframeView = await render(<IframeTrapProbe />)
      try {
        // Parent-document click must NOT trigger iframe listener
        document.body.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            button: 0,
            pointerType: "mouse",
          }),
        )
        expect(onIframeOpenChange).not.toHaveBeenCalled()

        // Iframe-document click (even with stopPropagation) triggers capture listener on popup.ownerDocument
        const IframePointerEvent =
          iframeDoc.defaultView?.PointerEvent ?? PointerEvent
        outsideBtn.dispatchEvent(
          new IframePointerEvent("pointerdown", {
            bubbles: true,
            button: 0,
            pointerType: "mouse",
          }),
        )
        expect(onIframeOpenChange).toHaveBeenCalledTimes(1)
        expect(onIframeOpenChange.mock.calls[0]?.[0]).toBe(false)
        expect(onIframeOpenChange.mock.calls[0]?.[1]?.reason).toBe(
          "outside-press",
        )
      } finally {
        await iframeView.unmount()
      }
    } finally {
      iframe.remove()
    }
  })

  it("avoids controlled open-echo self-re-renders and ignores refused controlled open metadata", async () => {
    const handle = createResponsiveOverlayHandle<{ readonly id: string }>()
    const cleanupA = handle.registerTrigger("ctrl-a", { payload: { id: "A" } })
    const cleanupB = handle.registerTrigger("ctrl-b", { payload: { id: "B" } })

    const commits: Array<{
      readonly open: boolean
      readonly payloadId: string | undefined
      readonly activeTriggerId: string | null
    }> = []
    let latestController: ReturnType<
      typeof useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet",
        ResponsiveOverlayChangeEventDetails,
        { readonly id: string }
      >
    > | null = null

    function ControlledProbe({
      open,
      allowOpen = true,
    }: {
      readonly open: boolean
      readonly allowOpen?: boolean
    }) {
      const controller = useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet",
        ResponsiveOverlayChangeEventDetails,
        { readonly id: string }
      >({
        responsive: { base: "drawer", md: "dialog" },
        nativeSurface: "dialog",
        open,
        onOpenChange: () => {
          // Intentionally controlled externally
          void allowOpen
        },
        handle,
        defaultModal: true,
      })
      latestController = controller
      useEffect(() => {
        commits.push({
          open: controller.open,
          payloadId: controller.payload?.id,
          activeTriggerId: controller.contextValue.state.activeTriggerId,
        })
      })
      return (
        <output
          data-testid="controlled-state"
          data-open={String(controller.open)}
          data-payload={controller.payload?.id ?? "none"}
        />
      )
    }

    const view = await render(<ControlledProbe open={false} />)
    try {
      expect(commits).toHaveLength(1)
      commits.length = 0

      // Toggling controlled `open` -> `handle.syncState({ open: true })` must cause ZERO extra self-re-render commit
      await view.rerender(<ControlledProbe open={true} />)
      expect(commits).toHaveLength(1)
      expect(commits[0]?.open).toBe(true)

      // Switching detached trigger while open updates payload & activeTriggerId live
      handle.open("ctrl-a")
      await expect
        .element(page.getByTestId("controlled-state"))
        .toHaveAttribute("data-payload", "A")
      expect(handle.getSnapshot().activeTriggerId).toBe("ctrl-a")

      commits.length = 0
      // Toggling controlled `open` -> `false` causes ZERO redundant self-re-render commit
      await view.rerender(<ControlledProbe open={false} />)
      expect(commits).toHaveLength(1)
      expect(commits[0]?.open).toBe(false)

      // While controlled open={false}, ignored open requests do NOT mutate committed payload/activeTriggerId/openedWithoutTrigger
      handle.open("ctrl-b")
      handle.openWithPayload({ id: "C" })
      latestController!.onOpenChange(
        true,
        createOverlayChangeEventDetails({
          reason: "trigger-press",
          trigger: Object.assign(document.createElement("button"), {
            id: "ctrl-b",
          }),
        }),
      )
      expect(handle.getSnapshot()).toMatchObject({
        open: false,
        activeTriggerId: "ctrl-a",
        openedWithoutTrigger: false,
        payload: { id: "A" },
      })
    } finally {
      await view.unmount()
      cleanupA()
      cleanupB()
    }
  })

  it("derives handle-backed uncontrolled defaultOpen, disabled, and native-reset synchronously", async () => {
    // 1. Handle-backed defaultOpen: open === true on Commit 1 (zero closed-to-open flash)
    const defaultOpenHandle = createResponsiveOverlayHandle<string>()
    const defaultOpenCommits: boolean[] = []

    function DefaultOpenProbe() {
      const controller = useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet",
        ResponsiveOverlayChangeEventDetails,
        string
      >({
        responsive: { base: "drawer", md: "dialog" },
        nativeSurface: "dialog",
        defaultOpen: true,
        handle: defaultOpenHandle,
        defaultModal: true,
      })
      useEffect(() => {
        defaultOpenCommits.push(controller.open)
      })
      return (
        <output
          data-testid="default-open"
          data-open={String(controller.open)}
        />
      )
    }

    const defaultOpenView = await render(<DefaultOpenProbe />)
    try {
      expect(defaultOpenCommits[0]).toBe(true)
      expect(defaultOpenCommits.includes(false)).toBe(false)
      expect(defaultOpenHandle.isOpen).toBe(true)
    } finally {
      await defaultOpenView.unmount()
    }

    // 2. Dynamic disabled=true on open handle-backed uncontrolled overlay: zero 1-commit open lag
    const disabledHandle = createResponsiveOverlayHandle<string>()
    const disabledCommits: Array<{
      readonly disabled: boolean
      readonly open: boolean
    }> = []

    function DisabledProbe({ disabled }: { readonly disabled: boolean }) {
      const controller = useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet",
        ResponsiveOverlayChangeEventDetails,
        string
      >({
        responsive: { base: "drawer", md: "dialog" },
        nativeSurface: "dialog",
        disabled,
        handle: disabledHandle,
        defaultModal: true,
      })
      useEffect(() => {
        disabledCommits.push({ disabled, open: controller.open })
      })
      return (
        <output
          data-testid="disabled-open"
          data-open={String(controller.open)}
        />
      )
    }

    const disabledView = await render(<DisabledProbe disabled={false} />)
    try {
      disabledHandle.open(null)
      await expect
        .element(page.getByTestId("disabled-open"))
        .toHaveAttribute("data-open", "true")

      disabledCommits.length = 0
      await disabledView.rerender(<DisabledProbe disabled={true} />)
      // Every commit with disabled=true must have open=false (zero 1-commit lag)
      expect(disabledCommits.length).toBeGreaterThanOrEqual(1)
      expect(disabledCommits.every((c) => c.open === false)).toBe(true)
      expect(disabledHandle.isOpen).toBe(false)

      // Re-enabling must keep it closed
      await disabledView.rerender(<DisabledProbe disabled={false} />)
      await expect
        .element(page.getByTestId("disabled-open"))
        .toHaveAttribute("data-open", "false")
    } finally {
      await disabledView.unmount()
    }

    // 3. resetUncontrolledOpenOnNative on handle-backed uncontrolled overlay: zero 1-commit open lag
    await page.viewport(390, 844)
    const nativeResetHandle = createResponsiveOverlayHandle<string>()
    const nativeCommits: Array<{
      readonly surface: string
      readonly open: boolean
    }> = []

    function NativeResetProbe() {
      const controller = useResponsiveOverlayController<
        "menubar" | "drawer" | "sheet",
        ResponsiveOverlayChangeEventDetails,
        string
      >({
        responsive: { base: "drawer", md: "menubar" },
        nativeSurface: "menubar",
        resetUncontrolledOpenOnNative: true,
        handle: nativeResetHandle,
        defaultModal: true,
      })
      useEffect(() => {
        nativeCommits.push({
          surface: controller.resolved.surface,
          open: controller.open,
        })
      })
      return (
        <output
          data-testid="native-reset-open"
          data-surface={controller.resolved.surface}
          data-open={String(controller.open)}
        />
      )
    }

    const nativeView = await render(<NativeResetProbe />)
    try {
      nativeResetHandle.open(null)
      await expect
        .element(page.getByTestId("native-reset-open"))
        .toHaveAttribute("data-open", "true")

      nativeCommits.length = 0
      await page.viewport(1200, 800)
      await expect
        .element(page.getByTestId("native-reset-open"))
        .toHaveAttribute("data-surface", "menubar")
      await expect
        .element(page.getByTestId("native-reset-open"))
        .toHaveAttribute("data-open", "false")

      // Zero commit where surface === "menubar" and open === true
      expect(
        nativeCommits.some((c) => c.surface === "menubar" && c.open === true),
      ).toBe(false)
      expect(nativeResetHandle.isOpen).toBe(false)
    } finally {
      await nativeView.unmount()
    }
  })

  it("mounts handle-backed anchored popover with inline trigger in 1 commit and anchors handle.open(null)", async () => {
    await page.viewport(1280, 800)
    const handle = createResponsiveOverlayHandle<string>()
    let childRenders = 0

    function CountingBody({ children }: { readonly children: ReactNode }) {
      childRenders += 1
      return <>{children}</>
    }

    const view = await render(
      <ResponsivePopover
        handle={handle}
        responsive={{ base: "drawer", md: "popover" }}
      >
        <CountingBody>
          <ResponsivePopoverTrigger>Inline Anchor</ResponsivePopoverTrigger>
          <ResponsivePopoverContent>
            <p>Anchored Body</p>
          </ResponsivePopoverContent>
        </CountingBody>
      </ResponsivePopover>,
    )
    try {
      // Mounting inline trigger inside closed handle-backed anchored popover must not trigger Commit-2 root re-render
      expect(childRenders).toBe(1)

      // Imperative handle.open(null) still reads live inline trigger from external store and opens cleanly
      handle.open(null)
      await expect.element(page.getByText("Anchored Body")).toBeVisible()
    } finally {
      await view.unmount()
    }
  })

  it("clears lastOpenTriggerRef and lastExternalFocusRef on close (including custom finalFocus) and unmount", async () => {
    // 1. lastOpenTriggerRef cleared on close when custom finalFocus bypasses fallbackFinalFocus
    let capturedMeta:
      | ReturnType<
          typeof useResponsiveOverlayController<"dialog" | "drawer" | "sheet">
        >["contextValue"]["meta"]
      | null = null
    let capturedOnOpenChange:
      | ReturnType<
          typeof useResponsiveOverlayController<"dialog" | "drawer" | "sheet">
        >["onOpenChange"]
      | null = null

    function TriggerRefProbe({ open }: { readonly open: boolean }) {
      const controller = useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet"
      >({
        responsive: { base: "drawer", md: "dialog" },
        nativeSurface: "dialog",
        open,
        defaultModal: true,
      })
      capturedMeta = controller.contextValue.meta
      capturedOnOpenChange = controller.onOpenChange
      // Simulate consumer passing custom finalFocus={false}, bypassing fallbackFinalFocus
      controller.contextValue.meta.resolveFinalFocus(false)
      return null
    }

    const triggerBtn = document.createElement("button")
    document.body.appendChild(triggerBtn)
    const triggerView = await render(<TriggerRefProbe open={false} />)
    try {
      capturedOnOpenChange!(
        true,
        createOverlayChangeEventDetails({
          reason: "trigger-press",
          trigger: triggerBtn,
        }),
      )
      await triggerView.rerender(<TriggerRefProbe open={true} />)
      expect(capturedMeta!.getTriggerElement?.()).toBe(triggerBtn)

      // Closing clears lastOpenTriggerRef even though custom finalFocus bypassed fallbackFinalFocus
      await triggerView.rerender(<TriggerRefProbe open={false} />)
      expect(capturedMeta!.getTriggerElement?.()).toBeNull()
    } finally {
      await triggerView.unmount()
      triggerBtn.remove()
    }

    // 2. lastExternalFocusRef cleared on close (including custom finalFocus) and unmount
    const externalInput = document.createElement("button")
    externalInput.textContent = "External Control"
    document.body.appendChild(externalInput)

    let latestNonModalFinalFocus:
      | ReturnType<typeof useNonModalFocusRestoration>["nonModalFinalFocus"]
      | null = null

    function NonModalProbe({ open }: { readonly open: boolean }) {
      const contentRef = useRef<HTMLDivElement | null>(null)
      const { nonModalFinalFocus } = useNonModalFocusRestoration({
        open,
        isNativeSurface: true,
        contentRef,
        finalFocus: false,
      })
      latestNonModalFinalFocus = nonModalFinalFocus
      return (
        <div ref={contentRef} data-testid="non-modal-content">
          {open ? <button type="button">Inside</button> : null}
        </div>
      )
    }

    const nonModalView = await render(<NonModalProbe open={false} />)
    try {
      externalInput.focus()
      await nonModalView.rerender(<NonModalProbe open={true} />)
      await page.getByRole("button", { name: "Inside" }).click()
      expect(document.activeElement?.textContent).toBe("Inside")

      // Close with finalFocus={false} -> clears lastExternalFocusRef immediately
      await nonModalView.rerender(<NonModalProbe open={false} />)
      // External control was NOT refocused and lastExternalFocusRef was cleared (returns true fallback, not stale externalInput)
      expect(document.activeElement).not.toBe(externalInput)
      expect(latestNonModalFinalFocus!("keyboard")).toBe(true)
    } finally {
      await nonModalView.unmount()
      externalInput.remove()
    }
  })

  it("isolates close-button-only and action-only OverlaySlotsProvider consumers from slot DOM node attachment", async () => {
    let configRenders = 0
    let actionRenders = 0
    let elementRenders = 0

    const ConfigReader = memo(function ConfigReader() {
      configRenders += 1
      const showClose = useOverlayShowCloseButton()
      return <output data-testid="slot-config">{String(showClose)}</output>
    })

    const ActionReader = memo(function ActionReader() {
      actionRenders += 1
      const actions = useOverlaySlotActions()
      return (
        <output data-testid="slot-actions">
          {String(actions?.registerLeading !== undefined)}
        </output>
      )
    })

    const ElementReader = memo(function ElementReader() {
      elementRenders += 1
      const elements = useOverlaySlotElements()
      return (
        <output data-testid="slot-elements">
          {String(elements?.leadingSlot !== null)}
        </output>
      )
    })

    const stableRegister = () => () => {}

    function SlotsHost() {
      const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(
        null,
      )
      return (
        <OverlaySlotsProvider
          leadingSlot={leadingSlot}
          showCloseButton={true}
          registerLeading={stableRegister}
        >
          <div ref={setLeadingSlot} />
          <ConfigReader />
          <ActionReader />
          <ElementReader />
        </OverlaySlotsProvider>
      )
    }

    const view = await render(<SlotsHost />)
    try {
      await expect
        .element(page.getByTestId("slot-elements"))
        .toHaveTextContent("true")
      expect(elementRenders).toBe(2)
      // Config-only and action-only consumers must NOT re-render when leadingSlot attaches
      expect(configRenders).toBe(1)
      expect(actionRenders).toBe(1)
    } finally {
      await view.unmount()
    }
  })

  it("renders aria-hidden closeIcon, Drawer swipe-handle contrast, and symmetric/pe-14/RTL Drawer headers", async () => {
    // 1. Custom closeIcon wrapped in aria-hidden="true" so accessible name is strictly "Close"
    const closeView = await render(
      <ResponsiveOverlayCloseButton
        surface="dialog"
        closeIcon={<span data-testid="glyph">✕</span>}
      />,
    )
    try {
      const btn = page.getByRole("button", { name: "Close" })
      await expect.element(btn).toBeVisible()
      const glyph = page.getByTestId("glyph").element()
      expect(glyph.closest('[aria-hidden="true"]')).not.toBeNull()
    } finally {
      await closeView.unmount()
    }

    // 2. Light-mode Drawer swipe handle contrast + symmetric px-12 on bottom Drawer with close button
    await page.viewport(390, 844)
    const bottomDrawerView = await render(
      <Drawer open showSwipeHandle swipeDirection="down">
        <ResponsiveDrawerContentShell
          edge="bottom"
          showCloseButton
          aria-label="Bottom Drawer"
        >
          <ResponsiveAdaptedOverlayHeader
            surface="drawer"
            edge="bottom"
            data-testid="bottom-drawer-header"
          >
            <span>Centered Title</span>
          </ResponsiveAdaptedOverlayHeader>
        </ResponsiveDrawerContentShell>
      </Drawer>,
    )
    try {
      const swipeHandle = document.querySelector<HTMLElement>(
        '[data-slot="drawer-swipe-handle"]',
      )!
      const popup = document.querySelector<HTMLElement>(
        '[data-slot="drawer-popup"]',
      )!
      expect(swipeHandle).not.toBeNull()
      const afterBg = getComputedStyle(swipeHandle, "::after").backgroundColor
      const popupBg = getComputedStyle(popup).backgroundColor
      expect(afterBg).not.toBe("rgba(0, 0, 0, 0)")
      expect(afterBg).not.toBe("transparent")
      expect(afterBg).not.toBe(popupBg)

      const header = page.getByTestId("bottom-drawer-header").element()
      const headerStyle = getComputedStyle(header)
      expect(parsePx(headerStyle.paddingLeft)).toBe(48)
      expect(parsePx(headerStyle.paddingRight)).toBe(48)
    } finally {
      await bottomDrawerView.unmount()
    }

    // 3. Left-edge Drawer header uses pe-14 (56px) to clear inward end-5 close button
    const leftDrawerView = await render(
      <Drawer open swipeDirection="left">
        <ResponsiveDrawerContentShell
          edge="left"
          showCloseButton
          aria-label="Left Drawer"
        >
          <ResponsiveAdaptedOverlayHeader
            surface="drawer"
            edge="left"
            data-testid="left-drawer-header"
          >
            <span>Left Drawer Title</span>
          </ResponsiveAdaptedOverlayHeader>
        </ResponsiveDrawerContentShell>
      </Drawer>,
    )
    try {
      const header = page.getByTestId("left-drawer-header").element()
      expect(parsePx(getComputedStyle(header).paddingRight)).toBe(56)
    } finally {
      await leftDrawerView.unmount()
    }

    // 4. RTL Drawer header at md+ aligns to logical start ("start"/"right" in RTL, not physical "left")
    await page.viewport(1024, 800)
    document.documentElement.dir = "rtl"
    const rtlDrawerView = await render(
      <div dir="rtl">
        <Drawer open swipeDirection="right">
          <ResponsiveDrawerContentShell
            edge="right"
            showCloseButton
            aria-label="RTL Drawer"
          >
            <ResponsiveAdaptedOverlayHeader
              surface="drawer"
              edge="right"
              data-testid="rtl-drawer-header"
            >
              <span>عنوان الدرج</span>
            </ResponsiveAdaptedOverlayHeader>
          </ResponsiveDrawerContentShell>
        </Drawer>
      </div>,
    )
    try {
      const header = page.getByTestId("rtl-drawer-header").element()
      const textAlign = getComputedStyle(header).textAlign
      expect(textAlign === "right" || textAlign === "start").toBe(true)
    } finally {
      await rtlDrawerView.unmount()
    }
  })
})
