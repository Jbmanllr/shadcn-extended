import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  useAccessibleDialogNameWarning,
  useResponsiveOverlay,
  useResponsiveOverlayActions,
  useResponsiveOverlayController,
  useResponsiveOverlaySurface,
  type DrawerSnapPointsConfig,
  type ResponsiveOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "@/components/ui/responsive-dialog"
import { mergeRefs } from "@/lib/react-utils"
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import type {
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  createResponsiveOverlayHandle,
  useResponsiveOverlayHandleSnapshot,
  useResponsiveOverlayHandleSurface,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"
import { runAxe } from "../../setup/axe"
import {
  emulateSafeAreaInsets,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

type TestOverlaySurface = "dialog" | "drawer" | "sheet"
type TestOverlayEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails

/**
 * Minimal real-primitive 3-way overlay test harness mounting unmodified host
 * Dialog, Drawer, and Sheet primitives through `responsive-overlay`.
 */
function TestOverlayHarness<Payload = unknown>({
  responsive,
  defaultOpen,
  open,
  onOpenChange,
  modal,
  disablePointerDismissal,
  handle,
  drawerSnapPoints,
  children,
}: {
  readonly responsive?: ResponsiveOverlayInput<"dialog">
  readonly defaultOpen?: boolean
  readonly open?: boolean
  readonly onOpenChange?: (
    open: boolean,
    eventDetails: TestOverlayEventDetails,
  ) => void
  readonly modal?: ResponsiveModalProp<TestOverlaySurface>
  readonly disablePointerDismissal?: boolean
  readonly handle?: ResponsiveOverlayHandle<Payload>
  readonly drawerSnapPoints?: DrawerSnapPointsConfig
  readonly children: ReactNode | ResponsiveOverlayPayloadRenderFn<Payload>
}) {
  const primitiveHandleRef = useRef<
    DialogPrimitive.Handle<Payload> | DrawerPrimitive.Handle<Payload> | null
  >(null)

  const primitiveHandleAdapter = useMemo(
    () => ({
      open(triggerId: string | null) {
        const current = primitiveHandleRef.current
        if (!current) {
          return false
        }
        current.open(triggerId)
        return true
      },
      openWithPayload(payload: Payload) {
        const current = primitiveHandleRef.current
        if (!current) {
          return false
        }
        current.openWithPayload(payload)
        return true
      },
      close() {
        const current = primitiveHandleRef.current
        if (!current) {
          return false
        }
        current.close()
        return true
      },
    }),
    [],
  )

  const controller = useResponsiveOverlayController<
    TestOverlaySurface,
    TestOverlayEventDetails,
    Payload
  >({
    responsive,
    nativeSurface: "dialog",
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: true,
    handle,
    drawerSnapPoints,
    componentName: "TestOverlayHarness",
    primitiveHandleAdapter: handle ? primitiveHandleAdapter : undefined,
  })

  const { resolved } = controller
  const renderedChildren = controller.renderPayloadChildren(children)

  const dialogHandle =
    handle && resolved.surface === "dialog"
      ? handle.getPrimitiveHandle("dialog", () =>
          DialogPrimitive.createHandle<Payload>(),
        )
      : undefined
  const drawerHandle =
    handle && resolved.surface === "drawer"
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        )
      : undefined
  const sheetHandle =
    handle && resolved.surface === "sheet"
      ? handle.getPrimitiveHandle("sheet", () =>
          DialogPrimitive.createHandle<Payload>(),
        )
      : undefined

  const activePrimitiveHandle =
    dialogHandle ?? drawerHandle ?? sheetHandle ?? null

  useEffect(() => {
    primitiveHandleRef.current = activePrimitiveHandle
  }, [activePrimitiveHandle])

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      {resolved.surface === "dialog" ? (
        <Dialog
          open={controller.open}
          modal={controller.modal}
          onOpenChange={controller.onOpenChange}
          handle={dialogHandle as DialogPrimitive.Handle<unknown> | undefined}
          triggerId={controller.triggerId}
        >
          {renderedChildren}
        </Dialog>
      ) : resolved.surface === "drawer" ? (
        <Drawer
          open={controller.open}
          modal={controller.modal}
          swipeDirection={resolved.swipeDirection}
          onOpenChange={controller.onOpenChange}
          handle={drawerHandle as DrawerPrimitive.Handle<unknown> | undefined}
          triggerId={controller.triggerId}
          {...controller.snapPointsProps}
        >
          {renderedChildren}
        </Drawer>
      ) : (
        <Sheet
          open={controller.open}
          modal={controller.modal}
          disablePointerDismissal={disablePointerDismissal}
          onOpenChange={controller.onOpenChange}
          handle={sheetHandle as DialogPrimitive.Handle<unknown> | undefined}
          triggerId={controller.triggerId}
        >
          {renderedChildren}
        </Sheet>
      )}
    </ResponsiveOverlayProvider>
  )
}

function TestOverlayTrigger({ children, ...props }: ComponentProps<"button">) {
  const { state, actions } = useResponsiveOverlay<TestOverlaySurface>()
  const handleTriggerRef = (node: HTMLElement | null) => {
    actions.setTriggerElement(node)
  }

  if (state.surface === "dialog") {
    return (
      <DialogTrigger
        ref={handleTriggerRef}
        render={<Button variant="outline" {...props} />}
      >
        {children}
      </DialogTrigger>
    )
  }
  if (state.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={handleTriggerRef}
        render={<Button variant="outline" {...props} />}
      >
        {children}
      </DrawerTrigger>
    )
  }
  return (
    <SheetTrigger
      ref={handleTriggerRef}
      render={<Button variant="outline" {...props} />}
    >
      {children}
    </SheetTrigger>
  )
}

function DetachedTrigger<Payload>({
  handle,
  id,
  payload,
  children,
}: {
  readonly handle: ResponsiveOverlayHandle<Payload>
  readonly id: string
  readonly payload: Payload
  readonly children: ReactNode
}) {
  const snapshot = useResponsiveOverlayHandleSnapshot(handle)
  const buttonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    return handle.registerTrigger(id, {
      payload,
      element: buttonRef.current,
    })
  }, [handle, id, payload])

  const activeSurface = snapshot.activeSurface ?? "dialog"
  const attachRef = (node: HTMLButtonElement | null) => {
    buttonRef.current = node
    if (node) {
      handle.registerTrigger(id, { payload, element: node })
    }
  }

  if (activeSurface === "drawer") {
    const drawerHandle = handle.getPrimitiveHandle("drawer", () =>
      DrawerPrimitive.createHandle<Payload>(),
    )
    return (
      <DrawerTrigger
        id={id}
        ref={attachRef}
        handle={drawerHandle as DrawerPrimitive.Handle<unknown>}
        payload={payload}
        render={<Button variant="outline" />}
      >
        {children}
      </DrawerTrigger>
    )
  }

  if (activeSurface === "sheet") {
    const sheetHandle = handle.getPrimitiveHandle("sheet", () =>
      DialogPrimitive.createHandle<Payload>(),
    )
    return (
      <SheetTrigger
        id={id}
        ref={attachRef}
        handle={sheetHandle as DialogPrimitive.Handle<unknown>}
        payload={payload}
        render={<Button variant="outline" />}
      >
        {children}
      </SheetTrigger>
    )
  }

  const dialogHandle = handle.getPrimitiveHandle("dialog", () =>
    DialogPrimitive.createHandle<Payload>(),
  )
  return (
    <DialogTrigger
      id={id}
      ref={attachRef}
      handle={dialogHandle as DialogPrimitive.Handle<unknown>}
      payload={payload}
      render={<Button variant="outline" />}
    >
      {children}
    </DialogTrigger>
  )
}

