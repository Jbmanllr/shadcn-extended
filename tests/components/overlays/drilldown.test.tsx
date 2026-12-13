import { StrictMode, useState } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
  DrilldownTrigger,
  DrilldownView,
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

type DemoView = "root" | "notifications" | "quiet-hours" | "security"

function SettingsViews({
  controller,
}: {
  readonly controller?: ReturnType<typeof useDrilldown<DemoView>>
}) {
  return (
    <Drilldown controller={controller} defaultView="root">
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

    // Push depth 0 -> 1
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

    // Push depth 1 -> 2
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

    // Escape at depth 2 -> pops to depth 1, Dialog remains open, focus returns to Quiet Hours trigger
    await userEvent.keyboard("{Escape}")
    const quietTrigger = page.getByRole("button", { name: "Quiet Hours" })
    await expect.element(quietTrigger).toBeVisible()
    await expect
      .element(page.getByRole("dialog", { name: "Dialog Settings" }))
      .toBeVisible()
    await expect.poll(() => document.activeElement).toBe(quietTrigger.element())

    // Escape at depth 1 -> pops to depth 0, Dialog remains open, focus returns to Notifications trigger
    await userEvent.keyboard("{Escape}")
    const notificationsTrigger = page.getByRole("button", {
      name: "Notifications",
    })
    await expect.element(notificationsTrigger).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(notificationsTrigger.element())

    // Escape at depth 0 -> closes Dialog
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

    // Drill down to depth 2
    await page.getByRole("button", { name: "Notifications" }).click()
    await page.getByRole("button", { name: "Quiet Hours" }).click()
    await expect
      .element(page.getByText("Muted between 22:00 and 07:00."))
      .toBeVisible()

    // Escape pops depth 2 -> 1 while keeping Drawer open
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("button", { name: "Quiet Hours" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Settings" }))
      .toBeVisible()

    // Close Drawer while at depth 1 -> resets to root after close completes
    await page.getByRole("button", { name: "Done" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Settings" }))
      .not.toBeInTheDocument()

    // Reopen Drawer -> back at root view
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

    // Open on base (<Drawer>) and navigate to depth 1 ("notifications")
    await page.getByRole("button", { name: "Open Adaptive Settings" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Drawer Settings" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Notifications" }).click()
    await expect
      .element(page.getByRole("button", { name: "Quiet Hours" }))
      .toBeVisible()

    // Live breakpoint swap Drawer -> Dialog while open at depth 1
    await page.viewport(1280, 900)
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Dialog Settings" }))
      .toBeVisible()
    // Active sub-view ("notifications", depth 1) is preserved on incoming Dialog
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

    // Second Escape at depth 0 closes incoming Dialog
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

    // Keyboard interaction clears pointer focus suppression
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
