import { StrictMode, useCallback, useRef, useState } from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Drilldown,
  DrilldownBack,
  DrilldownHeader,
  DrilldownTitle,
  DrilldownTrigger,
  DrilldownView,
  useDrilldownContext,
} from "@/components/ui/shadcn-extended/drilldown"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useDrilldown } from "@/hooks/use-drilldown"
import { DrilldownDemo } from "../../../registry/shadcn/examples/overlays/drilldown-demo"
import { runAxe } from "../../setup/axe"
import { emulateReducedMotion } from "../../setup/browser-helpers"

type DemoView = "root" | "notifications" | "quiet-hours" | "security"

function SettingsViews({
  controller,
}: {
  readonly controller?: ReturnType<typeof useDrilldown<DemoView>>
}) {
  return (
    <Drilldown
      {...(controller ? { controller } : { defaultView: "root" as const })}
    >
      <DrilldownView id="root">
        <div className="flex flex-col gap-1">
          <DrilldownTrigger to="notifications">Notifications</DrilldownTrigger>
          <DrilldownTrigger to="security">Security</DrilldownTrigger>
        </div>
      </DrilldownView>
      <DrilldownView
        id="notifications"
        title="Notifications"
        description="Alert delivery preferences"
        backLabel="Settings"
      >
        <div className="flex flex-col gap-1">
          <DrilldownTrigger to="quiet-hours">Quiet Hours</DrilldownTrigger>
        </div>
      </DrilldownView>
      <DrilldownView
        id="quiet-hours"
        title="Quiet Hours"
        description="Overnight mute schedule"
        backLabel="Notifications"
      >
        <p className="px-3 text-sm text-muted-foreground">
          Muted between 22:00 and 07:00.
        </p>
      </DrilldownView>
      <DrilldownView id="security" title="Security" backLabel="Settings">
        <p className="px-3 text-sm text-muted-foreground">
          Passkey enforcement enabled.
        </p>
      </DrilldownView>
    </Drilldown>
  )
}

afterEach(async () => {
  document.documentElement.dir = "ltr"
  await page.viewport(1280, 900)
})