function TestOverlayContent({
  title,
  description,
  children,
  showCloseAction = false,
  ariaLabel,
  warnMissingAccessibleName = true,
  closeIcon,
}: {
  readonly title?: string
  readonly description?: string
  readonly children?: ReactNode
  readonly showCloseAction?: boolean
  readonly ariaLabel?: string
  readonly warnMissingAccessibleName?: boolean
  readonly closeIcon?: ReactNode
}) {
  const { state, meta } = useResponsiveOverlay<TestOverlaySurface>()
  const dialogPopupRef = useRef<HTMLDivElement | null>(null)

  useAccessibleDialogNameWarning({
    open: state.open && state.surface === "dialog",
    popupRef: dialogPopupRef,
    enabled: warnMissingAccessibleName,
    componentName: "TestOverlayHarness",
  })

  if (state.resolved.surface === "dialog") {
    return (
      <DialogContent
        ref={mergeRefs(dialogPopupRef)}
        data-surface="dialog"
        aria-label={ariaLabel}
        finalFocus={meta.resolveFinalFocus()}
      >
        {title ? <DialogTitle>{title}</DialogTitle> : null}
        {description ? (
          <DialogDescription>{description}</DialogDescription>
        ) : null}
        {children}
        {showCloseAction ? (
          <DialogClose render={<Button variant="outline" />}>
            Dismiss
          </DialogClose>
        ) : null}
      </DialogContent>
    )
  }

  if (state.resolved.surface === "drawer") {
    return (
      <ResponsiveDrawerContentShell
        edge={state.resolved.edge}
        aria-label={ariaLabel}
        warnMissingAccessibleName={warnMissingAccessibleName}
        componentName="TestOverlayHarness"
      >
        {title || description ? (
          <DrawerHeader>
            {title ? <DrawerTitle>{title}</DrawerTitle> : null}
            {description ? (
              <DrawerDescription>{description}</DrawerDescription>
            ) : null}
          </DrawerHeader>
        ) : null}
        {children}
        {showCloseAction ? (
          <DrawerFooter>
            <DrawerClose render={<Button variant="outline" />}>
              Dismiss
            </DrawerClose>
          </DrawerFooter>
        ) : null}
      </ResponsiveDrawerContentShell>
    )
  }

  return (
    <ResponsiveSheetContentShell
      edge={state.resolved.edge}
      modal={state.modal}
      aria-label={ariaLabel}
      closeIcon={closeIcon}
      warnMissingAccessibleName={warnMissingAccessibleName}
      componentName="TestOverlayHarness"
    >
      {title ? <SheetTitle>{title}</SheetTitle> : null}
      {description ? <SheetDescription>{description}</SheetDescription> : null}
      {children}
      {showCloseAction ? (
        <SheetClose render={<Button variant="outline" />}>Dismiss</SheetClose>
      ) : null}
    </ResponsiveSheetContentShell>
  )
}

