import { StrictMode, useEffect, useRef, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayActions,
  type AdaptiveOverlayChangeEventDetails,
} from "@/hooks/use-adaptive-overlay"
import { useAdaptiveSelection } from "@/hooks/use-adaptive-selection"
import { useDrilldown } from "@/hooks/use-drilldown"
import { useStagedValue } from "@/hooks/use-staged-value"
import { useOverlayOutsideDismiss } from "@/hooks/use-overlay-outside-dismiss"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

async function waitForFrames(count = 2): Promise<void> {
  for (let i = 0; i < count; i += 1) {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve())
    })
  }
}

describe("Brick 2 stock-composition race matrix (Chromium + WebKit, StrictMode)", () => {
  afterEach(async () => {
    await page.viewport(1280, 800)
  })

  it("AC1: survives live open Surface Swaps (Drawer -> Sheet -> Dialog -> Drawer) with 0 duplicate complete(true) and anti-flash data-adaptive-swapped", async () => {
    await page.viewport(400, 760)
    const completions: boolean[] = []
    let freshEnterAnims = 0
    let swappedEnterAnims = 0
    let latestHostGen = 0

    function SwapHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "drawer", md: "sheet", lg: "dialog" },
        onOpenChangeComplete: (open) => {
          completions.push(open)
        },
      })
      latestHostGen = overlay.hostGeneration

      const rootProps = overlay.getRootProps()
      const triggerProps = overlay.getTriggerProps({
        "data-testid": "open-swap-trigger",
      })
      const contentProps = overlay.getContentProps({
        onAnimationStart: (event: React.AnimationEvent<HTMLElement>) => {
          if (event.currentTarget.hasAttribute("data-open")) {
            if (event.currentTarget.hasAttribute("data-adaptive-swapped")) {
              swappedEnterAnims += 1
            } else {
              freshEnterAnims += 1
            }
          }
        },
      })

      if (overlay.surface === "drawer") {
        return (
          <Drawer {...rootProps} swipeDirection={overlay.drawerSwipeDirection}>
            <DrawerTrigger {...triggerProps}>Open Overlay</DrawerTrigger>
            <DrawerContent {...contentProps}>
              <DrawerHeader>
                <DrawerTitle>Live Swap Drawer</DrawerTitle>
                <DrawerDescription>Drawer surface</DrawerDescription>
              </DrawerHeader>
              <input data-testid="overlay-input" defaultValue="live" />
            </DrawerContent>
          </Drawer>
        )
      }

      if (overlay.surface === "sheet") {
        return (
          <Sheet {...rootProps}>
            <SheetTrigger {...triggerProps}>Open Overlay</SheetTrigger>
            <SheetContent {...contentProps} side={overlay.edge ?? "right"}>
              <SheetHeader>
                <SheetTitle>Live Swap Sheet</SheetTitle>
                <SheetDescription>Sheet surface</SheetDescription>
              </SheetHeader>
              <input data-testid="overlay-input" defaultValue="live" />
            </SheetContent>
          </Sheet>
        )
      }

      return (
        <Dialog {...rootProps}>
          <DialogTrigger {...triggerProps}>Open Overlay</DialogTrigger>
          <DialogContent {...contentProps}>
            <DialogHeader>
              <DialogTitle>Live Swap Dialog</DialogTitle>
              <DialogDescription>Dialog surface</DialogDescription>
            </DialogHeader>
            <input data-testid="overlay-input" defaultValue="live" />
          </DialogContent>
        </Dialog>
      )
    }

    await render(
      <StrictMode>
        <SwapHarness />
      </StrictMode>,
    )

    // First verify a fresh Dialog open DOES fire an enter animation (anti-vacuous check)
    await page.viewport(1280, 800)
    await expect.element(page.getByTestId("open-swap-trigger")).toBeVisible()
    await page.getByTestId("open-swap-trigger").click()
    await expect.element(page.getByText("Live Swap Dialog")).toBeVisible()
    await expect.poll(() => completions.length, { timeout: 3000 }).toBe(1)
    expect(completions).toEqual([true])
    expect(freshEnterAnims).toBeGreaterThanOrEqual(1)

    await userEvent.keyboard("{Escape}")
    await expect.poll(() => completions.length, { timeout: 3000 }).toBe(2)
    expect(completions).toEqual([true, false])
    completions.length = 0

    // Now test live 4-step chain: Drawer -> Sheet -> Dialog -> Drawer
    await page.viewport(400, 760)
    await waitForFrames(2)
    await page.getByTestId("open-swap-trigger").click()
    await expect.element(page.getByText("Live Swap Drawer")).toBeVisible()
    await expect.poll(() => completions.length, { timeout: 2000 }).toBe(1)
    expect(completions).toEqual([true])
    const startHostGen = latestHostGen

    // Swap Drawer -> Sheet
    await page.viewport(820, 760)
    await expect.element(page.getByText("Live Swap Sheet")).toBeVisible()
    expect(
      document
        .querySelector('[data-slot="sheet-content"]')
        ?.hasAttribute("data-adaptive-swapped"),
    ).toBe(true)
    await sleep(250)
    expect(completions).toEqual([true])

    // Swap Sheet -> Dialog (anti-flash must suppress Dialog data-open:animate-in)
    await page.viewport(1280, 800)
    await expect.element(page.getByText("Live Swap Dialog")).toBeVisible()
    expect(
      document
        .querySelector('[data-slot="dialog-content"]')
        ?.hasAttribute("data-adaptive-swapped"),
    ).toBe(true)
    await sleep(250)
    expect(completions).toEqual([true])
    expect(swappedEnterAnims).toBe(0)

    // Swap Dialog -> Drawer
    await page.viewport(400, 760)
    await expect.element(page.getByText("Live Swap Drawer")).toBeVisible()
    expect(
      document
        .querySelector('[data-slot="drawer-popup"]')
        ?.hasAttribute("data-adaptive-swapped"),
    ).toBe(true)
    await sleep(250)
    expect(completions).toEqual([true])
    expect(latestHostGen).toBe(startHostGen + 3)

    // Close -> exactly one false completion
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => completions.length, { timeout: 2500 }).toBe(2)
    expect(completions).toEqual([true, false])
  })

  it("AC2: synthesizes exact 1 complete(false) across mid-exit Drawer -> Dialog swap and recovers cleanly on all 3 mid-exit reopen variants", async () => {
    await page.viewport(400, 760)
    const completions: boolean[] = []
    const rootCompletions: boolean[] = []
    let latestOverlay!: ReturnType<typeof useAdaptiveOverlay<"dialog">>

    function MidExitHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "drawer", md: "dialog" },
        onOpenChangeComplete: (open) => {
          completions.push(open)
        },
      })
      latestOverlay = overlay
      const drilldown = useDrilldown<string>()
      const staged = useStagedValue({ defaultValue: "clean" })
      const { root } = staged.bindOverlay({
        root: overlay.getRootProps({
          onOpenChangeComplete: (open: boolean) => rootCompletions.push(open),
        }),
      })
      const bound = drilldown.bindOverlay(root)
      return (
        <div>
          <output data-testid="session-state">
            {drilldown.currentView} {staged.draft}
          </output>
          <button
            type="button"
            data-testid="imperative-open"
            onClick={() => overlay.setOpen(true)}
          >
            Open
          </button>
          <button
            type="button"
            data-testid="imperative-close"
            onClick={() => overlay.setOpen(false)}
          >
            Close
          </button>
          {overlay.surface === "drawer" ? (
            <Drawer {...bound} swipeDirection={overlay.drawerSwipeDirection}>
              <DrawerContent {...overlay.getContentProps()}>
                <DrawerHeader>
                  <DrawerTitle>Mid-Exit Drawer</DrawerTitle>
                  <button
                    type="button"
                    onClick={() => {
                      drilldown.push("notifications")
                      staged.setDraft("dirty")
                    }}
                  >
                    Notifications
                  </button>
                  <DrawerDescription>Drawer exit test</DrawerDescription>
                </DrawerHeader>
              </DrawerContent>
            </Drawer>
          ) : (
            <Dialog {...bound}>
              <DialogContent {...overlay.getContentProps()}>
                <DialogHeader>
                  <DialogTitle>Mid-Exit Dialog</DialogTitle>
                  <DialogDescription>Dialog exit test</DialogDescription>
                </DialogHeader>
              </DialogContent>
            </Dialog>
          )}
        </div>
      )
    }

    await render(
      <StrictMode>
        <MidExitHarness />
      </StrictMode>,
    )

    // 1. Mid-exit swap: start 450ms Drawer close, swap to Dialog at ~100ms
    await page.getByTestId("imperative-open").click()
    await expect.element(page.getByText("Mid-Exit Drawer")).toBeVisible()
    await expect.poll(() => completions.length, { timeout: 2000 }).toBe(1)

    const state = page.getByTestId("session-state")
    await page.getByRole("button", { name: "Notifications" }).click()
    await expect.element(state).toHaveTextContent("notifications dirty")
    latestOverlay.setOpen(false)
    await sleep(100)
    const wasEndingAt100ms =
      document.querySelector(
        '[data-slot="drawer-popup"][data-ending-style]',
      ) !== null
    expect(wasEndingAt100ms).toBe(true)

    await page.viewport(1024, 760)
    await expect.poll(() => completions.length, { timeout: 1000 }).toBe(2)
    expect(completions).toEqual([true, false])

    expect(rootCompletions).toEqual([true, false])
    await expect.element(state).toHaveTextContent("root clean")
    // Wait past original 450ms Drawer exit to confirm 0 duplicate false callbacks
    await sleep(600)
    expect(completions).toEqual([true, false])

    // 2. Post-swap reopen on Dialog
    latestOverlay.setOpen(true)
    await expect.element(page.getByText("Mid-Exit Dialog")).toBeVisible()
    await expect.poll(() => completions.length, { timeout: 1500 }).toBe(3)
    expect(completions).toEqual([true, false, true])

    // Swap back to Drawer while open, then test same-surface mid-exit reopen
    await page.viewport(400, 760)
    await expect.element(page.getByText("Mid-Exit Drawer")).toBeVisible()
    await sleep(100)

    latestOverlay.setOpen(false)
    await sleep(100)
    latestOverlay.setOpen(true)
    await expect.element(page.getByText("Mid-Exit Drawer")).toBeVisible()
    await expect.poll(() => completions.length, { timeout: 2000 }).toBe(5)
    expect(completions).toEqual([true, false, true, false, true])
    await page.getByRole("button", { name: "Notifications" }).click()
    await sleep(500)
    await expect.element(state).toHaveTextContent("notifications dirty")

    // 3. Simultaneous mid-exit swap + reopen
    latestOverlay.setOpen(false)
    await sleep(100)
    await page.viewport(1024, 760)
    latestOverlay.setOpen(true)
    await expect.element(page.getByText("Mid-Exit Dialog")).toBeVisible()
    await sleep(600)
    expect(latestOverlay.open).toBe(true)
    expect(completions[completions.length - 1]).toBe(true)
    expect(rootCompletions).toEqual(completions)
    await expect.element(state).toHaveTextContent("root clean")
  })

  it("AC3: suppresses departing FloatingFocusManager microtask focus theft and restores multi-trigger finalFocus + payload across Drawer <-> Popover", async () => {
    // Part A: Anti-vacuous naive 1-phase control proving departing Drawer steals focus from entering Popover
    function NaiveOnePhaseControl() {
      const [surface, setSurface] = useState<"drawer" | "popover">("drawer")
      const [open, setOpen] = useState(false)
      return (
        <div>
          <button
            type="button"
            data-testid="naive-outside"
            onClick={() => setOpen(true)}
          >
            Naive Opener
          </button>
          <button
            type="button"
            data-testid="naive-swap"
            onClick={() => setSurface("popover")}
          >
            Swap Naive
          </button>
          {surface === "drawer" ? (
            <Drawer open={open} onOpenChange={setOpen}>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Naive Drawer</DrawerTitle>
                  <DrawerDescription>Naive</DrawerDescription>
                </DrawerHeader>
                <input data-testid="naive-drawer-input" />
              </DrawerContent>
            </Drawer>
          ) : (
            <Popover open={open} onOpenChange={setOpen} modal={false}>
              <PopoverTrigger data-testid="naive-popover-anchor">
                Anchor
              </PopoverTrigger>
              <PopoverContent>
                <input autoFocus data-testid="naive-popover-input" />
              </PopoverContent>
            </Popover>
          )}
        </div>
      )
    }

    const naive = await render(
      <StrictMode>
        <NaiveOnePhaseControl />
      </StrictMode>,
    )
    const naiveOutside = document.querySelector<HTMLButtonElement>(
      '[data-testid="naive-outside"]',
    )!
    // Focus explicitly before Enter so WebKit also records elementFocusedBeforeOpen
    naiveOutside.focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(page.getByTestId("naive-drawer-input")).toBeVisible()

    // Trigger 1-phase swap
    document
      .querySelector<HTMLButtonElement>('[data-testid="naive-swap"]')!
      .click()
    await sleep(100)
    // Naive 1-phase departing microtask steals focus back to naive-outside on both Chromium & WebKit!
    expect(document.activeElement?.getAttribute("data-testid")).toBe(
      "naive-outside",
    )
    await naive.unmount()

    // Part B: Hardened two-phase S1 swap with createAdaptiveOverlayHandle + multi-trigger finalFocus + payload
    await page.viewport(400, 760)
    type InvoicePayload = { readonly label: string }
    const handle = createAdaptiveOverlayHandle<InvoicePayload>()
    const focusBouncesDuringSwap: string[] = []
    let recordingBounces = false

    function DetachedRowTrigger({
      id,
      label,
    }: {
      readonly id: string
      readonly label: string
    }) {
      const btnRef = useRef<HTMLButtonElement | null>(null)
      useEffect(() => {
        return handle.registerTrigger(id, {
          element: btnRef.current,
          payload: { label },
        })
      }, [id, label])
      return (
        <button
          ref={btnRef}
          id={id}
          type="button"
          data-testid={id}
          onClick={() => handle.open(id)}
        >
          {label}
        </button>
      )
    }

    function HardenedDrawerPopoverHarness() {
      const overlay = useAdaptiveOverlay<"popover", InvoicePayload>({
        nativeSurface: "popover",
        responsive: { base: "drawer", md: "popover" },
        modal: { drawer: true, popover: false },
        handle,
      })
      const rootProps = overlay.getRootProps()
      const contentProps = overlay.getContentProps()

      return (
        <div>
          <DetachedRowTrigger id="row-trigger-a" label="Invoice #10" />
          <DetachedRowTrigger id="row-trigger-b" label="Invoice #42" />
          {overlay.surface === "drawer" ? (
            <Drawer
              {...rootProps}
              swipeDirection={overlay.drawerSwipeDirection}
            >
              <DrawerContent {...contentProps}>
                <DrawerHeader>
                  <DrawerTitle>{overlay.payload?.label ?? "None"}</DrawerTitle>
                  <DrawerDescription>Detached Drawer</DrawerDescription>
                </DrawerHeader>
                <input autoFocus data-testid="hardened-input" />
              </DrawerContent>
            </Drawer>
          ) : (
            <Popover {...rootProps}>
              <PopoverTrigger data-testid="popover-anchor">
                Popover Anchor
              </PopoverTrigger>
              <PopoverContent {...contentProps}>
                <div data-testid="popover-payload">
                  {overlay.payload?.label ?? "None"}
                </div>
                <input autoFocus data-testid="hardened-input" />
              </PopoverContent>
            </Popover>
          )}
        </div>
      )
    }

    const onFocusIn = (event: FocusEvent) => {
      if (!recordingBounces) {
        return
      }
      const target = event.target as HTMLElement | null
      const testId = target?.getAttribute("data-testid")
      if (testId === "row-trigger-a" || testId === "row-trigger-b") {
        focusBouncesDuringSwap.push(testId)
      }
    }
    document.addEventListener("focusin", onFocusIn, true)

    try {
      await render(
        <StrictMode>
          <HardenedDrawerPopoverHarness />
        </StrictMode>,
      )

      // Forward: open row-trigger-b on Drawer -> swap to Popover -> verify no focus bounce & Escape restores to row-trigger-b
      const triggerB = document.querySelector<HTMLButtonElement>(
        '[data-testid="row-trigger-b"]',
      )!
      triggerB.focus()
      await userEvent.keyboard("{Enter}")
      await expect
        .element(page.getByRole("heading", { name: "Invoice #42" }))
        .toBeVisible()
      await waitForFrames(3)

      recordingBounces = true
      await page.viewport(1024, 760)
      await expect
        .element(page.getByTestId("popover-payload"))
        .toHaveTextContent("Invoice #42")
      await sleep(120)
      recordingBounces = false

      expect(focusBouncesDuringSwap).toEqual([])
      const popoverContent = document.querySelector(
        '[data-slot="popover-content"]',
      )
      expect(popoverContent).not.toBeNull()
      expect(popoverContent?.contains(document.activeElement)).toBe(true)

      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.activeElement?.getAttribute("data-testid"), {
          timeout: 1500,
        })
        .toBe("row-trigger-b")

      const generic = page.getByTestId("popover-anchor")
      await generic.click()
      await expect
        .element(page.getByTestId("popover-payload"))
        .toHaveTextContent("None")
      expect(handle.getStateSnapshot()).toMatchObject({
        activeTriggerId: null,
        payload: undefined,
      })
      await userEvent.keyboard("{Escape}")
      await expect.element(generic).toHaveFocus()

      // Reverse: open row-trigger-a on Popover -> swap to Drawer -> verify payload & Escape restores to row-trigger-a
      const triggerA = document.querySelector<HTMLButtonElement>(
        '[data-testid="row-trigger-a"]',
      )!
      triggerA.focus()
      await userEvent.keyboard("{Enter}")
      await expect
        .element(page.getByTestId("popover-payload"))
        .toHaveTextContent("Invoice #10")

      await page.viewport(400, 760)
      await expect
        .element(page.getByRole("heading", { name: "Invoice #10" }))
        .toBeVisible()
      await sleep(120)

      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.activeElement?.getAttribute("data-testid"), {
          timeout: 2000,
        })
        .toBe("row-trigger-a")
    } finally {
      document.removeEventListener("focusin", onFocusIn, true)
    }
  })

  it("AC4a: preserves actionsRef proxy across swaps, honors synchronous details.isCanceled vetoes, and enforces controlled open symmetry", async () => {
    await page.viewport(400, 760)
    const completions: boolean[] = []
    const actionsRef = { current: null as AdaptiveOverlayActions | null }
    let vetoOpen = true
    let vetoClose = false
    let preventViaDetails = false
    const rootCloses = vi.fn()

    function ActionsHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "drawer", md: "dialog" },
        actionsRef,
        onOpenChange: (
          nextOpen,
          details: AdaptiveOverlayChangeEventDetails,
        ) => {
          if (nextOpen && vetoOpen) {
            details.cancel()
            return
          }
          if (!nextOpen && vetoClose) {
            details.cancel()
            return
          }
          if (!nextOpen && preventViaDetails) {
            details.preventUnmountOnClose?.()
          }
        },
        onOpenChangeComplete: (open) => {
          completions.push(open)
        },
      })

      const rootProps = overlay.getRootProps({
        onOpenChangeComplete: (open: boolean) => {
          if (!open) rootCloses()
        },
      })
      const triggerProps = overlay.getTriggerProps({
        "data-testid": "actions-trigger",
      })
      const contentProps = overlay.getContentProps()

      return overlay.surface === "drawer" ? (
        <Drawer {...rootProps} swipeDirection={overlay.drawerSwipeDirection}>
          <DrawerTrigger {...triggerProps}>Open Actions</DrawerTrigger>
          <DrawerContent {...contentProps}>
            <DrawerHeader>
              <DrawerTitle>Actions Drawer</DrawerTitle>
              <DrawerDescription>Drawer</DrawerDescription>
            </DrawerHeader>
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog {...rootProps}>
          <DialogTrigger {...triggerProps}>Open Actions</DialogTrigger>
          <DialogContent {...contentProps}>
            <DialogHeader>
              <DialogTitle>Actions Dialog</DialogTitle>
              <DialogDescription>Dialog</DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
      )
    }

    const first = await render(
      <StrictMode>
        <ActionsHarness />
      </StrictMode>,
    )

    // 1. Open vetoed synchronously -> stays closed, 0 completions
    await page.getByTestId("actions-trigger").click()
    await sleep(100)
    expect(document.querySelector('[data-slot="drawer-popup"]')).toBeNull()
    expect(completions).toEqual([])

    // 2. Allow open, swap Drawer -> Dialog, verify actionsRef stays valid and preventUnmountOnClose + unmount works
    vetoOpen = false
    await page.getByTestId("actions-trigger").click()
    await expect.element(page.getByText("Actions Drawer")).toBeVisible()
    await expect.poll(() => completions.length, { timeout: 2000 }).toBe(1)

    await page.viewport(1024, 760)
    await expect.element(page.getByText("Actions Dialog")).toBeVisible()
    expect(actionsRef.current).not.toBeNull()

    // Veto close -> stays open
    vetoClose = true
    actionsRef.current!.close()
    await sleep(100)
    await expect.element(page.getByText("Actions Dialog")).toBeVisible()

    // Allow close with actionsRef.current.preventUnmountOnClose() -> stays mounted until unmount()
    vetoClose = false
    actionsRef.current!.preventUnmountOnClose()
    actionsRef.current!.close()
    await sleep(300)
    expect(
      document.querySelector('[data-slot="dialog-content"]'),
    ).not.toBeNull()
    expect(completions).toEqual([true])

    actionsRef.current!.unmount()
    await expect
      .poll(() => document.querySelector('[data-slot="dialog-content"]'), {
        timeout: 1500,
      })
      .toBeNull()
    await expect.poll(() => completions.length, { timeout: 1500 }).toBe(2)
    expect(completions).toEqual([true, false])

    // 3. details.preventUnmountOnClose() followed by swap defers complete(false) until unmount()
    completions.length = 0
    preventViaDetails = true
    await page.getByTestId("actions-trigger").click()
    await expect.element(page.getByText("Actions Dialog")).toBeVisible()
    await expect.poll(() => completions.length, { timeout: 1500 }).toBe(1)

    actionsRef.current!.close()
    await sleep(150)
    await page.viewport(400, 760)
    await sleep(150)
    expect(completions).toEqual([true])
    actionsRef.current!.unmount()
    await expect.poll(() => completions.length, { timeout: 1500 }).toBe(2)
    expect(completions).toEqual([true, false])

    expect(rootCloses).toHaveBeenCalledTimes(2)
    await first.unmount()

    // 4. Controlled open symmetry (§8)
    await page.viewport(1024, 760)
    const controlledOpenChanges: boolean[] = []
    let draftResetCount = 0

    function ControlledSymmetryHarness() {
      const [open, setOpen] = useState(true)
      const [refuseDismiss, setRefuseDismiss] = useState(true)
      const [draft, setDraft] = useState("unsaved-edit")
      const prevOpenRef = useRef(open)

      useEffect(() => {
        if (prevOpenRef.current && !open) {
          draftResetCount += 1
          setDraft("")
        }
        prevOpenRef.current = open
      }, [open])

      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        open,
        onOpenChange: (next) => {
          controlledOpenChanges.push(next)
          if (!next && refuseDismiss) {
            return
          }
          setOpen(next)
        },
      })

      return (
        <div>
          <button
            type="button"
            data-testid="force-external-close"
            onClick={() => setOpen(false)}
          >
            External Close
          </button>
          <button
            type="button"
            data-testid="allow-dismiss"
            onClick={() => setRefuseDismiss(false)}
          >
            Allow Dismiss
          </button>
          <span data-testid="draft-value">{draft}</span>
          <Dialog {...overlay.getRootProps()}>
            <DialogContent {...overlay.getContentProps()}>
              <DialogHeader>
                <DialogTitle>Controlled Dialog</DialogTitle>
                <DialogDescription>Controlled symmetry</DialogDescription>
              </DialogHeader>
              <input
                data-testid="draft-input"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
            </DialogContent>
          </Dialog>
        </div>
      )
    }

    await render(
      <StrictMode>
        <ControlledSymmetryHarness />
      </StrictMode>,
    )

    await expect
      .element(page.getByTestId("draft-input"))
      .toHaveValue("unsaved-edit")

    // Dismissal refused by parent -> draft preserved, draftResetCount === 0
    await userEvent.keyboard("{Escape}")
    await sleep(120)
    expect(controlledOpenChanges).toEqual([false])
    expect(draftResetCount).toBe(0)
    await expect
      .element(page.getByTestId("draft-input"))
      .toHaveValue("unsaved-edit")

    // External open: true -> false resets draft once silently with 0 extra onOpenChange calls
    document
      .querySelector<HTMLButtonElement>('[data-testid="force-external-close"]')!
      .click()
    await expect.poll(() => draftResetCount).toBe(1)
    await expect.element(page.getByTestId("draft-value")).toHaveTextContent("")
    expect(controlledOpenChanges).toEqual([false])
  })

  it("AC4b: guards mixed trap-focus Dialog -> Drawer stacks with 0 portal scans", async () => {
    await page.viewport(1280, 800)

    for (const mode of ["nested", "sibling"] as const) {
      let portalScanCalls = 0
      const origQsa = document.querySelectorAll.bind(document)
      const qsaSpy = vi
        .spyOn(document, "querySelectorAll")
        .mockImplementation(((selector: string) => {
          if (selector.includes("data-base-ui-portal")) {
            portalScanCalls += 1
          }
          return origQsa(selector)
        }) as typeof document.querySelectorAll)

      function MixedStackHarness() {
        const [outerOpen, setOuterOpen] = useState(true)
        const [innerOpen, setInnerOpen] = useState(false)
        const outerPopupRef = useRef<HTMLDivElement | null>(null)

        useOverlayOutsideDismiss({
          open: outerOpen,
          modal: "trap-focus",
          popupRef: outerPopupRef,
          onOpenChange: (next) => {
            setOuterOpen(next)
          },
        })

        const innerDrawer = (
          <Drawer
            open={innerOpen}
            onOpenChange={setInnerOpen}
            modal="trap-focus"
          >
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>Inner Trap Drawer</DrawerTitle>
                <DrawerDescription>Inner drawer</DrawerDescription>
              </DrawerHeader>
            </DrawerContent>
          </Drawer>
        )

        return (
          <div>
            <button
              type="button"
              data-testid={`outside-btn-${mode}`}
              onPointerDown={(e) => {
                e.stopPropagation()
              }}
            >
              Outside StopProp
            </button>
            <Dialog
              open={outerOpen}
              onOpenChange={setOuterOpen}
              modal="trap-focus"
            >
              <DialogContent
                ref={outerPopupRef}
                data-non-modal=""
                data-testid={`outer-dialog-${mode}`}
              >
                <DialogHeader>
                  <DialogTitle>Outer Trap Dialog</DialogTitle>
                  <DialogDescription>Outer dialog</DialogDescription>
                </DialogHeader>
                <button
                  type="button"
                  data-testid={`open-inner-${mode}`}
                  onClick={() => setInnerOpen(true)}
                >
                  Open Inner Drawer
                </button>
                {mode === "nested" ? innerDrawer : null}
              </DialogContent>
            </Dialog>
            {mode === "sibling" ? innerDrawer : null}
          </div>
        )
      }

      const mounted = await render(
        <StrictMode>
          <MixedStackHarness />
        </StrictMode>,
      )

      try {
        await expect
          .element(page.getByTestId(`outer-dialog-${mode}`))
          .toBeVisible()
        // Option 2 CSS must hide stock dialog-overlay when data-non-modal is set
        const backdrop = document.querySelector('[data-slot="dialog-overlay"]')
        expect(backdrop).not.toBeNull()
        expect(getComputedStyle(backdrop!).display).toBe("none")

        // Open inner Drawer(trap-focus)
        await page.getByTestId(`open-inner-${mode}`).click()
        await expect.element(page.getByText("Inner Trap Drawer")).toBeVisible()
        await waitForFrames(2)

        portalScanCalls = 0

        // First outside click (even with stopPropagation): dismisses ONLY inner Drawer, outer Dialog stays open!
        await page.getByTestId(`outside-btn-${mode}`).click()
        await expect
          .poll(
            () =>
              document.querySelector('[data-slot="drawer-popup"][data-open]'),
            { timeout: 2000 },
          )
          .toBeNull()
        expect(
          document.querySelector('[data-slot="dialog-content"][data-open]'),
        ).not.toBeNull()
        await expect
          .element(page.getByRole("dialog", { name: "Outer Trap Dialog" }))
          .toBeVisible()
        expect(portalScanCalls).toBe(0)

        // Second outside click: dismisses outer Dialog!
        await page.getByTestId(`outside-btn-${mode}`).click()
        await expect
          .poll(
            () =>
              document.querySelector('[data-slot="dialog-content"][data-open]'),
            { timeout: 1500 },
          )
          .toBeNull()
        expect(portalScanCalls).toBe(0)
      } finally {
        qsaSpy.mockRestore()
        await mounted.unmount()
      }
    }
  })

  it("AC5: composes useAdaptiveSelection<T> cleanly over unmodified stock Tabs and Accordion across viewports", async () => {
    await page.viewport(1024, 760)
    const consoleErrors: string[] = []
    const errSpy = vi
      .spyOn(console, "error")
      .mockImplementation((...args: unknown[]) => {
        consoleErrors.push(args.map(String).join(" "))
      })

    function SelectionHarness() {
      const [compact, setCompact] = useState(false)
      const selection = useAdaptiveSelection<"account" | "billing">({
        defaultValue: "account",
        multiPolicy: "preserve-on-return",
      })

      return (
        <div>
          <button
            type="button"
            data-testid="toggle-compact"
            onClick={() => setCompact((prev) => !prev)}
          >
            Toggle Compact
          </button>
          {compact ? (
            <Accordion {...selection.getAccordionProps()}>
              <AccordionItem value="account">
                <AccordionTrigger data-testid="acc-account">
                  Account
                </AccordionTrigger>
                <AccordionContent>Account accordion body</AccordionContent>
              </AccordionItem>
              <AccordionItem value="billing">
                <AccordionTrigger data-testid="acc-billing">
                  Billing
                </AccordionTrigger>
                <AccordionContent>Billing accordion body</AccordionContent>
              </AccordionItem>
            </Accordion>
          ) : (
            <Tabs {...selection.getTabsProps()}>
              <TabsList>
                <TabsTrigger value="account" data-testid="tab-account">
                  Account
                </TabsTrigger>
                <TabsTrigger value="billing" data-testid="tab-billing">
                  Billing
                </TabsTrigger>
              </TabsList>
              <TabsContent value="account">Account tab body</TabsContent>
              <TabsContent value="billing">Billing tab body</TabsContent>
            </Tabs>
          )}
        </div>
      )
    }

    try {
      await render(
        <StrictMode>
          <SelectionHarness />
        </StrictMode>,
      )

      await expect.element(page.getByText("Account tab body")).toBeVisible()
      await page.getByTestId("tab-billing").click()
      await expect.element(page.getByText("Billing tab body")).toBeVisible()

      // Switch to Accordion -> preserve-on-return kept BOTH Account and Billing expanded
      await page.getByTestId("toggle-compact").click()
      await expect
        .element(page.getByText("Account accordion body"))
        .toBeVisible()
      await expect
        .element(page.getByText("Billing accordion body"))
        .toBeVisible()

      // Collapse Account first (Billing stays open as primary), then collapse Billing (all collapsed)
      await page.getByTestId("acc-account").click()
      await page.getByTestId("acc-billing").click()
      await waitForFrames(2)

      // Switch back to Tabs -> keep-last keeps last active Billing panel open (never empty!)
      await page.getByTestId("toggle-compact").click()
      await expect.element(page.getByText("Billing tab body")).toBeVisible()

      expect(consoleErrors).toEqual([])
    } finally {
      errSpy.mockRestore()
    }
  })

  it.each([true, false])(
    "matches modal isolation and detached Surface metadata, explicit map %s",
    async (explicit) => {
      await page.viewport(1440, 800)
      const handle = createAdaptiveOverlayHandle()
      function ModalHarness() {
        const o = useAdaptiveOverlay({
          handle,
          defaultOpen: true,
          responsive: explicit
            ? { base: "drawer-left", md: "dialog" }
            : undefined,
          modal: { drawer: true, dialog: false },
        })
        return (
          <>
            <button
              data-testid="outside"
              data-surface={o.surface}
              data-edge={o.edge}
              data-modal={String(o.modal)}
            >
              Outside
            </button>
            <Adaptive
              overlay={o}
              base={
                <Drawer {...o.root} swipeDirection={o.drawerSwipeDirection}>
                  <DrawerContent {...o.content}>
                    <DrawerTitle>Narrow</DrawerTitle>
                    <DrawerDescription>Settings</DrawerDescription>
                  </DrawerContent>
                </Drawer>
              }
              md={
                <Dialog {...o.root}>
                  <DialogContent {...o.content}>
                    <DialogTitle>Wide</DialogTitle>
                    <DialogDescription>Settings</DialogDescription>
                  </DialogContent>
                </Dialog>
              }
            />
          </>
        )
      }
      await render(
        <StrictMode>
          <ModalHarness />
        </StrictMode>,
      )
      const outside = page.getByTestId("outside").element()
      for (const width of [1440, 390, 1440, 390]) {
        await page.viewport(width, 800)
        const narrow = width < 768
        const surface = narrow ? "drawer" : "dialog"
        const edge = narrow ? (explicit ? "left" : "bottom") : null
        await expect
          .element(
            page.getByRole("dialog", { name: narrow ? "Narrow" : "Wide" }),
          )
          .toBeVisible()
        await waitForFrames()
        expect(outside).toHaveAttribute("data-surface", surface)
        expect(outside.getAttribute("data-edge")).toBe(edge)
        expect(outside).toHaveAttribute("data-modal", String(narrow))
        expect(handle.getSurfaceSnapshot()).toEqual({
          activeSurface: surface,
          activeEdge: edge,
        })
        expect(Boolean(outside.closest('[inert], [aria-hidden="true"]'))).toBe(
          narrow,
        )
      }
    },
  )

  it("opens on the incoming branch when the breakpoint opens a controlled overlay", async () => {
    await page.viewport(390, 800)
    function OpenAtDesktop() {
      const open = useBreakpointValue({ base: false, md: true })
      const o = useAdaptiveOverlay({ open })
      return (
        <Adaptive
          overlay={o}
          base={
            <Drawer {...o.root}>
              <DrawerContent {...o.content}>
                <DrawerTitle>Narrow</DrawerTitle>
                <DrawerDescription>Settings</DrawerDescription>
              </DrawerContent>
            </Drawer>
          }
          md={
            <Dialog {...o.root}>
              <DialogContent {...o.content}>
                <DialogTitle>Wide</DialogTitle>
                <DialogDescription>Settings</DialogDescription>
              </DialogContent>
            </Dialog>
          }
        />
      )
    }
    await render(
      <StrictMode>
        <OpenAtDesktop />
      </StrictMode>,
    )
    for (const width of [1440, 390, 1440]) {
      await page.viewport(width, 800)
      await waitForFrames(3)
      if (width > 768) {
        expect(
          page.getByRole("dialog", { name: "Wide" }).query(),
        ).not.toBeNull()
      } else {
        await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
      }
    }
  })

  it.each(["veto", "ignore", "accept"])(
    "requests closure only when no sibling can host the session (%s)",
    async (mode) => {
      await page.viewport(390, 844)
      const requests = vi.fn()
      const closed = vi.fn()
      function Host() {
        const [open, setOpen] = useState(true)
        const o = useAdaptiveOverlay({
          open,
          onOpenChange(next, details) {
            requests()
            if (mode === "veto") details.cancel()
            if (mode === "accept") setOpen(next)
          },
          onOpenChangeComplete(next) {
            if (!next) closed()
          },
        })
        return (
          <>
            <Adaptive
              overlay={o}
              base={
                <Drawer {...o.root}>
                  <DrawerContent {...o.content}>
                    <DrawerTitle>Small</DrawerTitle>
                    <DrawerDescription>Settings</DrawerDescription>
                  </DrawerContent>
                </Drawer>
              }
              md={null}
            />
            <Adaptive
              overlay={o}
              md={
                <Dialog {...o.root}>
                  <DialogContent {...o.content}>
                    <DialogTitle>Medium</DialogTitle>
                    <DialogDescription>Settings</DialogDescription>
                    <input aria-label="Owner" />
                  </DialogContent>
                </Dialog>
              }
              lg={null}
            />
          </>
        )
      }
      await render(
        <StrictMode>
          <Host />
        </StrictMode>,
      )
      await expect
        .element(page.getByRole("dialog", { name: "Small" }))
        .toBeVisible()
      await page.viewport(800, 844)
      const owner = page.getByRole("textbox", { name: "Owner" })
      await owner.fill("Ada")
      expect(requests).not.toHaveBeenCalled()
      await page.viewport(1024, 844)
      await waitForFrames(3)
      expect(requests).toHaveBeenCalledTimes(1)
      if (mode === "accept") {
        await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
        expect(closed).toHaveBeenCalledTimes(1)
      } else {
        await expect.element(owner).toHaveValue("Ada")
        await owner.fill("Lynn")
        expect(closed).not.toHaveBeenCalled()
      }
      await page.viewport(800, 844)
      await waitForFrames(3)
      expect(requests).toHaveBeenCalledTimes(1)
      if (mode === "accept") expect(owner.query()).toBeNull()
      else await expect.element(owner).toHaveValue("Lynn")
    },
  )

  it("AC6: survives live open Surface Swap via Cas 2 <Adaptive overlay={overlay}> with direct {...overlay.root/trigger/content} spreads", async () => {
    await page.viewport(400, 760)
    const completions: boolean[] = []

    function CleanAdaptiveOverlayHarness() {
      const overlay = useAdaptiveOverlay({
        responsive: { base: "drawer", md: "dialog" },
        onOpenChangeComplete: (open) => {
          completions.push(open)
        },
      })

      return (
        <Adaptive
          overlay={overlay}
          base={
            <Drawer
              {...overlay.root}
              swipeDirection={overlay.drawerSwipeDirection}
            >
              <DrawerTrigger
                {...overlay.trigger}
                data-testid="cas2-trigger-drawer"
              >
                Open Cas 2
              </DrawerTrigger>
              <DrawerContent {...overlay.content}>
                <DrawerHeader>
                  <DrawerTitle>Cas 2 Drawer</DrawerTitle>
                  <DrawerDescription>Clean Drawer DX</DrawerDescription>
                </DrawerHeader>
                <input autoFocus data-testid="cas2-drawer-input" />
              </DrawerContent>
            </Drawer>
          }
          md={
            <Dialog {...overlay.root}>
              <DialogTrigger
                {...overlay.trigger}
                data-testid="cas2-trigger-dialog"
              >
                Open Cas 2
              </DialogTrigger>
              <DialogContent {...overlay.content}>
                <DialogHeader>
                  <DialogTitle>Cas 2 Dialog</DialogTitle>
                  <DialogDescription>Clean Dialog DX</DialogDescription>
                </DialogHeader>
                <input autoFocus data-testid="cas2-dialog-input" />
              </DialogContent>
            </Dialog>
          }
        />
      )
    }

    await render(
      <StrictMode>
        <CleanAdaptiveOverlayHarness />
      </StrictMode>,
    )

    // Open on base (<Drawer>)
    const drawerTrigger = document.querySelector<HTMLButtonElement>(
      '[data-testid="cas2-trigger-drawer"]',
    )!
    drawerTrigger.focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(page.getByText("Cas 2 Drawer")).toBeVisible()
    await expect.poll(() => completions.length, { timeout: 2500 }).toBe(1)
    expect(completions).toEqual([true])

    // Live open swap Drawer -> Dialog via <Adaptive overlay={overlay}>
    await page.viewport(1024, 760)
    await expect.element(page.getByText("Cas 2 Dialog")).toBeVisible()
    await sleep(120)
    expect(
      document
        .querySelector('[data-slot="dialog-content"]')
        ?.hasAttribute("data-adaptive-swapped"),
    ).toBe(true)
    // Departing Drawer must NOT steal focus away from arriving Dialog
    expect(
      document
        .querySelector('[data-slot="dialog-content"]')
        ?.contains(document.activeElement),
    ).toBe(true)
    expect(completions).toEqual([true])

    // Live open swap Dialog -> Drawer
    await page.viewport(400, 760)
    await expect.element(page.getByText("Cas 2 Drawer")).toBeVisible()
    await sleep(120)
    expect(
      document
        .querySelector('[data-slot="drawer-popup"]')
        ?.hasAttribute("data-adaptive-swapped"),
    ).toBe(true)
    expect(
      document
        .querySelector('[data-slot="drawer-popup"]')
        ?.contains(document.activeElement),
    ).toBe(true)
    expect(completions).toEqual([true])

    // Escape closes cleanly with exactly 1 false completion
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => completions.length, { timeout: 2500 }).toBe(2)
    expect(completions).toEqual([true, false])
  })
})