describe("Drilldown browser contracts", () => {
  it("pops depth 2 -> 1 -> 0 -> close on Escape inside stock Dialog and restores focus", async () => {
    await page.viewport(1280, 900)

    function DialogHarness() {
      const [open, setOpen] = useState(false)
      const drilldown = useDrilldown<DemoView>({ defaultView: "root" })

      return (
        <Dialog {...drilldown.bindOverlay({ open, onOpenChange: setOpen })}>
          <DialogTrigger render={<Button variant="outline" />}>
            Open Dialog Settings
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Dialog Settings</DialogTitle>
              <DialogDescription>Multi-level dialog views</DialogDescription>
            </DialogHeader>
            <SettingsViews controller={drilldown} />
          </DialogContent>
        </Dialog>
      )
    }

    const view = await render(
      <StrictMode>
        <DialogHarness />
      </StrictMode>,
    )

    await page.getByRole("button", { name: "Open Dialog Settings" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Dialog Settings" }))
      .toBeVisible()

    await page.getByRole("button", { name: "Notifications" }).click()
    const backToSettings = page.getByRole("button", { name: "Settings" })
    await expect.element(backToSettings).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(backToSettings.element())

    // Verify >= 44x44px coarse-pointer safe Back touch target
    const backRect = backToSettings.element().getBoundingClientRect()
    expect(backRect.width).toBeGreaterThanOrEqual(44)
    expect(backRect.height).toBeGreaterThanOrEqual(44)

    await page.getByRole("button", { name: "Quiet Hours" }).click()
    const backToNotifications = page.getByRole("button", {
      name: "Notifications",
    })
    await expect.element(backToNotifications).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(backToNotifications.element())

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    await userEvent.keyboard("{Escape}")
    const quietTrigger = page.getByRole("button", { name: "Quiet Hours" })
    await expect.element(quietTrigger).toBeVisible()
    await expect
      .element(page.getByRole("dialog", { name: "Dialog Settings" }))
      .toBeVisible()
    await expect.poll(() => document.activeElement).toBe(quietTrigger.element())

    await userEvent.keyboard("{Escape}")
    const notificationsTrigger = page.getByRole("button", {
      name: "Notifications",
    })
    await expect.element(notificationsTrigger).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(notificationsTrigger.element())

    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Dialog Settings" }))
      .not.toBeInTheDocument()

    await view.unmount()
  })

  it("navigates forward and pops back via Back button inside stock Sheet with focus restoration", async () => {
    await page.viewport(1024, 768)

    function SheetHarness() {
      const [open, setOpen] = useState(false)
      const drilldown = useDrilldown<DemoView>({ defaultView: "root" })

      return (
        <Sheet {...drilldown.bindOverlay({ open, onOpenChange: setOpen })}>
          <SheetTrigger render={<Button variant="outline" />}>
            Open Sheet Settings
          </SheetTrigger>
          <SheetContent side="right">
            <SheetHeader>
              <SheetTitle>Sheet Settings</SheetTitle>
              <SheetDescription>Multi-level sheet views</SheetDescription>
            </SheetHeader>
            <div className="px-4">
              <SettingsViews controller={drilldown} />
            </div>
          </SheetContent>
        </Sheet>
      )
    }

    const view = await render(<SheetHarness />)

    await page.getByRole("button", { name: "Open Sheet Settings" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Sheet Settings" }))
      .toBeVisible()

    await page.getByRole("button", { name: "Notifications" }).click()
    const backBtn = page.getByRole("button", { name: "Settings" })
    await expect.element(backBtn).toBeVisible()
    await expect.poll(() => document.activeElement).toBe(backBtn.element())

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    await backBtn.click()
    const notificationsTrigger = page.getByRole("button", {
      name: "Notifications",
    })
    await expect.element(notificationsTrigger).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(notificationsTrigger.element())

    await view.unmount()
  })

  it("pops 1 level on Escape inside stock Drawer and resets to root after close animation", async () => {
    await page.viewport(390, 844)

    function DrawerHarness() {
      const [open, setOpen] = useState(false)
      const drilldown = useDrilldown<DemoView>({ defaultView: "root" })

      return (
        <Drawer
          {...drilldown.bindOverlay({ open, onOpenChange: setOpen })}
          swipeDirection="down"
        >
          <DrawerTrigger render={<Button variant="outline" />}>
            Open Drawer Settings
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Drawer Settings</DrawerTitle>
              <DrawerDescription>Multi-level drawer views</DrawerDescription>
            </DrawerHeader>
            <div className="p-4">
              <SettingsViews controller={drilldown} />
            </div>
            <DrawerFooter>
              <DrawerClose render={<Button variant="outline" />}>
                Done
              </DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      )
    }

    const view = await render(<DrawerHarness />)

    await page.getByRole("button", { name: "Open Drawer Settings" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Settings" }))
      .toBeVisible()

    await page.getByRole("button", { name: "Notifications" }).click()
    await page.getByRole("button", { name: "Quiet Hours" }).click()
    await expect
      .element(page.getByText("Muted between 22:00 and 07:00."))
      .toBeVisible()

    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("button", { name: "Quiet Hours" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Settings" }))
      .toBeVisible()

    await page.getByRole("button", { name: "Done" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Settings" }))
      .not.toBeInTheDocument()

    await page.getByRole("button", { name: "Open Drawer Settings" }).click()
    await expect
      .element(page.getByRole("button", { name: "Notifications" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("button", { name: "Security" }))
      .toBeVisible()

    await view.unmount()
  })

  it("works inline inside a Card without any overlay and supports RTL chevrons", async () => {
    await page.viewport(800, 600)
    document.documentElement.dir = "rtl"

    const view = await render(
      <main className="p-4">
        <Card className="max-w-sm">
          <CardHeader>
            <CardTitle>
              <h1>Inline Settings</h1>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <SettingsViews />
          </CardContent>
        </Card>
      </main>,
    )

    const drilldownEl = document.querySelector<HTMLElement>(
      '[data-slot="drilldown"]',
    )
    expect(drilldownEl?.getAttribute("data-depth")).toBe("0")
    expect(drilldownEl?.getAttribute("data-view")).toBe("root")

    await page.getByRole("button", { name: "Notifications" }).click()
    expect(drilldownEl?.getAttribute("data-depth")).toBe("1")
    expect(drilldownEl?.getAttribute("data-view")).toBe("notifications")
    expect(drilldownEl?.getAttribute("data-direction")).toBe("forward")

    const backBtn = page.getByRole("button", { name: "Settings" })
    await expect.poll(() => document.activeElement).toBe(backBtn.element())
    const chevronSvg = backBtn.element().querySelector("svg")
    expect(chevronSvg?.getAttribute("aria-hidden")).toBe("true")
    const chevronStyle = getComputedStyle(chevronSvg!)
    expect(chevronStyle.rotate).toBe("180deg")

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    await backBtn.click()
    expect(drilldownEl?.getAttribute("data-depth")).toBe("0")
    expect(drilldownEl?.getAttribute("data-direction")).toBe("back")
    const notificationsTrigger = page.getByRole("button", {
      name: "Notifications",
    })
    await expect
      .poll(() => document.activeElement)
      .toBe(notificationsTrigger.element())

    await view.unmount()
  })

  it("preserves depth 1 and Escape popping across live Adaptive Drawer -> Dialog Surface Swap", async () => {
    await page.viewport(390, 844)

    function AdaptiveSwapHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "drawer", lg: "dialog" },
      })
      const drilldown = useDrilldown<DemoView>({ defaultView: "root" })
      const rootProps = drilldown.bindOverlay(overlay.root)

      return (
        <Adaptive
          overlay={overlay}
          base={
            <Drawer
              {...rootProps}
              swipeDirection={overlay.drawerSwipeDirection}
            >
              <DrawerTrigger
                {...overlay.trigger}
                render={<Button variant="outline" />}
              >
                Open Adaptive Settings
              </DrawerTrigger>
              <DrawerContent {...overlay.content}>
                <DrawerHeader>
                  <DrawerTitle>Adaptive Drawer Settings</DrawerTitle>
                  <DrawerDescription>Mobile surface</DrawerDescription>
                </DrawerHeader>
                <div className="p-4">
                  <SettingsViews controller={drilldown} />
                </div>
              </DrawerContent>
            </Drawer>
          }
          lg={
            <Dialog {...rootProps}>
              <DialogTrigger
                {...overlay.trigger}
                render={<Button variant="outline" />}
              >
                Open Adaptive Settings
              </DialogTrigger>
              <DialogContent {...overlay.content}>
                <DialogHeader>
                  <DialogTitle>Adaptive Dialog Settings</DialogTitle>
                  <DialogDescription>Desktop surface</DialogDescription>
                </DialogHeader>
                <SettingsViews controller={drilldown} />
              </DialogContent>
            </Dialog>
          }
        />
      )
    }

    const view = await render(
      <StrictMode>
        <AdaptiveSwapHarness />
      </StrictMode>,
    )

    await page.getByRole("button", { name: "Open Adaptive Settings" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Drawer Settings" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Notifications" }).click()
    await expect
      .element(page.getByRole("button", { name: "Quiet Hours" }))
      .toBeVisible()

    await page.viewport(1280, 900)
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Dialog Settings" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("button", { name: "Quiet Hours" }))
      .toBeVisible()
    expect(
      document
        .querySelector('[data-slot="drilldown-view"]')
        ?.getAttribute("data-depth"),
    ).toBe("1")

    const quiet = page.getByRole("button", { name: "Quiet Hours" })
    await quiet.click()
    const back = page.getByRole("button", { name: "Notifications" })
    await expect.element(back).toHaveFocus()
    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Drawer Settings" }))
      .toBeVisible()
    await expect.element(back).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    await expect.element(quiet).toHaveFocus()
    await page.viewport(1280, 900)
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Dialog Settings" }))
      .toBeVisible()
    await expect.element(quiet).toHaveFocus()

    // Escape on incoming Dialog pops depth 1 -> depth 0 and restores focus via fallback selector
    await userEvent.keyboard("{Escape}")
    const notificationsTrigger = page.getByRole("button", {
      name: "Notifications",
    })
    await expect.element(notificationsTrigger).toBeVisible()
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Dialog Settings" }))
      .toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(notificationsTrigger.element())

    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Dialog Settings" }))
      .not.toBeInTheDocument()

    await view.unmount()
  })

  it("renders a surface-neutral header, suppresses pointer-only focus rings while keeping keyboard rings, and animates forward/back transitions", async () => {
    await page.viewport(390, 844)

    function DrawerMotionHarness() {
      const [open, setOpen] = useState(false)
      const drilldown = useDrilldown<DemoView>({ defaultView: "root" })

      return (
        <Drawer
          {...drilldown.bindOverlay({ open, onOpenChange: setOpen })}
          swipeDirection="down"
        >
          <DrawerTrigger render={<Button variant="outline" />}>
            Open Animated Drawer
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Animated Settings</DrawerTitle>
              <DrawerDescription>Nested-drawer motion check</DrawerDescription>
            </DrawerHeader>
            <div className="p-4 pt-2">
              <SettingsViews controller={drilldown} />
            </div>
          </DrawerContent>
        </Drawer>
      )
    }

    const view = await render(
      <StrictMode>
        <DrawerMotionHarness />
      </StrictMode>,
    )

    await page.getByRole("button", { name: "Open Animated Drawer" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Animated Settings" }))
      .toBeVisible()

    // Initial mount (direction="idle") must not run a slide animation on the root view
    const initialView = document.querySelector<HTMLElement>(
      '[data-slot="drilldown-view"]',
    )
    expect(initialView?.getAnimations()).toEqual([])

    // Pointer click -> forward transition animates view, header inherits surface (transparent), pointer focus marker set
    await page.getByRole("button", { name: "Notifications" }).click()
    const backBtn = page.getByRole("button", { name: "Settings" })
    await expect.element(backBtn).toBeVisible()
    await expect.poll(() => document.activeElement).toBe(backBtn.element())
    expect(backBtn.element().hasAttribute("data-drilldown-pointer-focus")).toBe(
      true,
    )

    const headerEl = document.querySelector<HTMLElement>(
      '[data-slot="drilldown-header"]',
    )
    expect(headerEl).not.toBeNull()
    expect(getComputedStyle(headerEl!).backgroundColor).toBe("rgba(0, 0, 0, 0)")

    const forwardView = document.querySelector<HTMLElement>(
      '[data-slot="drilldown-view"]',
    )
    expect(forwardView?.getAttribute("data-direction")).toBe("forward")
    expect(forwardView?.getAnimations().length ?? 0).toBeGreaterThan(0)

    await userEvent.keyboard("{Escape}")
    const notificationsTrigger = page.getByRole("button", {
      name: "Notifications",
    })
    await expect.element(notificationsTrigger).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(notificationsTrigger.element())
    expect(
      notificationsTrigger
        .element()
        .hasAttribute("data-drilldown-pointer-focus"),
    ).toBe(false)

    // Keyboard Enter -> forward focus keeps keyboard focus ring visible (no pointer suppression)
    await userEvent.keyboard("{Enter}")
    const keyboardBackBtn = page.getByRole("button", { name: "Settings" })
    await expect.element(keyboardBackBtn).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(keyboardBackBtn.element())
    expect(
      keyboardBackBtn.element().hasAttribute("data-drilldown-pointer-focus"),
    ).toBe(false)

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    await view.unmount()
  })

  it("retreats orphaned standalone DrilldownViews cleanly under StrictMode while leaving custom non-DrilldownView children intact", async () => {
    function OrphanHarness({
      includeNotifications,
      includeQuiet,
    }: {
      readonly includeNotifications: boolean
      readonly includeQuiet: boolean
    }) {
      return (
        <Drilldown defaultView="root">
          <DrilldownView id="root">
            <DrilldownTrigger to="notifications">
              Notifications
            </DrilldownTrigger>
          </DrilldownView>
          {includeNotifications ? (
            <DrilldownView id="notifications" title="Notifications">
              <DrilldownTrigger to="quiet-hours">Quiet Hours</DrilldownTrigger>
            </DrilldownView>
          ) : null}
          {includeQuiet ? (
            <DrilldownView id="quiet-hours" title="Quiet Hours">
              <p>Muted overnight</p>
            </DrilldownView>
          ) : null}
        </Drilldown>
      )
    }

    const view = await render(
      <StrictMode>
        <OrphanHarness includeNotifications includeQuiet />
      </StrictMode>,
    )

    await page.getByRole("button", { name: "Notifications" }).click()
    await page.getByRole("button", { name: "Quiet Hours" }).click()
    await expect.element(page.getByText("Muted overnight")).toBeVisible()

    // Removing the depth-2 view must retreat ONCE to depth 1 (not double-pop to root under StrictMode)
    await view.rerender(
      <StrictMode>
        <OrphanHarness includeNotifications includeQuiet={false} />
      </StrictMode>,
    )
    await expect
      .element(page.getByRole("button", { name: "Quiet Hours" }))
      .toBeVisible()
    expect(
      document
        .querySelector('[data-slot="drilldown"]')
        ?.getAttribute("data-depth"),
    ).toBe("1")

    // Removing the depth-1 view retreats cleanly to root
    await view.rerender(
      <StrictMode>
        <OrphanHarness includeNotifications={false} includeQuiet={false} />
      </StrictMode>,
    )
    await expect
      .element(page.getByRole("button", { name: "Notifications" }))
      .toBeVisible()
    expect(
      document
        .querySelector('[data-slot="drilldown"]')
        ?.getAttribute("data-depth"),
    ).toBe("0")
    await view.unmount()

    // Custom non-DrilldownView children must NEVER auto-retreat
    function CustomChildrenHarness() {
      const drilldown = useDrilldown<"root" | "detail">({ defaultView: "root" })
      return (
        <Drilldown controller={drilldown}>
          {drilldown.currentView === "root" ? (
            <Button onClick={() => drilldown.push("detail")}>
              Open Detail
            </Button>
          ) : (
            <div>
              <p>Custom Detail Screen</p>
              <output data-testid="custom-depth">{drilldown.depth}</output>
            </div>
          )}
        </Drilldown>
      )
    }

    const customView = await render(
      <StrictMode>
        <CustomChildrenHarness />
      </StrictMode>,
    )
    await page.getByRole("button", { name: "Open Detail" }).click()
    await expect.element(page.getByText("Custom Detail Screen")).toBeVisible()
    await expect
      .element(page.getByTestId("custom-depth"))
      .toHaveTextContent("1")
    await customView.unmount()

    // Controlled external jumps to orphaned views retreat accurately without stale-ref deadlock or over-retreat
    const controlledStackChanges = vi.fn()
    function ControlledJumpHarness({
      acceptChanges = true,
    }: {
      readonly acceptChanges?: boolean
    }) {
      const [stack, setStack] = useState<readonly string[]>(["root"])
      const drilldown = useDrilldown<string>({
        defaultView: "root",
        stack,
        onStackChange(next) {
          controlledStackChanges(next)
          if (acceptChanges) {
            setStack(next)
          }
        },
      })
      return (
        <div>
          <Drilldown controller={drilldown}>
            <DrilldownView id="root">
              <p>Controlled Root</p>
            </DrilldownView>
            <DrilldownView id="a" title="Section A">
              <p>Controlled Section A</p>
            </DrilldownView>
          </Drilldown>
          <Button onClick={() => setStack(["root", "missing"])}>
            Jump Root Missing
          </Button>
          <Button onClick={() => setStack(["root", "a"])}>Jump A</Button>
          <Button onClick={() => setStack(["root", "a", "missing"])}>
            Jump A Missing
          </Button>
        </div>
      )
    }

    const jumpView = await render(
      <StrictMode>
        <ControlledJumpHarness />
      </StrictMode>,
    )
    await page.getByRole("button", { name: "Jump Root Missing" }).click()
    await expect.element(page.getByText("Controlled Root")).toBeVisible()
    expect(controlledStackChanges).toHaveBeenLastCalledWith(["root"])

    await page.getByRole("button", { name: "Jump A" }).click()
    await expect.element(page.getByText("Controlled Section A")).toBeVisible()
    await page.getByRole("button", { name: "Jump A Missing" }).click()
    await expect.element(page.getByText("Controlled Section A")).toBeVisible()
    expect(controlledStackChanges).toHaveBeenLastCalledWith(["root", "a"])
    await jumpView.unmount()

    // Controlled orphan refusal invokes onStackChange once without looping
    controlledStackChanges.mockClear()
    const refusedView = await render(
      <StrictMode>
        <ControlledJumpHarness acceptChanges={false} />
      </StrictMode>,
    )
    await page.getByRole("button", { name: "Jump Root Missing" }).click()
    await expect.poll(() => controlledStackChanges.mock.calls.length).toBe(1)
    expect(controlledStackChanges).toHaveBeenCalledExactlyOnceWith(["root"])
    await refusedView.unmount()
  })

  it("recovers focus on programmatic reset() inside a live Drilldown without stealing focus from external controls or closing keepMounted overlays", async () => {
    function ResetHarness() {
      const drilldown = useDrilldown<"root" | "detail">({ defaultView: "root" })
      const firstRootBtnRef = useRef<HTMLButtonElement | null>(null)
      return (
        <div className="flex flex-col gap-3 p-4">
          <Drilldown
            controller={drilldown}
            resolveFocus={(reason) =>
              reason === "reset" ? firstRootBtnRef.current : null
            }
          >
            <DrilldownView id="root">
              <DrilldownTrigger ref={firstRootBtnRef} to="detail">
                Open Detail
              </DrilldownTrigger>
            </DrilldownView>
            <DrilldownView id="detail" title="Detail">
              <Button onClick={() => drilldown.reset()}>In-view Reset</Button>
            </DrilldownView>
          </Drilldown>
          <Button onClick={() => drilldown.reset()}>External Reset</Button>
        </div>
      )
    }

    const view = await render(
      <StrictMode>
        <ResetHarness />
      </StrictMode>,
    )

    // 1. In-view keyboard Reset keeps focus inside the root view via resolveFocus("reset")
    await page.getByRole("button", { name: "Open Detail" }).click()
    const inViewReset = page.getByRole("button", { name: "In-view Reset" })
    inViewReset.element().focus()
    await userEvent.keyboard("{Enter}")
    const openDetail = page.getByRole("button", { name: "Open Detail" })
    await expect.element(openDetail).toBeVisible()
    await expect.poll(() => document.activeElement).toBe(openDetail.element())

    // 2. External Reset button keeps focus on itself and never steals focus into Drilldown
    await openDetail.click()
    await expect.element(inViewReset).toBeVisible()
    const externalReset = page.getByRole("button", { name: "External Reset" })
    externalReset.element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(openDetail).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(externalReset.element())
    await view.unmount()

    // 3. keepMounted Dialog close resets stack on onOpenChangeComplete(false) without stealing focus
    //    even on programmatic close with finalFocus={false} while focused inside Drilldown (directly proves isLiveVisibleContainer)
    function KeepMountedDialogHarness({
      finalFocus,
    }: {
      readonly finalFocus?: false | undefined
    }) {
      const [open, setOpen] = useState(false)
      const drilldown = useDrilldown<"root" | "detail">({ defaultView: "root" })
      return (
        <div>
          <Dialog {...drilldown.bindOverlay({ open, onOpenChange: setOpen })}>
            <DialogTrigger render={<Button variant="outline" />}>
              Open KeepMounted
            </DialogTrigger>
            <DialogPortal keepMounted>
              <DialogPrimitive.Popup
                finalFocus={finalFocus}
                data-slot="dialog-content"
                className="fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-popover p-4 data-closed:hidden"
              >
                <DialogTitle>KeepMounted Settings</DialogTitle>
                <DialogDescription>Retained DOM overlay</DialogDescription>
                <Drilldown controller={drilldown}>
                  <DrilldownView id="root">
                    <DrilldownTrigger to="detail">Detail</DrilldownTrigger>
                  </DrilldownView>
                  <DrilldownView id="detail" title="Detail">
                    <Button onClick={() => setOpen(false)}>
                      Programmatic Close
                    </Button>
                  </DrilldownView>
                </Drilldown>
                <DialogFooter>
                  <DialogClose render={<Button variant="outline" />}>
                    Close Dialog
                  </DialogClose>
                </DialogFooter>
              </DialogPrimitive.Popup>
            </DialogPortal>
          </Dialog>
        </div>
      )
    }

    const keepView = await render(
      <StrictMode>
        <KeepMountedDialogHarness />
      </StrictMode>,
    )
    const trigger = page.getByRole("button", { name: "Open KeepMounted" })
    await trigger.click()
    await page.getByRole("button", { name: "Detail" }).click()
    await expect
      .element(page.getByRole("button", { name: "Programmatic Close" }))
      .toBeVisible()

    const closeBtn = page.getByRole("button", { name: "Close Dialog" })
    closeBtn.element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.poll(() => document.activeElement).toBe(trigger.element())
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="drilldown"]')
          ?.getAttribute("data-view"),
      )
      .toBe("root")
    expect(document.activeElement).toBe(trigger.element())
    await keepView.unmount()

    // Programmatic close with finalFocus={false} while focused inside Drilldown drops focus to body;
    // isLiveVisibleContainer must block reset() from pulling focus back into the hidden keepMounted popup.
    const programmaticKeepView = await render(
      <StrictMode>
        <KeepMountedDialogHarness finalFocus={false} />
      </StrictMode>,
    )
    await page.getByRole("button", { name: "Open KeepMounted" }).click()
    await page.getByRole("button", { name: "Detail" }).click()
    const programmaticClose = page.getByRole("button", {
      name: "Programmatic Close",
    })
    programmaticClose.element().focus()
    await userEvent.keyboard("{Enter}")
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="drilldown"]')
          ?.getAttribute("data-view"),
      )
      .toBe("root")
    const closedPopup = document.querySelector<HTMLElement>(
      '[data-slot="dialog-content"]',
    )
    expect(closedPopup?.contains(document.activeElement)).toBe(false)
    await programmaticKeepView.unmount()
  })

  it("preserves focus on custom showHeader={false} DrilldownBack across Drawer -> Dialog Surface Swap", async () => {
    await page.viewport(390, 844)

    function CustomHeaderSwapHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "drawer", lg: "dialog" },
      })
      const drilldown = useDrilldown<"root" | "details">({
        defaultView: "root",
      })
      const rootProps = drilldown.bindOverlay(overlay.root)

      const content = (
        <Drilldown controller={drilldown}>
          <DrilldownView id="root">
            <DrilldownTrigger to="details">Details</DrilldownTrigger>
          </DrilldownView>
          <DrilldownView id="details" showHeader={false}>
            <DrilldownHeader>
              <DrilldownBack>All Settings</DrilldownBack>
              <DrilldownTitle>Custom Details</DrilldownTitle>
            </DrilldownHeader>
            <p>Custom header body</p>
          </DrilldownView>
        </Drilldown>
      )

      return (
        <Adaptive
          overlay={overlay}
          base={
            <Drawer
              {...rootProps}
              swipeDirection={overlay.drawerSwipeDirection}
            >
              <DrawerTrigger
                {...overlay.trigger}
                render={<Button variant="outline" />}
              >
                Open Custom
              </DrawerTrigger>
              <DrawerContent {...overlay.content}>
                <DrawerHeader>
                  <DrawerTitle>Drawer Custom</DrawerTitle>
                  <DrawerDescription>Mobile surface</DrawerDescription>
                </DrawerHeader>
                <div className="p-4">{content}</div>
              </DrawerContent>
            </Drawer>
          }
          lg={
            <Dialog {...rootProps}>
              <DialogTrigger
                {...overlay.trigger}
                render={<Button variant="outline" />}
              >
                Open Custom
              </DialogTrigger>
              <DialogContent {...overlay.content}>
                <DialogHeader>
                  <DialogTitle>Dialog Custom</DialogTitle>
                  <DialogDescription>Desktop surface</DialogDescription>
                </DialogHeader>
                {content}
              </DialogContent>
            </Dialog>
          }
        />
      )
    }

    const view = await render(
      <StrictMode>
        <CustomHeaderSwapHarness />
      </StrictMode>,
    )

    await page.getByRole("button", { name: "Open Custom" }).click()
    await page.getByRole("button", { name: "Details" }).click()
    const backBtn = page.getByRole("button", { name: "All Settings" })
    await expect.element(backBtn).toHaveFocus()
    expect(backBtn.element().getAttribute("data-adaptive-focus")).toBe(
      "drilldown-back:details",
    )

    await page.viewport(1280, 900)
    await expect
      .element(page.getByRole("dialog", { name: "Dialog Custom" }))
      .toBeVisible()
    await expect.element(backBtn).toHaveFocus()
    await view.unmount()
  })

  it("does not suppress keyboard focus ring on external Escape after clicking non-navigating content, while preserving pointer suppression on Back click", async () => {
    function ModalityHarness() {
      const [open, setOpen] = useState(false)
      const drilldown = useDrilldown<DemoView>({ defaultView: "root" })
      return (
        <Dialog {...drilldown.bindOverlay({ open, onOpenChange: setOpen })}>
          <DialogTrigger render={<Button variant="outline" />}>
            Open Modality
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Modality Dialog</DialogTitle>
              <DialogDescription>
                Pointer vs keyboard focus ring
              </DialogDescription>
            </DialogHeader>
            <Drilldown controller={drilldown}>
              <DrilldownView id="root">
                <DrilldownTrigger to="notifications">
                  Notifications
                </DrilldownTrigger>
              </DrilldownView>
              <DrilldownView
                id="notifications"
                title="Notifications"
                backLabel="Settings"
              >
                <p>Static explanatory text</p>
              </DrilldownView>
            </Drilldown>
          </DialogContent>
        </Dialog>
      )
    }

    const view = await render(
      <StrictMode>
        <ModalityHarness />
      </StrictMode>,
    )

    await page.getByRole("button", { name: "Open Modality" }).click()
    await page.getByRole("button", { name: "Notifications" }).click()
    await expect
      .element(page.getByText("Static explanatory text"))
      .toBeVisible()

    // Click non-focusable paragraph inside depth-1 view (blurs out of Drilldown into Dialog/body)
    await page.getByText("Static explanatory text").click()
    // Pressing Escape bypasses Drilldown's onKeyDownCapture; restored trigger MUST keep keyboard focus ring
    await userEvent.keyboard("{Escape}")
    const notificationsTrigger = page.getByRole("button", {
      name: "Notifications",
    })
    await expect
      .poll(() => document.activeElement)
      .toBe(notificationsTrigger.element())
    expect(
      notificationsTrigger
        .element()
        .hasAttribute("data-drilldown-pointer-focus"),
    ).toBe(false)

    // Direct pointer click on DrilldownBack still applies data-drilldown-pointer-focus
    await notificationsTrigger.click()
    await page.getByRole("button", { name: "Settings" }).click()
    await expect
      .poll(() => document.activeElement)
      .toBe(notificationsTrigger.element())
    expect(
      notificationsTrigger
        .element()
        .hasAttribute("data-drilldown-pointer-focus"),
    ).toBe(true)

    await view.unmount()
  })

  it("does not misread className='transition-none' as reduced motion and switches to opacity-only under emulated prefers-reduced-motion: reduce", async () => {
    const view = await render(
      <Drilldown defaultView="root" className="transition-none">
        <DrilldownView id="root">
          <DrilldownTrigger to="notifications">Notifications</DrilldownTrigger>
        </DrilldownView>
        <DrilldownView id="notifications" title="Notifications">
          <p>Alert body</p>
        </DrilldownView>
      </Drilldown>,
    )

    try {
      await page.getByRole("button", { name: "Notifications" }).click()
      const forwardView = document.querySelector<HTMLElement>(
        '[data-slot="drilldown-view"]',
      )
      const forwardAnim = forwardView?.getAnimations()[0]
      expect(forwardAnim).toBeDefined()
      const forwardKeyframes = (
        forwardAnim?.effect as KeyframeEffect | null
      )?.getKeyframes()
      expect(forwardKeyframes?.some((frame) => "transform" in frame)).toBe(true)

      await page.getByRole("button", { name: "Back" }).click()

      const emulated = await emulateReducedMotion("reduce")
      if (emulated) {
        await page.getByRole("button", { name: "Notifications" }).click()
        const reducedView = document.querySelector<HTMLElement>(
          '[data-slot="drilldown-view"]',
        )
        const reducedAnim = reducedView?.getAnimations()[0]
        expect(reducedAnim).toBeDefined()
        const reducedKeyframes = (
          reducedAnim?.effect as KeyframeEffect | null
        )?.getKeyframes()
        expect(
          reducedKeyframes?.every((frame) => !("transform" in frame)),
        ).toBe(true)
        expect(
          (reducedAnim?.effect as KeyframeEffect | null)?.getTiming().duration,
        ).toBe(150)
      }
    } finally {
      await emulateReducedMotion("no-preference")
      await view.unmount()
    }
  })

  it("measures untransformed layout height inside a scaling ancestor without spurious equal-height animations", async () => {
    function ScaleHarness({ scaled }: { readonly scaled: boolean }) {
      return (
        <div
          style={{
            transform: scaled ? "scale(0.95)" : "none",
            width: "320px",
          }}
        >
          <Drilldown defaultView="root">
            <DrilldownView id="root">
              <div style={{ height: "120px" }}>
                <DrilldownTrigger to="same">Equal Height</DrilldownTrigger>
                <DrilldownTrigger to="taller">Taller View</DrilldownTrigger>
              </div>
            </DrilldownView>
            <DrilldownView id="same">
              <div style={{ height: "120px" }}>
                <DrilldownBack>Back</DrilldownBack>
              </div>
            </DrilldownView>
            <DrilldownView id="taller">
              <div style={{ height: "220px" }}>
                <DrilldownBack>Back</DrilldownBack>
              </div>
            </DrilldownView>
          </Drilldown>
        </div>
      )
    }

    const view = await render(<ScaleHarness scaled />)

    const drilldownEl = document.querySelector<HTMLElement>(
      '[data-slot="drilldown"]',
    )
    expect(drilldownEl).not.toBeNull()
    const initialOffsetHeight = drilldownEl!.offsetHeight

    // Finish mount scale-in (like DialogContent zoom-in-95 -> scale(1)):
    // ResizeObserver does not fire on CSS transform changes, so layout offsetHeight must stay stable.
    await view.rerender(<ScaleHarness scaled={false} />)

    // Equal-height transition after scale(0.95) -> scale(1) must NOT start a spurious height animation
    await page.getByRole("button", { name: "Equal Height" }).click()
    await expect
      .element(page.getByRole("button", { name: "Back" }))
      .toBeVisible()
    expect(drilldownEl!.getAnimations()).toEqual([])

    // While actively scaled at 0.95, pushing to a taller view must animate untransformed offsetHeight
    await page.getByRole("button", { name: "Back" }).click()
    await view.rerender(<ScaleHarness scaled />)
    await page.getByRole("button", { name: "Taller View" }).click()
    const heightAnim = drilldownEl!.getAnimations()[0]
    expect(heightAnim).toBeDefined()
    const heightFrames = (
      heightAnim?.effect as KeyframeEffect | null
    )?.getKeyframes()
    expect(heightFrames?.[0]?.height).toBe(`${initialOffsetHeight}px`)
    expect(heightFrames?.[1]?.height).toBe(`${initialOffsetHeight + 100}px`)

    await view.unmount()
  })

  it("keeps useDrilldownContext().push identity stable across navigations and enforces discriminated DrilldownProps", async () => {
    const seenPushes: Array<(view: string) => void> = []

    function PushObserver() {
      const ctx = useDrilldownContext()
      seenPushes.push(ctx.push)
      return null
    }

    // Negative type contract: mixing external controller with internal options is statically rejected
    function _MixedPropsTypeContract(
      controller: ReturnType<typeof useDrilldown<"root" | "next">>,
    ) {
      return (
        // @ts-expect-error DrilldownProps discriminates controller XOR defaultView/stack/onStackChange/resetOnClose
        <Drilldown controller={controller} defaultView="root" />
      )
    }
    void _MixedPropsTypeContract

    const view = await render(
      <Drilldown defaultView="root">
        <PushObserver />
        <DrilldownView id="root">
          <DrilldownTrigger to="notifications">Notifications</DrilldownTrigger>
        </DrilldownView>
        <DrilldownView id="notifications" title="Notifications">
          <DrilldownTrigger to="quiet-hours">Quiet Hours</DrilldownTrigger>
        </DrilldownView>
        <DrilldownView id="quiet-hours" title="Quiet Hours">
          <p>Done</p>
        </DrilldownView>
      </Drilldown>,
    )

    await page.getByRole("button", { name: "Notifications" }).click()
    await page.getByRole("button", { name: "Quiet Hours" }).click()
    await page.getByRole("button", { name: "Back" }).click()
    await page.getByRole("button", { name: "Back" }).click()

    expect(seenPushes.length).toBeGreaterThanOrEqual(5)
    for (const pushFn of seenPushes) {
      expect(pushFn).toBe(seenPushes[0])
    }

    await view.unmount()
  })

  it("keeps DrilldownView nested consumer ref attached without detach/reattach across active <-> ancestor flips", async () => {
    const refEvents: Array<HTMLDivElement | null> = []

    function NestedRefHarness() {
      const handleRootRef = useCallback((node: HTMLDivElement | null) => {
        refEvents.push(node)
      }, [])
      return (
        <Drilldown defaultView="root">
          <DrilldownView id="root" nested ref={handleRootRef}>
            <DrilldownTrigger to="child">Open Child</DrilldownTrigger>
            <DrilldownView id="child" nested title="Child">
              <p>Child content</p>
            </DrilldownView>
          </DrilldownView>
        </Drilldown>
      )
    }

    const view = await render(<NestedRefHarness />)
    expect(refEvents).toHaveLength(1)
    const hostNode = refEvents[0]
    expect(hostNode).not.toBeNull()

    await page.getByRole("button", { name: "Open Child" }).click()
    await expect.element(page.getByText("Child content")).toBeVisible()
    // Switching active -> ancestor-in-stack must NOT detach or reattach consumer ref
    expect(refEvents).toEqual([hostNode])

    await page.getByRole("button", { name: "Back" }).click()
    await expect
      .element(page.getByRole("button", { name: "Open Child" }))
      .toBeVisible()
    expect(refEvents).toEqual([hostNode])

    await view.unmount()
  })
})

it("keeps the active settings switch focused through Drawer, Sheet and Dialog", async () => {
  await page.viewport(390, 844)
  await render(<DrilldownDemo />)
  for (const name of ["Open settings", "Notifications", "Quiet Hours"]) {
    await page.getByRole("button", { name }).click()
  }
  const urgent = page.getByRole("switch", { name: "Allow urgent mentions" })
  urgent.element().focus()
  for (const [width, surface, checked] of [
    [820, "sheet", "true"],
    [1200, "dialog", "false"],
    [390, "drawer", "true"],
  ] as const) {
    await userEvent.keyboard(" ")
    await page.viewport(width, 844)
    await expect
      .element(page.getByText(surface + " · quiet-hours"))
      .toBeVisible()
    await expect.element(urgent).toHaveFocus()
    await expect.element(urgent).toHaveAttribute("aria-checked", checked)
  }
})