describe("responsive-overlay runtime", () => {
  it("preserves uncontrolled open across live Breakpoint Surface swaps with single active DOM Surface and restores focus on Escape and close button", async () => {
    await page.viewport(1200, 800)

    await render(
      <TestOverlayHarness
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      >
        <TestOverlayTrigger>Open settings</TestOverlayTrigger>
        <TestOverlayContent
          title="Account settings"
          description="Manage your profile."
          showCloseAction
        />
      </TestOverlayHarness>,
    )

    // Open on Dialog (>= lg)
    const trigger = page.getByRole("button", { name: "Open settings" })
    await trigger.click()

    await expect
      .element(page.getByRole("dialog", { name: "Account settings" }))
      .toBeVisible()
    expect(
      document.querySelectorAll('[data-slot="dialog-content"]').length,
    ).toBe(1)
    expect(document.querySelectorAll('[data-slot="drawer-popup"]').length).toBe(
      0,
    )
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(0)

    // Resize to Sheet (sm..lg) while open -> stays open, single active Surface
    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Account settings" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)
    expect(
      document.querySelectorAll('[data-slot="dialog-content"]').length,
    ).toBe(0)
    expect(document.querySelectorAll('[data-slot="drawer-popup"]').length).toBe(
      0,
    )

    // Resize to Drawer (< sm) while open -> stays open, single active Surface
    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Account settings" }))
      .toHaveAttribute("data-surface", "drawer")
    expect(document.querySelectorAll('[data-slot="drawer-popup"]').length).toBe(
      1,
    )
    expect(
      document.querySelectorAll('[data-slot="dialog-content"]').length,
    ).toBe(0)
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(0)

    // Dismiss via Escape after swap -> keyboard focus returns to originating trigger
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Account settings" }))
      .not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()

    // Re-open on Drawer, swap to Dialog, dismiss via Close button -> focus returns to trigger
    await trigger.click()
    await expect
      .element(page.getByRole("dialog", { name: "Account settings" }))
      .toHaveAttribute("data-surface", "drawer")

    await page.viewport(1200, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Account settings" }))
      .toHaveAttribute("data-surface", "dialog")

    await page.getByRole("button", { name: "Dismiss" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Account settings" }))
      .not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
  })

  it("invokes onOpenChange before uncontrolled mutation, delivers Base UI eventDetails, and honors eventDetails.cancel() vetoes", async () => {
    await page.viewport(1200, 800)

    let blockOpen = true
    let blockClose = true
    const events: Array<{
      readonly nextOpen: boolean
      readonly reason: string
      readonly hadDialogOpenInDomBeforeMutation: boolean
    }> = []

    const handleOpenChange = (
      nextOpen: boolean,
      details: ResponsiveOverlayChangeEventDetails,
    ) => {
      events.push({
        nextOpen,
        reason: details.reason,
        hadDialogOpenInDomBeforeMutation:
          document.querySelector('[data-slot="dialog-content"]') !== null,
      })
      if (nextOpen && blockOpen) {
        details.cancel()
      }
      if (!nextOpen && blockClose) {
        details.cancel()
      }
    }

    await render(
      <TestOverlayHarness responsive="md" onOpenChange={handleOpenChange}>
        <TestOverlayTrigger>Launch dialog</TestOverlayTrigger>
        <TestOverlayContent title="Vetoable dialog" showCloseAction />
      </TestOverlayHarness>,
    )

    const trigger = page.getByRole("button", { name: "Launch dialog" })

    // Veto opening
    await trigger.click()
    await nextFrames(2)
    expect(events).toHaveLength(1)
    expect(events[0]).toEqual({
      nextOpen: true,
      reason: "trigger-press",
      hadDialogOpenInDomBeforeMutation: false,
    })
    expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull()

    // Allow opening
    blockOpen = false
    await trigger.click()
    await expect
      .element(page.getByRole("dialog", { name: "Vetoable dialog" }))
      .toBeVisible()
    expect(events[1]?.hadDialogOpenInDomBeforeMutation).toBe(false)

    // Veto Escape dismissal
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(events[2]?.nextOpen).toBe(false)
    expect(events[2]?.reason).toBe("escape-key")
    await expect
      .element(page.getByRole("dialog", { name: "Vetoable dialog" }))
      .toBeVisible()

    // Allow Escape dismissal
    blockClose = false
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Vetoable dialog" }))
      .not.toBeInTheDocument()
  })

  it("synchronizes detached createResponsiveOverlayHandle triggers, payloads, open(null), openWithPayload, and focus recovery across live Surface swaps", async () => {
    await page.viewport(1200, 800)

    type RowItem = { readonly id: string; readonly name: string }
    const handle = createResponsiveOverlayHandle<RowItem>()

    await render(
      <div>
        <DetachedTrigger
          handle={handle}
          id="row-alpha"
          payload={{ id: "alpha", name: "Alpha record" }}
        >
          Edit Alpha
        </DetachedTrigger>
        <DetachedTrigger
          handle={handle}
          id="row-beta"
          payload={{ id: "beta", name: "Beta record" }}
        >
          Edit Beta
        </DetachedTrigger>
        <Button
          type="button"
          onClick={() =>
            handle.openWithPayload({ id: "direct", name: "Direct payload" })
          }
        >
          Open Direct Payload
        </Button>
        <Button type="button" onClick={() => handle.open(null)}>
          Open Unanchored
        </Button>

        <TestOverlayHarness
          responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
          handle={handle}
        >
          {({ payload }) => (
            <TestOverlayContent
              title={payload ? `Editing ${payload.name}` : "Empty editor"}
              description="Detached payload view"
            >
              <p data-testid="payload-id">{payload?.id ?? "none"}</p>
            </TestOverlayContent>
          )}
        </TestOverlayHarness>
      </div>,
    )

    // 1. Click detached trigger Alpha on Dialog -> swaps to Drawer -> payload survives -> Escape restores focus to Alpha
    const alphaBtn = page.getByRole("button", { name: "Edit Alpha" })
    await alphaBtn.click()
    await expect
      .element(page.getByRole("dialog", { name: "Editing Alpha record" }))
      .toHaveAttribute("data-surface", "dialog")
    await expect
      .element(page.getByTestId("payload-id"))
      .toHaveTextContent("alpha")

    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Editing Alpha record" }))
      .toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("payload-id"))
      .toHaveTextContent("alpha")
    expect(handle.getSnapshot().activeTriggerId).toBe("row-alpha")

    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Editing Alpha record" }))
      .not.toBeInTheDocument()
    await expect.element(alphaBtn).toHaveFocus()

    // 2. Imperative open(triggerId) works on Drawer and survives swap to Sheet
    handle.open("row-beta")
    await expect
      .element(page.getByRole("dialog", { name: "Editing Beta record" }))
      .toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("payload-id"))
      .toHaveTextContent("beta")

    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Editing Beta record" }))
      .toHaveAttribute("data-surface", "sheet")
    await expect
      .element(page.getByTestId("payload-id"))
      .toHaveTextContent("beta")

    handle.close()
    await expect
      .element(page.getByRole("dialog", { name: "Editing Beta record" }))
      .not.toBeInTheDocument()

    // 3. openWithPayload opens without trigger association and survives swap
    await page.getByRole("button", { name: "Open Direct Payload" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Editing Direct payload" }))
      .toBeVisible()
    expect(handle.getSnapshot().openedWithoutTrigger).toBe(true)
    expect(handle.getSnapshot().activeTriggerId).toBeNull()

    await page.viewport(1200, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Editing Direct payload" }))
      .toHaveAttribute("data-surface", "dialog")
    await expect
      .element(page.getByTestId("payload-id"))
      .toHaveTextContent("direct")

    // 4. open(null) opens unanchored with cleared payload
    handle.close()
    await expect
      .element(page.getByRole("dialog", { name: "Editing Direct payload" }))
      .not.toBeInTheDocument()

    await page.getByRole("button", { name: "Open Unanchored" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Empty editor" }))
      .toBeVisible()
    await expect
      .element(page.getByTestId("payload-id"))
      .toHaveTextContent("none")
    expect(handle.getSnapshot().openedWithoutTrigger).toBe(true)
  })

  it("morphs Drawer edges in place, supports structured/:has() scroll, bottom-only keyboard inset, and DrawerContent snapPoints", async () => {
    const errorSpy = vi.spyOn(console, "error")
    await page.viewport(390, 844)

    function DrawerMorphProbe({
      structured,
    }: {
      readonly structured: boolean
    }) {
      return (
        <TestOverlayHarness
          defaultOpen
          responsive={{
            base: { surface: "drawer", edge: "bottom" },
            md: { surface: "drawer", edge: "right" },
          }}
          drawerSnapPoints={{ snapPoints: [0.5, 1], defaultSnapPoint: 0.5 }}
        >
          <TestOverlayTrigger>Open Drawer</TestOverlayTrigger>
          <TestOverlayContent title="Drawer hygiene">
            {structured ? (
              <ResponsiveOverlayBody data-testid="structured-body">
                <input
                  data-testid="uncontrolled-input"
                  aria-label="Draft note"
                  defaultValue=""
                />
                <div style={{ height: "1200px" }}>Long structured content</div>
              </ResponsiveOverlayBody>
            ) : (
              <div>
                <input
                  data-testid="uncontrolled-input"
                  aria-label="Draft note"
                  defaultValue=""
                />
                <div style={{ height: "1200px" }}>
                  Long unstructured content
                </div>
              </div>
            )}
          </TestOverlayContent>
        </TestOverlayHarness>
      )
    }

    // 1. Structured body: zero-unmount Drawer(bottom) <-> Drawer(right) morph + bottom-only keyboard inset + snap-point padding on Drawer.Popup
    const structuredView = await render(<DrawerMorphProbe structured />)
    await expect
      .element(page.getByRole("dialog", { name: "Drawer hygiene" }))
      .toHaveAttribute("data-edge", "bottom")

    const inputEl = document.querySelector(
      '[data-testid="uncontrolled-input"]',
    ) as HTMLInputElement
    expect(inputEl).not.toBeNull()
    await page.getByTestId("uncontrolled-input").fill("Keep across morph")

    const bodyEl = document.querySelector(
      '[data-testid="structured-body"]',
    ) as HTMLElement
    const innerEl = document.querySelector(
      '[data-slot="responsive-overlay-inner"]',
    ) as HTMLElement
    const viewportEl = document.querySelector(
      '[data-slot="drawer-viewport"]',
    ) as HTMLElement
    const popupEl = document.querySelector(
      '[data-slot="drawer-popup"]',
    ) as HTMLElement

    // Structured body owns scroll overflow (overscroll-contain)
    expect(getComputedStyle(bodyEl).overflowY).toBe("auto")
    expect(getComputedStyle(bodyEl).overscrollBehaviorY).toBe("contain")
    expect(getComputedStyle(innerEl).overflowY).toBe("visible")

    // Dynamic snap-point padding attaches directly to DrawerContent (Drawer.Popup)
    expect(popupEl.hasAttribute("data-snap-points")).toBe(true)
    await nextFrames(4)
    const bottomPopupPadding = Number.parseFloat(
      getComputedStyle(popupEl).paddingBottom,
    )
    expect(bottomPopupPadding).toBeGreaterThan(0)

    // CSS-gated bottom clearance responds to --drawer-keyboard-inset strictly on edge="bottom"
    viewportEl.style.setProperty("--drawer-keyboard-inset", "120px")
    expect(getComputedStyle(innerEl).paddingBottom).toBe("120px")

    // Morph bottom -> right across md: ZERO unmount (identical DOM <input> reference and value!)
    await page.viewport(900, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Drawer hygiene" }))
      .toHaveAttribute("data-edge", "right")

    const inputAfterMorph = document.querySelector(
      '[data-testid="uncontrolled-input"]',
    ) as HTMLInputElement
    expect(inputAfterMorph).toBe(inputEl)
    expect(inputAfterMorph.value).toBe("Keep across morph")

    // On edge="right": bottom keyboard inset clearance is gated off (0px) and snapPoints stripped,
    // while simulated env(safe-area-inset-bottom) still clears full-height lateral Drawers
    expect(getComputedStyle(innerEl).paddingBottom).toBe("0px")
    expect(popupEl.hasAttribute("data-snap-points")).toBe(false)
    expect(Number.parseFloat(getComputedStyle(popupEl).paddingBottom)).toBe(0)
    await emulateSafeAreaInsets({ bottom: 34 })
    expect(getComputedStyle(innerEl).paddingBottom).toBe("34px")
    await emulateSafeAreaInsets({ bottom: 0 })

    // Morph back right -> bottom: snapPoints re-engage cleanly with zero console errors
    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Drawer hygiene" }))
      .toHaveAttribute("data-edge", "bottom")
    await nextFrames(4)
    expect(popupEl.hasAttribute("data-snap-points")).toBe(true)
    expect(
      Number.parseFloat(getComputedStyle(popupEl).paddingBottom),
    ).toBeGreaterThan(0)
    // Re-apply simulated keyboard inset after VirtualKeyboardProvider's resize listener resets it to 0px
    viewportEl.style.setProperty("--drawer-keyboard-inset", "120px")
    expect(getComputedStyle(innerEl).paddingBottom).toBe("120px")
    expect(errorSpy).not.toHaveBeenCalled()

    await structuredView.unmount()

    // 2. Unstructured drop-in children: CSS :has() enables overflow-y: auto + overscroll-contain on inner shell
    await page.viewport(390, 844)
    await render(<DrawerMorphProbe structured={false} />)
    await expect
      .element(page.getByRole("dialog", { name: "Drawer hygiene" }))
      .toHaveAttribute("data-edge", "bottom")

    const unstructuredInner = document.querySelector(
      '[data-slot="responsive-overlay-inner"]',
    ) as HTMLElement
    expect(getComputedStyle(unstructuredInner).overflowY).toBe("auto")
    expect(getComputedStyle(unstructuredInner).overscrollBehaviorY).toBe(
      "contain",
    )
  })

  it("renders stock SheetContent with hidden backdrop via CSS :has(~) for modal=false and modal='trap-focus' and shows backdrop when modal=true", async () => {
    await page.viewport(900, 800)

    function NonModalSheetProbe({
      modalMode,
      disablePointerDismissal = false,
    }: {
      readonly modalMode: false | "trap-focus"
      readonly disablePointerDismissal?: boolean
    }) {
      const [bgClicks, setBgClicks] = useState(0)
      return (
        <div>
          <Button
            type="button"
            data-testid="sheet-bg-action"
            onClick={() => setBgClicks((n) => n + 1)}
          >
            Background action ({bgClicks})
          </Button>
          <TestOverlayHarness
            defaultOpen
            responsive={{ base: "sheet" }}
            modal={modalMode}
            disablePointerDismissal={disablePointerDismissal}
          >
            <TestOverlayContent
              title="Inspector panel"
              description="Inspect selected item."
              closeIcon={
                <span aria-hidden="true" data-testid="custom-close-icon">
                  ×
                </span>
              }
            />
          </TestOverlayHarness>
        </div>
      )
    }

    const nonModalView = await render(
      <NonModalSheetProbe modalMode={false} disablePointerDismissal />,
    )
    const nonModalSheet = page.getByRole("dialog", { name: "Inspector panel" })
    await expect.element(nonModalSheet).toBeVisible()
    await expect
      .element(nonModalSheet)
      .toHaveAttribute("data-slot", "sheet-content")
    await expect.element(nonModalSheet).toHaveAttribute("data-side", "right")
    await expect.element(nonModalSheet).toHaveAttribute("data-non-modal", "")
    await expect.element(page.getByTestId("custom-close-icon")).toBeVisible()
    expect(document.querySelector('[data-slot="sheet-close"]')).not.toBeNull()
    const hiddenSheetOverlay = document.querySelector<HTMLElement>(
      '[data-slot="sheet-overlay"]',
    )
    expect(hiddenSheetOverlay).not.toBeNull()
    expect(getComputedStyle(hiddenSheetOverlay!).display).toBe("none")

    // Background controls remain interactive while non-modal sheet is open
    await page.getByRole("button", { name: "Background action (0)" }).click()
    await expect
      .element(page.getByRole("button", { name: "Background action (1)" }))
      .toBeVisible()

    // Zero axe violations on non-modal Sheet
    const nonModalAxe = await runAxe(document.body)
    expect(nonModalAxe.violations).toEqual([])

    // Close button inside non-modal sheet dismisses it
    await page.getByRole("button", { name: "Close" }).click()
    await expect.element(nonModalSheet).not.toBeInTheDocument()

    await nonModalView.unmount()

    // modal="trap-focus" hides backdrop via CSS :has(~) AND dismisses on outside press when !disablePointerDismissal
    const trapFocusView = await render(
      <NonModalSheetProbe modalMode="trap-focus" />,
    )
    const trapFocusSheet = page.getByRole("dialog", { name: "Inspector panel" })
    await expect.element(trapFocusSheet).toBeVisible()
    await expect.element(trapFocusSheet).toHaveAttribute("data-non-modal", "")
    const trapFocusOverlay = document.querySelector<HTMLElement>(
      '[data-slot="sheet-overlay"]',
    )
    expect(trapFocusOverlay).not.toBeNull()
    expect(getComputedStyle(trapFocusOverlay!).display).toBe("none")

    // Under modal="trap-focus", Base UI FloatingFocusManager marks outside nodes aria-hidden
    // while keeping them pointer-clickable; use testid to simulate a real outside pointer click.
    await page.getByTestId("sheet-bg-action").click()
    await expect
      .element(page.getByRole("button", { name: "Background action (1)" }))
      .toBeVisible()
    await expect.element(trapFocusSheet).not.toBeInTheDocument()
    await trapFocusView.unmount()

    // Modal Sheet delegates to unmodified host SheetContent (renders SheetOverlay backdrop) and uses host SheetClose for custom close icons
    const modalView = await render(
      <TestOverlayHarness
        defaultOpen
        responsive={{ base: "sheet" }}
        modal={true}
      >
        <TestOverlayContent
          title="Modal sheet"
          description="Blocks background interaction."
          closeIcon={
            <span aria-hidden="true" data-testid="modal-custom-close-icon">
              ×
            </span>
          }
        />
      </TestOverlayHarness>,
    )
    const modalSheet = page.getByRole("dialog", { name: "Modal sheet" })
    await expect
      .element(modalSheet)
      .toHaveAttribute("data-slot", "sheet-content")
    expect(document.querySelector('[data-slot="sheet-overlay"]')).not.toBeNull()
    await expect
      .element(page.getByTestId("modal-custom-close-icon"))
      .toBeVisible()
    expect(document.querySelector('[data-slot="sheet-close"]')).not.toBeNull()
    await page.getByRole("button", { name: "Close" }).click()
    await expect.element(modalSheet).not.toBeInTheDocument()
    await modalView.unmount()
  })

  it("emits one-time dev warnings for horizontal-only snapPoints and missing accessible dialog names without injecting English text, and passes axe across Surfaces", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await page.viewport(390, 844)

    // Horizontal-only Drawer with snapPoints + missing accessible name -> warns once for each, no injected aria-label
    const unnamedView = await render(
      <TestOverlayHarness
        defaultOpen
        responsive={{
          base: { surface: "drawer", edge: "left" },
          md: { surface: "drawer", edge: "right" },
        }}
        drawerSnapPoints={{ snapPoints: [0.5, 1] }}
      >
        <TestOverlayContent>
          <p>Unnamed content</p>
        </TestOverlayContent>
      </TestOverlayHarness>,
    )

    await nextFrames(4)
    const snapWarnings = warnSpy.mock.calls.filter(([msg]) =>
      String(msg).includes("snapPoints"),
    )
    const nameWarnings = warnSpy.mock.calls.filter(([msg]) =>
      String(msg).includes("accessible name"),
    )
    expect(snapWarnings).toHaveLength(1)
    expect(nameWarnings).toHaveLength(1)

    const popup = document.querySelector('[data-slot="drawer-popup"]')
    expect(popup?.getAttribute("aria-label")).toBeNull()
    expect(popup?.getAttribute("aria-labelledby")).toBeNull()

    // Resizing to right edge must NOT re-emit either one-time warning
    await page.viewport(900, 844)
    await nextFrames(4)
    expect(
      warnSpy.mock.calls.filter(([msg]) => String(msg).includes("snapPoints")),
    ).toHaveLength(1)
    expect(
      warnSpy.mock.calls.filter(([msg]) =>
        String(msg).includes("accessible name"),
      ),
    ).toHaveLength(1)

    await unnamedView.unmount()
    warnSpy.mockClear()

    // Properly named overlay with vertical Drawer + Dialog emits ZERO warnings and passes axe on both Surfaces
    await page.viewport(390, 844)
    await render(
      <TestOverlayHarness
        defaultOpen
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          md: "dialog",
        }}
        drawerSnapPoints={{ snapPoints: [0.5, 1] }}
      >
        <TestOverlayContent
          title="Accessible overlay"
          description="Checked by axe-core."
        />
      </TestOverlayHarness>,
    )

    await expect
      .element(page.getByRole("dialog", { name: "Accessible overlay" }))
      .toHaveAttribute("data-surface", "drawer")
    await nextFrames(4)
    expect(warnSpy).not.toHaveBeenCalled()

    const drawerAxe = await runAxe(document.body)
    expect(drawerAxe.violations).toEqual([])

    await page.viewport(1024, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Accessible overlay" }))
      .toHaveAttribute("data-surface", "dialog")
    await nextFrames(4)
    expect(warnSpy).not.toHaveBeenCalled()

    const dialogAxe = await runAxe(document.body)
    expect(dialogAxe.violations).toEqual([])
  })

  it("routes actions.setOpen(true) through onOpenChange with reason='imperative-action' for controlled, cancelable uncontrolled, and handle-backed overlays, and no-ops when already open", async () => {
    await page.viewport(1200, 800)

    function ImperativeOpenButton({ label }: { readonly label: string }) {
      const { actions } = useResponsiveOverlay<TestOverlaySurface>()
      return (
        <Button type="button" onClick={() => actions.setOpen(true)}>
          {label}
        </Button>
      )
    }

    // 1. Controlled overlay without handle
    const controlledEvents: Array<{
      readonly open: boolean
      readonly reason: string
      readonly eventType: string
    }> = []

    function ControlledImperativeProbe() {
      const [open, setOpen] = useState(false)
      return (
        <TestOverlayHarness
          responsive="md"
          open={open}
          onOpenChange={(nextOpen, details) => {
            controlledEvents.push({
              open: nextOpen,
              reason: details.reason,
              eventType: details.event.type,
            })
            setOpen(nextOpen)
          }}
        >
          <ImperativeOpenButton label="Open controlled imperatively" />
          <TestOverlayContent title="Controlled imperative dialog">
            <ImperativeOpenButton label="Open controlled again" />
          </TestOverlayContent>
        </TestOverlayHarness>
      )
    }

    const controlledView = await render(<ControlledImperativeProbe />)
    await page
      .getByRole("button", { name: "Open controlled imperatively" })
      .click()
    await expect
      .element(
        page.getByRole("dialog", { name: "Controlled imperative dialog" }),
      )
      .toBeVisible()
    expect(controlledEvents).toEqual([
      { open: true, reason: "imperative-action", eventType: "open" },
    ])

    // Calling setOpen(true) while already open must be a no-op
    await page.getByRole("button", { name: "Open controlled again" }).click()
    await nextFrames(2)
    expect(controlledEvents).toHaveLength(1)
    await controlledView.unmount()

    // 2. Uncontrolled overlay with cancelable onOpenChange
    let cancelOpen = true
    const uncontrolledEvents: Array<{
      readonly open: boolean
      readonly reason: string
    }> = []

    const uncontrolledView = await render(
      <TestOverlayHarness
        responsive="md"
        onOpenChange={(nextOpen, details) => {
          uncontrolledEvents.push({ open: nextOpen, reason: details.reason })
          if (nextOpen && cancelOpen) {
            details.cancel()
          }
        }}
      >
        <ImperativeOpenButton label="Open uncontrolled imperatively" />
        <TestOverlayContent title="Uncontrolled imperative dialog">
          <ImperativeOpenButton label="Open uncontrolled again" />
        </TestOverlayContent>
      </TestOverlayHarness>,
    )

    // Canceled -> stays closed
    await page
      .getByRole("button", { name: "Open uncontrolled imperatively" })
      .click()
    await nextFrames(2)
    expect(uncontrolledEvents).toEqual([
      { open: true, reason: "imperative-action" },
    ])
    expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull()

    // Allowed -> opens
    cancelOpen = false
    await page
      .getByRole("button", { name: "Open uncontrolled imperatively" })
      .click()
    await expect
      .element(
        page.getByRole("dialog", { name: "Uncontrolled imperative dialog" }),
      )
      .toBeVisible()
    expect(uncontrolledEvents).toEqual([
      { open: true, reason: "imperative-action" },
      { open: true, reason: "imperative-action" },
    ])

    // Already open -> no-op
    await page.getByRole("button", { name: "Open uncontrolled again" }).click()
    await nextFrames(2)
    expect(uncontrolledEvents).toHaveLength(2)
    await uncontrolledView.unmount()

    // 3. Controlled handle-backed overlay preserves handle semantics and no-ops when open
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()
    const handleEvents: Array<{
      readonly open: boolean
      readonly reason: string
    }> = []

    function ControlledHandleProbe() {
      const [open, setOpen] = useState(false)
      return (
        <TestOverlayHarness
          responsive="md"
          handle={handle}
          open={open}
          onOpenChange={(nextOpen, details) => {
            handleEvents.push({ open: nextOpen, reason: details.reason })
            setOpen(nextOpen)
          }}
        >
          <ImperativeOpenButton label="Open handle imperatively" />
          <TestOverlayContent title="Controlled handle dialog">
            <ImperativeOpenButton label="Open handle again" />
          </TestOverlayContent>
        </TestOverlayHarness>
      )
    }

    const handleView = await render(<ControlledHandleProbe />)
    const snapshots: Array<{
      readonly open: boolean
      readonly activeTriggerId: string | null
      readonly openedWithoutTrigger: boolean
    }> = []
    const unsubscribe = handle.subscribe(() => {
      const snap = handle.getSnapshot()
      snapshots.push({
        open: snap.open,
        activeTriggerId: snap.activeTriggerId,
        openedWithoutTrigger: snap.openedWithoutTrigger,
      })
    })
    await page.getByRole("button", { name: "Open handle imperatively" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Controlled handle dialog" }))
      .toBeVisible()
    unsubscribe()
    expect(handleEvents).toEqual([{ open: true, reason: "imperative-action" }])
    expect(handle.getSnapshot().openedWithoutTrigger).toBe(true)
    expect(handle.getSnapshot().activeTriggerId).toBeNull()
    // Must commit `openedWithoutTrigger: true` atomically without emitting a
    // transient `openedWithoutTrigger: false` notification first.
    expect(
      snapshots.some((snap) => snap.open && !snap.openedWithoutTrigger),
    ).toBe(false)

    await page.getByRole("button", { name: "Open handle again" }).click()
    await nextFrames(2)
    expect(handleEvents).toHaveLength(1)
    await handleView.unmount()

    // 4. Uncontrolled handle-backed overlay without primitiveHandleAdapter commits
    //    imperative open in ONE atomic subscriber notification and returns boolean.
    const rawHandle = createResponsiveOverlayHandle<string>()
    const rawSnapshots: Array<{
      readonly open: boolean
      readonly openedWithoutTrigger: boolean
    }> = []
    const setOpenResults: Array<boolean | void> = []
    let vetoRawOpen = true

    function RawHandleControllerProbe() {
      const controller = useResponsiveOverlayController({
        responsive: "md",
        nativeSurface: "dialog",
        handle: rawHandle,
        defaultModal: true,
        onOpenChange(nextOpen, details) {
          if (nextOpen && vetoRawOpen) {
            details.cancel()
          }
        },
      })
      return (
        <Button
          type="button"
          onClick={() => {
            setOpenResults.push(controller.contextValue.actions.setOpen(true))
          }}
        >
          Trigger raw handle open
        </Button>
      )
    }

    const rawView = await render(<RawHandleControllerProbe />)
    const unsubRaw = rawHandle.subscribe(() => {
      const snap = rawHandle.getSnapshot()
      rawSnapshots.push({
        open: snap.open,
        openedWithoutTrigger: snap.openedWithoutTrigger,
      })
    })

    // Vetoed -> returns false and emits 0 handle notifications
    await page.getByRole("button", { name: "Trigger raw handle open" }).click()
    expect(setOpenResults).toEqual([false])
    expect(rawSnapshots).toEqual([])
    expect(rawHandle.isOpen).toBe(false)

    // Allowed -> returns true and emits exactly 1 atomic notification
    vetoRawOpen = false
    await page.getByRole("button", { name: "Trigger raw handle open" }).click()
    expect(setOpenResults).toEqual([false, true])
    expect(rawSnapshots).toEqual([{ open: true, openedWithoutTrigger: true }])
    unsubRaw()
    await rawView.unmount()
  })

  it("clears stale activeTriggerId and payload when an unregistered inline trigger opens a handle-backed overlay and restores finalFocus to the inline trigger after a live Surface swap", async () => {
    await page.viewport(1200, 800)

    type RowItem = { readonly id: string; readonly name: string }
    const handle = createResponsiveOverlayHandle<RowItem>()

    const view = await render(
      <div>
        <DetachedTrigger
          handle={handle}
          id="row-alpha"
          payload={{ id: "alpha", name: "Alpha record" }}
        >
          Edit Alpha
        </DetachedTrigger>
        <TestOverlayHarness
          responsive={{ base: "drawer", lg: "dialog" }}
          handle={handle}
        >
          {({ payload }) => (
            <>
              <TestOverlayTrigger>Inline open</TestOverlayTrigger>
              <TestOverlayContent
                title={payload ? `Editing ${payload.name}` : "Inline editor"}
                description="Detached then inline trigger test"
              >
                <p data-testid="inline-reset-payload">
                  {payload?.id ?? "none"}
                </p>
              </TestOverlayContent>
            </>
          )}
        </TestOverlayHarness>
      </div>,
    )

    // 1. Open via detached trigger -> populates activeTriggerId and payload
    const detachedBtn = page.getByRole("button", { name: "Edit Alpha" })
    await detachedBtn.click()
    await expect
      .element(page.getByRole("dialog", { name: "Editing Alpha record" }))
      .toBeVisible()
    expect(handle.getSnapshot().activeTriggerId).toBe("row-alpha")
    expect(handle.getSnapshot().payload).toEqual({
      id: "alpha",
      name: "Alpha record",
    })

    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Editing Alpha record" }))
      .not.toBeInTheDocument()

    // 2. Open via unregistered inline trigger -> clears activeTriggerId and payload
    const inlineBtn = page.getByRole("button", { name: "Inline open" })
    await inlineBtn.click()
    const inlineDialog = page.getByRole("dialog", { name: "Inline editor" })
    await expect.element(inlineDialog).toHaveAttribute("data-surface", "dialog")
    await expect
      .element(page.getByTestId("inline-reset-payload"))
      .toHaveTextContent("none")
    expect(handle.getSnapshot().activeTriggerId).toBeNull()
    expect(handle.getSnapshot().payload).toBeUndefined()
    expect(handle.getSnapshot().openedWithoutTrigger).toBe(false)

    // 3. Live Surface swap (Dialog -> Drawer) + Escape -> restores focus to inline trigger, not stale detached trigger
    await page.viewport(390, 844)
    await expect.element(inlineDialog).toHaveAttribute("data-surface", "drawer")

    await userEvent.keyboard("{Escape}")
    await expect.element(inlineDialog).not.toBeInTheDocument()
    await expect.element(inlineBtn).toHaveFocus()
    await view.unmount()
  })

  it("enforces cancelable veto ordering on handle.open/openWithPayload/close and controller actions even when the primitive adapter does not dispatch", async () => {
    const handle = createResponsiveOverlayHandle<string>()
    const cleanupA = handle.registerTrigger("t-a", { payload: "alpha" })
    const cleanupB = handle.registerTrigger("t-b", { payload: "beta" })

    const notifications: Array<{
      readonly open: boolean
      readonly payload: string | undefined
      readonly activeTriggerId: string | null
      readonly openedWithoutTrigger: boolean
    }> = []
    let vetoOpen = true
    let vetoClose = true
    let latestActions: {
      readonly setOpen: (open: boolean) => boolean | void
      readonly close: () => boolean | void
    } | null = null

    const noopAdapter = {
      open: () => false,
      openWithPayload: () => false,
      close: () => false,
    }

    function UnhandledAdapterProbe() {
      const controller = useResponsiveOverlayController({
        responsive: "md",
        nativeSurface: "dialog",
        handle,
        defaultModal: true,
        primitiveHandleAdapter: noopAdapter,
        onOpenChange(nextOpen, details) {
          if (nextOpen && vetoOpen) {
            details.cancel()
          } else if (!nextOpen && vetoClose) {
            details.cancel()
          }
        },
      })
      useEffect(() => {
        latestActions = controller.contextValue.actions
      }, [controller.contextValue.actions])
      return <output data-testid="veto-open">{String(controller.open)}</output>
    }

    const view = await render(<UnhandledAdapterProbe />)
    const unsub = handle.subscribe(() => {
      const snap = handle.getSnapshot()
      notifications.push({
        open: snap.open,
        payload: snap.payload,
        activeTriggerId: snap.activeTriggerId,
        openedWithoutTrigger: snap.openedWithoutTrigger,
      })
    })

    // 1. Vetoed handle.open("t-a"), handle.openWithPayload("direct"), and actions.setOpen(true)
    //    must emit ZERO notifications and leave snapshot untouched.
    handle.open("t-a")
    handle.openWithPayload("direct")
    expect(latestActions!.setOpen(true)).toBe(false)
    expect(notifications).toEqual([])
    expect(handle.isOpen).toBe(false)
    expect(handle.getSnapshot().payload).toBeUndefined()
    expect(handle.getSnapshot().activeTriggerId).toBeNull()
    expect(handle.getSnapshot().openedWithoutTrigger).toBe(false)

    // 2. Allow open -> single atomic commit with t-a / alpha
    vetoOpen = false
    handle.open("t-a")
    expect(handle.isOpen).toBe(true)
    expect(handle.getSnapshot().activeTriggerId).toBe("t-a")
    expect(handle.getSnapshot().payload).toBe("alpha")
    expect(handle.getSnapshot().openedWithoutTrigger).toBe(false)
    expect(notifications).toHaveLength(1)

    // 3. While open on t-a, vetoed open("t-b") and openWithPayload("clobber") must NOT clobber payload/triggerId
    vetoOpen = true
    handle.open("t-b")
    handle.openWithPayload("clobber")
    expect(notifications).toHaveLength(1)
    expect(handle.isOpen).toBe(true)
    expect(handle.getSnapshot().activeTriggerId).toBe("t-a")
    expect(handle.getSnapshot().payload).toBe("alpha")
    expect(handle.getSnapshot().openedWithoutTrigger).toBe(false)

    // 4. Vetoed handle.close() and actions.close() must keep handle.isOpen === true with zero notifications
    handle.close()
    expect(latestActions!.close()).toBe(false)
    expect(notifications).toHaveLength(1)
    expect(handle.isOpen).toBe(true)

    // 5. Allow close -> closes cleanly in one commit
    vetoClose = false
    expect(latestActions!.close()).toBe(true)
    expect(handle.isOpen).toBe(false)
    expect(notifications).toHaveLength(2)

    unsub()
    cleanupA()
    cleanupB()
    await view.unmount()
  })

  it("keeps useResponsiveOverlaySurface and useResponsiveOverlayActions consumers stable when open state or payload toggles (F-07)", async () => {
    const handle = createResponsiveOverlayHandle<string>()
    const counts = {
      surface: 0,
      actions: 0,
      full: 0,
    }

    const SurfaceOnly = memo(function SurfaceOnly() {
      const surface = useResponsiveOverlaySurface<
        "dialog" | "drawer" | "sheet"
      >()
      useEffect(() => {
        counts.surface += 1
      })
      return <output data-testid="surface-only">{surface.surface}</output>
    })

    const ActionsOnly = memo(function ActionsOnly() {
      const { actions } = useResponsiveOverlayActions()
      useEffect(() => {
        counts.actions += 1
      })
      return (
        <button
          type="button"
          data-testid="actions-close"
          onClick={() => actions.close()}
        >
          Close
        </button>
      )
    })

    const FullSubscriber = memo(function FullSubscriber() {
      const { state } = useResponsiveOverlay<
        "dialog" | "drawer" | "sheet",
        string
      >()
      useEffect(() => {
        counts.full += 1
      })
      return (
        <output data-testid="full-open">
          {String(state.open)}:{state.payload ?? "none"}
        </output>
      )
    })

    function SplitContextProbe() {
      const controller = useResponsiveOverlayController({
        responsive: "md",
        nativeSurface: "dialog",
        handle,
        defaultModal: true,
      })

      return (
        <ResponsiveOverlayProvider value={controller.contextValue}>
          <SurfaceOnly />
          <ActionsOnly />
          <FullSubscriber />
        </ResponsiveOverlayProvider>
      )
    }

    const view = await render(<SplitContextProbe />)
    const initialSurfaceRenders = counts.surface
    const initialActionsRenders = counts.actions
    const initialFullRenders = counts.full

    handle.openWithPayload("first")
    await expect
      .element(page.getByTestId("full-open"))
      .toHaveTextContent("true:first")
    handle.openWithPayload("second")
    await expect
      .element(page.getByTestId("full-open"))
      .toHaveTextContent("true:second")
    await page.getByTestId("actions-close").click()
    await expect
      .element(page.getByTestId("full-open"))
      .toHaveTextContent("false:second")

    expect(counts.full).toBeGreaterThan(initialFullRenders)
    expect(counts.surface).toBe(initialSurfaceRenders)
    expect(counts.actions).toBe(initialActionsRenders)
    await view.unmount()
  })

  it("lets consumer innerClassName utilities and --responsive-overlay-bottom-inset override zero-specificity unstructured Drawer and Sheet defaults", async () => {
    const view = await render(
      <div>
        <Drawer open modal={false} swipeDirection="down">
          <ResponsiveDrawerContentShell
            edge="bottom"
            padUnstructured
            innerDataSlot="drawer-override-inner"
            innerClassName="p-0 gap-2"
            aria-label="Unstructured drawer override"
          >
            <div>Drawer row A</div>
            <div>Drawer row B</div>
          </ResponsiveDrawerContentShell>
        </Drawer>
        <Sheet open modal={false}>
          <ResponsiveSheetContentShell
            edge="right"
            modal={false}
            padUnstructured
            innerDataSlot="sheet-override-inner"
            innerClassName="px-6 pt-2 pb-0 gap-2"
            aria-label="Unstructured sheet override"
          >
            <div>Sheet row A</div>
            <div>Sheet row B</div>
          </ResponsiveSheetContentShell>
        </Sheet>
        <Sheet open modal={false}>
          <ResponsiveSheetContentShell
            edge="right"
            modal={false}
            padUnstructured
            innerDataSlot="sheet-inset-inner"
            innerClassName="[--responsive-overlay-bottom-inset:24px]"
            aria-label="Unstructured sheet inset"
          >
            <div>Inset row</div>
          </ResponsiveSheetContentShell>
        </Sheet>
      </div>,
    )

    const drawerInner = document.querySelector<HTMLElement>(
      '[data-slot="drawer-override-inner"]',
    )!
    const drawerStyle = getComputedStyle(drawerInner)
    expect(drawerStyle.paddingTop).toBe("0px")
    expect(drawerStyle.paddingRight).toBe("0px")
    expect(drawerStyle.paddingBottom).toBe("0px")
    expect(drawerStyle.paddingLeft).toBe("0px")
    expect(drawerStyle.rowGap).toBe("8px")

    const sheetInner = document.querySelector<HTMLElement>(
      '[data-slot="sheet-override-inner"]',
    )!
    const sheetStyle = getComputedStyle(sheetInner)
    expect(sheetStyle.paddingLeft).toBe("24px")
    expect(sheetStyle.paddingRight).toBe("24px")
    expect(sheetStyle.paddingTop).toBe("8px")
    expect(sheetStyle.paddingBottom).toBe("0px")
    expect(sheetStyle.rowGap).toBe("8px")

    const insetInner = document.querySelector<HTMLElement>(
      '[data-slot="sheet-inset-inner"]',
    )!
    const insetStyle = getComputedStyle(insetInner)
    // 1rem (16px) + --responsive-overlay-bottom-inset (24px) = 40px
    expect(insetStyle.paddingBottom).toBe("40px")

    await view.unmount()
  })

  it("preserves adapted Sheet Header and Footer shrink-0 when body content overflows", async () => {
    const view = await render(
      <Sheet open modal={false}>
        <ResponsiveSheetContentShell
          edge="right"
          modal={false}
          className="h-60"
          aria-label="Overflowing adapted sheet"
        >
          <ResponsiveAdaptedOverlayHeader
            surface="sheet"
            edge="right"
            data-testid="adapted-sheet-header"
            className="h-14"
          >
            <SheetTitle>Overflow sheet</SheetTitle>
          </ResponsiveAdaptedOverlayHeader>
          <ResponsiveOverlayBody>
            <div className="h-[800px]">Tall body</div>
          </ResponsiveOverlayBody>
          <ResponsiveAdaptedOverlayFooter
            surface="sheet"
            edge="right"
            data-testid="adapted-sheet-footer"
            className="h-14"
          >
            <Button variant="outline">Confirm</Button>
          </ResponsiveAdaptedOverlayFooter>
        </ResponsiveSheetContentShell>
      </Sheet>,
    )

    const header = page.getByTestId("adapted-sheet-header").element()
    const footer = page.getByTestId("adapted-sheet-footer").element()
    expect(getComputedStyle(header).flexShrink).toBe("0")
    expect(getComputedStyle(footer).flexShrink).toBe("0")
    expect(header.getBoundingClientRect().height).toBeGreaterThanOrEqual(55)
    expect(footer.getBoundingClientRect().height).toBeGreaterThanOrEqual(55)

    await view.unmount()
  })

  it("preserves defaultTriggerId across lazy trigger mount and live Surface swaps, with zero unrelated detached trigger re-renders on open/close", async () => {
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()
    const triggerRenderCounts = new Map<string, number>()

    const DetachedRowTrigger = memo(function DetachedRowTrigger({
      id,
      label,
    }: {
      readonly id: string
      readonly label: string
    }) {
      const surfaceSlice = useResponsiveOverlayHandleSurface(handle)
      useEffect(() => {
        triggerRenderCounts.set(id, (triggerRenderCounts.get(id) ?? 0) + 1)
      })
      return (
        <ResponsiveDialogTrigger
          handle={handle}
          id={id}
          payload={{ label }}
          data-slice={surfaceSlice.activeSurface ?? "none"}
          render={<Button variant="outline" />}
        >
          {label}
        </ResponsiveDialogTrigger>
      )
    })

    function DefaultTriggerIdHarness({
      mountLazy,
    }: {
      readonly mountLazy: boolean
    }) {
      return (
        <div>
          <DetachedRowTrigger id="row-1" label="Row 1" />
          <DetachedRowTrigger id="row-2" label="Row 2" />
          <DetachedRowTrigger id="row-3" label="Row 3" />
          {mountLazy ? (
            <DetachedRowTrigger id="lazy-target" label="Lazy target" />
          ) : null}
          <ResponsiveDialog
            responsive={{ base: "drawer", md: "dialog" }}
            handle={handle}
            defaultOpen
            defaultTriggerId="lazy-target"
          >
            {({ payload }) => (
              <ResponsiveDialogContent>
                <ResponsiveDialogTitle>
                  {payload?.label ?? "Awaiting payload"}
                </ResponsiveDialogTitle>
              </ResponsiveDialogContent>
            )}
          </ResponsiveDialog>
        </div>
      )
    }

    await page.viewport(1024, 768)
    const view = await render(<DefaultTriggerIdHarness mountLazy={false} />)

    // Before lazy trigger mounts: activeTriggerId is preserved as "lazy-target"
    await expect
      .poll(() => handle.getStateSnapshot().activeTriggerId)
      .toBe("lazy-target")
    expect(handle.getStateSnapshot().open).toBe(true)
    expect(handle.getStateSnapshot().openedWithoutTrigger).toBe(false)
    await expect.element(page.getByText("Awaiting payload")).toBeVisible()

    // Mount lazy trigger -> payload surfaces immediately without losing activeTriggerId
    await view.rerender(<DefaultTriggerIdHarness mountLazy={true} />)
    await expect
      .element(page.getByRole("heading", { name: "Lazy target" }))
      .toBeVisible()
    expect(handle.getStateSnapshot().activeTriggerId).toBe("lazy-target")

    const rendersBeforeOpenClose = {
      row1: triggerRenderCounts.get("row-1") ?? 0,
      row2: triggerRenderCounts.get("row-2") ?? 0,
      row3: triggerRenderCounts.get("row-3") ?? 0,
    }

    // Open/close/switch triggers -> zero unrelated detached trigger re-renders when surface is unchanged
    handle.close()
    await expect.poll(() => handle.isOpen).toBe(false)
    handle.open("row-1")
    await expect.poll(() => handle.isOpen).toBe(true)
    handle.open("lazy-target")
    await expect
      .element(page.getByRole("heading", { name: "Lazy target" }))
      .toBeVisible()

    expect(triggerRenderCounts.get("row-1")).toBe(rendersBeforeOpenClose.row1)
    expect(triggerRenderCounts.get("row-2")).toBe(rendersBeforeOpenClose.row2)
    expect(triggerRenderCounts.get("row-3")).toBe(rendersBeforeOpenClose.row3)

    // Live Surface swap (dialog -> drawer) preserves activeTriggerId and lazy payload
    await page.viewport(375, 812)
    await expect
      .poll(() => handle.getSurfaceSnapshot().activeSurface)
      .toBe("drawer")
    await expect
      .element(page.getByRole("heading", { name: "Lazy target" }))
      .toBeVisible()
    expect(handle.getStateSnapshot().activeTriggerId).toBe("lazy-target")
    expect(handle.getStateSnapshot().payload).toEqual({ label: "Lazy target" })

    await view.unmount()
  })

  it("avoids sticky element-form id loops when ResponsiveAdaptedOverlayTitle swaps custom render", async () => {
    function CustomHeading({
      useCustomId,
      ...props
    }: ComponentProps<"h3"> & { readonly useCustomId: boolean }) {
      return (
        <h3
          {...props}
          {...(useCustomId ? { id: "custom-inner-heading-id" } : {})}
        />
      )
    }

    function TitleSwapHarness({
      mode,
    }: {
      readonly mode: "custom-id" | "custom-no-id" | "h4"
    }) {
      const titleRender =
        mode === "custom-id" ? (
          <CustomHeading useCustomId />
        ) : mode === "custom-no-id" ? (
          <CustomHeading useCustomId={false} />
        ) : (
          <h4 />
        )
      return (
        <Dialog open>
          <ResponsiveSheetContentShell edge="right" modal>
            <ResponsiveAdaptedOverlayHeader surface="sheet" edge="right">
              <ResponsiveAdaptedOverlayTitle
                surface="sheet"
                edge="right"
                render={titleRender}
              >
                Swapped Title
              </ResponsiveAdaptedOverlayTitle>
            </ResponsiveAdaptedOverlayHeader>
          </ResponsiveSheetContentShell>
        </Dialog>
      )
    }

    const view = await render(<TitleSwapHarness mode="custom-id" />)
    try {
      const dialog = page.getByRole("dialog")
      await expect
        .element(dialog)
        .toHaveAttribute("aria-labelledby", "custom-inner-heading-id")

      // Swap to same component type without custom id -> must NOT stick to custom-inner-heading-id
      await view.rerender(<TitleSwapHarness mode="custom-no-id" />)
      await expect
        .poll(() => dialog.element().getAttribute("aria-labelledby"))
        .not.toBe("custom-inner-heading-id")
      expect(
        page.getByRole("heading", { name: "Swapped Title" }).element().id,
      ).not.toBe("custom-inner-heading-id")

      // Swap back to custom-id, then swap to plain element-form <h4 />
      await view.rerender(<TitleSwapHarness mode="custom-id" />)
      await expect
        .element(dialog)
        .toHaveAttribute("aria-labelledby", "custom-inner-heading-id")

      await view.rerender(<TitleSwapHarness mode="h4" />)
      await expect
        .poll(() => dialog.element().getAttribute("aria-labelledby"))
        .not.toBe("custom-inner-heading-id")
      const h4 = page.getByRole("heading", { name: "Swapped Title" }).element()
      expect(h4.tagName).toBe("H4")
      expect(h4.id).not.toBe("custom-inner-heading-id")
      expect(dialog.element().getAttribute("aria-labelledby")).toBe(h4.id)
    } finally {
      await view.unmount()
    }
  })
})
