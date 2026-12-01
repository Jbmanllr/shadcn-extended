import { useState, type ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  ActionSheetCheckboxItem,
  ActionSheetDrilldownProvider,
  ActionSheetGroup,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetList,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
} from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
} from "@/components/ui/responsive-overlay"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  toDrawerSwipeDirection,
  type EdgeDirection,
} from "@/lib/responsive-engine"
import { runAxe } from "../setup/axe"

function nextFrames(count = 3): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count
    const step = () => {
      remaining -= 1
      if (remaining <= 0) {
        resolve()
      } else {
        requestAnimationFrame(step)
      }
    }
    requestAnimationFrame(step)
  })
}

async function resetEmulation(): Promise<void> {
  const session = cdp()
  await session.send("Emulation.setEmitTouchEventsForMouse", { enabled: false })
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: false })
  await session.send("Emulation.clearDeviceMetricsOverride")
  await session.send("Emulation.setEmulatedMedia", { features: [] })
}

async function dispatchVerticalSwipeDismiss(
  element: HTMLElement,
): Promise<void> {
  const rect = element.getBoundingClientRect()
  const startX = Math.round(rect.left + rect.width / 2)
  const startY = Math.round(rect.top + rect.height / 2)
  const endY = Math.round(startY + 260)

  const session = cdp()
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: startX, y: startY, id: 1 }],
  })

  const steps = 8
  for (let i = 1; i <= steps; i += 1) {
    const y = Math.round(startY + ((endY - startY) * i) / steps)
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: startX, y, id: 1 }],
    })
    await nextFrames(1)
  }

  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

function DrawerActionSheetHarness({
  edge = "bottom",
  defaultOpen = false,
  onRootOpenChange,
  children,
}: {
  readonly edge?: EdgeDirection
  readonly defaultOpen?: boolean
  readonly onRootOpenChange?: (open: boolean) => void
  readonly children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    onRootOpenChange?.(nextOpen)
  }

  return (
    <Drawer
      open={open}
      onOpenChange={handleOpenChange}
      swipeDirection={toDrawerSwipeDirection(edge)}
    >
      <DrawerTrigger render={<Button variant="outline" />}>
        Open Drawer Menu
      </DrawerTrigger>
      <ResponsiveMenuProvider
        surface="drawer"
        edge={edge}
        open={open}
        closeAll={() => handleOpenChange(false)}
      >
        <ResponsiveDrawerContentShell
          edge={edge}
          open={open}
          componentName="TestDrawerMenu"
        >
          <DrawerHeader>
            <DrawerTitle>Actions</DrawerTitle>
          </DrawerHeader>
          <ResponsiveOverlayBody>
            <ActionSheetList aria-label="Actions" className="p-2">
              {children}
            </ActionSheetList>
          </ResponsiveOverlayBody>
        </ResponsiveDrawerContentShell>
      </ResponsiveMenuProvider>
    </Drawer>
  )
}

function SheetActionSheetHarness({
  edge = "right",
  defaultOpen = false,
  initialSectionId,
  controlledSectionId,
  onRootSectionChange,
  onRootOpenChange,
  children,
}: {
  readonly edge?: EdgeDirection
  readonly defaultOpen?: boolean
  readonly initialSectionId?: string | null
  readonly controlledSectionId?: string | null
  readonly onRootSectionChange?: (sectionId: string | null) => void
  readonly onRootOpenChange?: (open: boolean) => void
  readonly children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const drilldown = useActionSheetDrilldownController()

  const handleRootChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    onRootOpenChange?.(nextOpen)
  }

  return (
    <ResponsiveMenuProvider
      surface="sheet"
      edge={edge}
      open={open}
      closeAll={() => {
        drilldown.reset()
        handleRootChange(false)
      }}
      drilldownController={drilldown}
    >
      <Sheet
        open={open}
        onOpenChange={(nextOpen, details) => {
          drilldown.handleSheetOpenChange(nextOpen, details, (next) => {
            handleRootChange(next)
          })
        }}
      >
        <SheetTrigger render={<Button variant="outline" />}>
          Open Sheet Menu
        </SheetTrigger>
        <SheetContent side={edge}>
          <SheetHeader>
            <SheetTitle>Sheet Menu</SheetTitle>
            <SheetDescription>Choose an action</SheetDescription>
          </SheetHeader>
          <ActionSheetDrilldownProvider
            initialSectionId={initialSectionId}
            controlledSectionId={controlledSectionId}
            onRootSectionChange={onRootSectionChange}
          >
            <ResponsiveOverlayBody>
              <ActionSheetList aria-label="Sheet actions" className="p-2">
                {children}
              </ActionSheetList>
            </ResponsiveOverlayBody>
          </ActionSheetDrilldownProvider>
        </SheetContent>
      </Sheet>
    </ResponsiveMenuProvider>
  )
}

describe("responsive-action-sheet in Chromium", () => {
  it("enforces >=44px rows, linked Group/Label semantics, use-render Item, controlled/uncontrolled Checkbox & Radio, closeOnClick defaults, keyboard nav, and zero axe violations", async () => {
    const onLinkClick = vi.fn((event: React.MouseEvent) => {
      event.preventDefault()
    })
    const onStayOpenClick = vi.fn()
    const onDisabledClick = vi.fn()
    const onCloseAll = vi.fn()
    const onControlledChecked = vi.fn()
    const onControlledRadio = vi.fn()

    function InteractiveMenuDemo() {
      const [controlledChecked, setControlledChecked] = useState(false)
      const [controlledDensity, setControlledDensity] = useState("compact")

      return (
        <ResponsiveMenuProvider
          surface="sheet"
          edge="right"
          open
          closeAll={onCloseAll}
        >
          <ActionSheetList aria-label="Primary actions">
            <ActionSheetGroup data-testid="account-group">
              <ActionSheetLabel>Account</ActionSheetLabel>
              <ActionSheetItem
                render={<a href="#profile" onClick={onLinkClick} />}
              >
                Profile Link
              </ActionSheetItem>
              <ActionSheetItem
                closeOnClick={false}
                inset
                onClick={onStayOpenClick}
              >
                Keep Open Action
              </ActionSheetItem>
              <ActionSheetItem
                variant="destructive"
                disabled
                onClick={onDisabledClick}
              >
                Disabled Delete
              </ActionSheetItem>
            </ActionSheetGroup>
            <ActionSheetSeparator />
            <ActionSheetGroup>
              <ActionSheetLabel>Preferences</ActionSheetLabel>
              <ActionSheetCheckboxItem defaultChecked={false}>
                Uncontrolled Toolbar
              </ActionSheetCheckboxItem>
              <ActionSheetCheckboxItem
                checked={controlledChecked}
                onCheckedChange={(next) => {
                  setControlledChecked(next)
                  onControlledChecked(next)
                }}
                closeOnClick
              >
                Controlled Status Bar
              </ActionSheetCheckboxItem>
            </ActionSheetGroup>
            <ActionSheetSeparator />
            <ActionSheetRadioGroup defaultValue="list">
              <ActionSheetRadioItem value="list">
                List View
              </ActionSheetRadioItem>
              <ActionSheetRadioItem value="grid">
                Grid View
              </ActionSheetRadioItem>
            </ActionSheetRadioGroup>
            <ActionSheetRadioGroup
              value={controlledDensity}
              onValueChange={(next) => {
                setControlledDensity(next)
                onControlledRadio(next)
              }}
            >
              <ActionSheetRadioItem value="compact">
                Compact
              </ActionSheetRadioItem>
              <ActionSheetRadioItem value="comfortable" closeOnClick>
                Comfortable
              </ActionSheetRadioItem>
            </ActionSheetRadioGroup>
          </ActionSheetList>
        </ResponsiveMenuProvider>
      )
    }

    await render(
      <main>
        <InteractiveMenuDemo />
      </main>,
    )

    // Linked Group/Label semantics
    const accountGroup = page.getByRole("group", { name: "Account" })
    await expect.element(accountGroup).toBeVisible()

    // Separator role
    const separators = document.querySelectorAll('[role="separator"]')
    expect(separators.length).toBe(2)

    // use-render preserves custom element (<a>) and calls closeAll by default
    const profileLink = page.getByRole("menuitem", { name: "Profile Link" })
    await expect.element(profileLink).toBeVisible()
    expect(profileLink.element().tagName).toBe("A")
    expect(profileLink.element().getAttribute("href")).toBe("#profile")

    // Verify >= 44px touch target height on all interactive rows
    const interactiveRows = document.querySelectorAll<HTMLElement>(
      '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]',
    )
    expect(interactiveRows.length).toBeGreaterThanOrEqual(8)
    for (const row of interactiveRows) {
      expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    }

    // Item default closeOnClick=true invokes closeAll()
    await profileLink.click()
    expect(onLinkClick).toHaveBeenCalledTimes(1)
    expect(onCloseAll).toHaveBeenCalledTimes(1)

    // Item closeOnClick=false keeps menu open
    const stayOpenItem = page.getByRole("menuitem", {
      name: "Keep Open Action",
    })
    await expect.element(stayOpenItem).toHaveAttribute("data-inset", "")
    await stayOpenItem.click()
    expect(onStayOpenClick).toHaveBeenCalledTimes(1)
    expect(onCloseAll).toHaveBeenCalledTimes(1)

    // Disabled destructive item does not fire onClick or closeAll
    const disabledDelete = page.getByRole("menuitem", {
      name: "Disabled Delete",
    })
    await expect
      .element(disabledDelete)
      .toHaveAttribute("data-variant", "destructive")
    await expect.element(disabledDelete).toBeDisabled()
    expect(onDisabledClick).not.toHaveBeenCalled()

    // Uncontrolled CheckboxItem toggles and honors default closeOnClick=false
    const uncontrolledCb = page.getByRole("menuitemcheckbox", {
      name: "Uncontrolled Toolbar",
    })
    await expect
      .element(uncontrolledCb)
      .toHaveAttribute("aria-checked", "false")
    await uncontrolledCb.click()
    await expect.element(uncontrolledCb).toHaveAttribute("aria-checked", "true")
    expect(onCloseAll).toHaveBeenCalledTimes(1)

    // Controlled CheckboxItem with closeOnClick=true override toggles and closes
    const controlledCb = page.getByRole("menuitemcheckbox", {
      name: "Controlled Status Bar",
    })
    await controlledCb.click()
    await expect.element(controlledCb).toHaveAttribute("aria-checked", "true")
    expect(onControlledChecked).toHaveBeenCalledWith(true)
    expect(onCloseAll).toHaveBeenCalledTimes(2)

    // Uncontrolled RadioGroup toggles and honors default closeOnClick=false
    const listRadio = page.getByRole("menuitemradio", { name: "List View" })
    const gridRadio = page.getByRole("menuitemradio", { name: "Grid View" })
    await expect.element(listRadio).toHaveAttribute("aria-checked", "true")
    await expect.element(gridRadio).toHaveAttribute("aria-checked", "false")
    await gridRadio.click()
    await expect.element(listRadio).toHaveAttribute("aria-checked", "false")
    await expect.element(gridRadio).toHaveAttribute("aria-checked", "true")
    expect(onCloseAll).toHaveBeenCalledTimes(2)

    // Controlled RadioGroup with closeOnClick=true override updates and closes
    const comfortableRadio = page.getByRole("menuitemradio", {
      name: "Comfortable",
    })
    await comfortableRadio.click()
    await expect
      .element(comfortableRadio)
      .toHaveAttribute("aria-checked", "true")
    expect(onControlledRadio).toHaveBeenCalledWith("comfortable")
    expect(onCloseAll).toHaveBeenCalledTimes(3)

    // Keyboard navigation: ArrowDown, ArrowUp (skipping disabled), End, Home, Tab
    ;(profileLink.element() as HTMLElement).focus()
    expect(document.activeElement).toBe(profileLink.element())

    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(stayOpenItem.element())

    // Next ArrowDown skips "Disabled Delete" and lands on "Uncontrolled Toolbar"
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(uncontrolledCb.element())

    await userEvent.keyboard("{End}")
    expect(document.activeElement).toBe(comfortableRadio.element())

    await userEvent.keyboard("{Home}")
    expect(document.activeElement).toBe(profileLink.element())

    // ArrowUp wraps to last enabled item
    await userEvent.keyboard("{ArrowUp}")
    expect(document.activeElement).toBe(comfortableRadio.element())

    // Tab still works alongside arrow keys
    await userEvent.keyboard("{Home}")
    await userEvent.tab()
    expect(document.activeElement).toBe(stayOpenItem.element())

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])
  })

  it("renders ActionSheetShortcut as null on Drawer, visible on Sheet under fine and hybrid pointer:coarse + any-hover:hover, and hidden under any-hover:none", async () => {
    const view = await render(
      <div>
        <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
          <ActionSheetList aria-label="Drawer menu">
            <ActionSheetItem>
              Drawer Save
              <ActionSheetShortcut data-testid="drawer-shortcut">
                ⌘S
              </ActionSheetShortcut>
            </ActionSheetItem>
          </ActionSheetList>
        </ResponsiveMenuProvider>
        <ResponsiveMenuProvider surface="sheet" edge="right" open>
          <ActionSheetList aria-label="Sheet menu">
            <ActionSheetItem>
              Sheet Save
              <ActionSheetShortcut data-testid="sheet-shortcut">
                ⌘S
              </ActionSheetShortcut>
            </ActionSheetItem>
          </ActionSheetList>
        </ResponsiveMenuProvider>
      </div>,
    )

    // Drawer omits shortcut entirely (null)
    expect(document.querySelector('[data-testid="drawer-shortcut"]')).toBeNull()

    const sheetShortcutEl = page
      .getByTestId("sheet-shortcut")
      .element() as HTMLElement

    // Desktop default (fine + any-hover: hover): visible
    expect(window.matchMedia("(any-hover: hover)").matches).toBe(true)
    expect(getComputedStyle(sheetShortcutEl).display).not.toBe("none")

    // Hybrid iPad + Magic Keyboard: touch input alongside hover capability (any-hover: hover)
    // Verify the compiled Tailwind stylesheet hides strictly on `@media (any-hover: none)`
    // (never `@media (pointer: coarse)` or `@media (hover: none)`), and stays visible
    // whenever `any-hover: hover` is present (including desktop-touch emulation).
    const session = cdp()
    await session.send("Emulation.setEmitTouchEventsForMouse", {
      enabled: true,
      configuration: "desktop",
    })
    await nextFrames(2)
    expect(window.matchMedia("(any-hover: hover)").matches).toBe(true)
    expect(window.matchMedia("(any-hover: none)").matches).toBe(false)
    expect(getComputedStyle(sheetShortcutEl).display).not.toBe("none")
    expect(
      sheetShortcutEl.classList.contains("[@media(any-hover:none)]:hidden"),
    ).toBe(true)

    const matchingMediaRules: string[] = []
    const visitRules = (rules: CSSRuleList) => {
      for (const rule of Array.from(rules)) {
        if (
          rule instanceof CSSMediaRule &&
          rule.cssText.includes("any-hover") &&
          rule.cssText.includes("display: none")
        ) {
          matchingMediaRules.push(rule.conditionText)
        }
        if ("cssRules" in rule && rule.cssRules instanceof CSSRuleList) {
          visitRules(rule.cssRules)
        }
      }
    }
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        visitRules(sheet.cssRules)
      } catch {
        continue
      }
    }
    expect(
      matchingMediaRules.some((cond) => /\(any-hover:\s*none\)/.test(cond)),
    ).toBe(true)

    // Touch-only phone (mobile + touch emulation -> pointer: coarse + any-hover: none)
    await session.send("Emulation.setEmitTouchEventsForMouse", {
      enabled: false,
    })
    await session.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    })
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })
    await nextFrames(2)
    expect(window.matchMedia("(pointer: coarse)").matches).toBe(true)
    expect(window.matchMedia("(any-hover: none)").matches).toBe(true)
    expect(getComputedStyle(sheetShortcutEl).display).toBe("none")

    await view.unmount()
  })

  it("supports nested Drawer ActionSheetSub stacking, Back/Escape/swipe single-level dismissal, SubTrigger focus return, closeAll scroll-lock cleanup, and zero axe violations", async () => {
    await page.viewport(390, 844)
    const onLeafClick = vi.fn()

    await render(
      <DrawerActionSheetHarness edge="bottom">
        <ActionSheetItem>Root Item</ActionSheetItem>
        <ActionSheetSub>
          <ActionSheetSubTrigger>Share Options</ActionSheetSubTrigger>
          <ActionSheetSubContent>
            <ActionSheetItem>Copy Link</ActionSheetItem>
            <ActionSheetSub title="Advanced Export">
              <ActionSheetSubTrigger>Export</ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem onClick={onLeafClick}>
                  Download JSON
                </ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </ActionSheetSubContent>
        </ActionSheetSub>
      </DrawerActionSheetHarness>,
    )

    const rootTrigger = page.getByRole("button", { name: "Open Drawer Menu" })
    await rootTrigger.click()

    const shareSubTrigger = page.getByRole("menuitem", {
      name: "Share Options",
    })
    await expect.element(shareSubTrigger).toBeVisible()
    expect(
      shareSubTrigger.element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)

    // Root Drawer axe check
    const rootAxe = await runAxe(document.body)
    expect(rootAxe.violations).toEqual([])

    // Open nested Drawer submenu
    await shareSubTrigger.click()

    const copyLinkItem = page.getByRole("menuitem", { name: "Copy Link" })
    await expect.element(copyLinkItem).toBeVisible()

    // Synchronously captured SubTrigger title rendered in visible DrawerTitle
    const subTitle = page.getByRole("heading", { name: "Share Options" })
    await expect.element(subTitle).toBeVisible()

    // Nested Back button enforces >= 44px touch target
    const backBtn = page.getByRole("button", { name: "Back" })
    await expect.element(backBtn).toBeVisible()
    expect(
      backBtn.element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)

    // Observable Base UI DOM stacking state on parent drawer popup
    await nextFrames(4)
    const popups = Array.from(
      document.querySelectorAll<HTMLElement>('[data-slot="drawer-popup"]'),
    )
    expect(popups.length).toBe(2)
    const parentPopup = popups[0]!
    const nestedPopup = popups[1]!
    expect(parentPopup.hasAttribute("data-nested-drawer-open")).toBe(true)
    expect(parentPopup.style.getPropertyValue("--nested-drawers").trim()).toBe(
      "1",
    )
    expect(
      parentPopup.style.getPropertyValue("--drawer-frontmost-height").trim(),
    ).toMatch(/^\d+(\.\d+)?px$/)
    const stackScaleVar = getComputedStyle(parentPopup)
      .getPropertyValue("--stack-scale")
      .trim()
    expect(stackScaleVar.length).toBeGreaterThan(0)
    await expect
      .poll(() => {
        const matrix = new DOMMatrixReadOnly(
          getComputedStyle(parentPopup).transform,
        )
        return matrix.a
      })
      .toBeLessThan(1)
    expect(nestedPopup.getAttribute("data-swipe-direction")).toBe("down")

    // Nested Drawer axe check
    const nestedAxe = await runAxe(document.body)
    expect(nestedAxe.violations).toEqual([])

    // 1. Back button dismisses ONLY the nested Drawer and restores focus to SubTrigger
    await backBtn.click()
    await expect.element(copyLinkItem).not.toBeInTheDocument()
    await expect.element(shareSubTrigger).toBeVisible()
    expect(parentPopup.hasAttribute("data-nested-drawer-open")).toBe(false)
    await expect
      .poll(() => document.activeElement)
      .toBe(shareSubTrigger.element())

    // 2. Escape dismisses ONLY the nested Drawer and restores focus to SubTrigger
    await shareSubTrigger.click()
    await expect.element(copyLinkItem).toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect.element(copyLinkItem).not.toBeInTheDocument()
    await expect.element(shareSubTrigger).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(shareSubTrigger.element())

    // 3. Swipe dismisses ONLY the nested Drawer while keeping parent Drawer open
    await shareSubTrigger.click()
    await expect.element(copyLinkItem).toBeVisible()
    await nextFrames(4)
    const swipeTarget = page.getByRole("heading", { name: "Share Options" })
    await dispatchVerticalSwipeDismiss(swipeTarget.element() as HTMLElement)
    await expect.element(copyLinkItem).not.toBeInTheDocument()
    await expect.element(shareSubTrigger).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(shareSubTrigger.element())

    // 4. Deep nested leaf Item calls closeAll(), closes all Drawers, releases scroll lock, and restores focus to root trigger
    await shareSubTrigger.click()
    const exportSubTrigger = page.getByRole("menuitem", { name: "Export" })
    await expect.element(exportSubTrigger).toBeVisible()
    await exportSubTrigger.click()

    // Explicit `title="Advanced Export"` overrides SubTrigger text
    await expect
      .element(page.getByRole("heading", { name: "Advanced Export" }))
      .toBeVisible()

    const downloadJsonItem = page.getByRole("menuitem", {
      name: "Download JSON",
    })
    await expect.element(downloadJsonItem).toBeVisible()
    await downloadJsonItem.click()

    expect(onLeafClick).toHaveBeenCalledTimes(1)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(0)

    // Scroll lock cleanly released on document.body and documentElement
    await expect
      .poll(() => getComputedStyle(document.body).overflow)
      .not.toBe("hidden")
    await expect
      .poll(() => getComputedStyle(document.documentElement).overflow)
      .not.toBe("hidden")

    // Focus restored to root trigger
    await expect.poll(() => document.activeElement).toBe(rootTrigger.element())
  })

  it("supports multi-level Sheet ActionSheetDrilldownProvider (Sub inside Sub) in a single portal, preserves parent state via hidden, intercepts Escape one level at a time, manages focus, respects prefers-reduced-motion, and passes axe", async () => {
    await page.viewport(900, 768)
    const onLeafClick = vi.fn()

    await render(
      <SheetActionSheetHarness edge="right">
        <ActionSheetCheckboxItem defaultChecked={false}>
          Root Pin
        </ActionSheetCheckboxItem>
        <ActionSheetRadioGroup defaultValue="asc">
          <ActionSheetRadioItem value="asc">Ascending</ActionSheetRadioItem>
          <ActionSheetRadioItem value="desc">Descending</ActionSheetRadioItem>
        </ActionSheetRadioGroup>
        <ActionSheetSub id="sub-level-1">
          <ActionSheetSubTrigger>More Options</ActionSheetSubTrigger>
          <ActionSheetSubContent>
            <ActionSheetCheckboxItem defaultChecked={false}>
              Level 1 Notify
            </ActionSheetCheckboxItem>
            <ActionSheetSub id="sub-level-2">
              <ActionSheetSubTrigger>Deep Settings</ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem onClick={onLeafClick}>
                  Apply Deep Action
                </ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </ActionSheetSubContent>
        </ActionSheetSub>
      </SheetActionSheetHarness>,
    )

    const openTrigger = page.getByRole("button", { name: "Open Sheet Menu" })
    await openTrigger.click()

    const rootPin = page.getByRole("menuitemcheckbox", { name: "Root Pin" })
    const descRadio = page.getByRole("menuitemradio", { name: "Descending" })
    await expect.element(rootPin).toBeVisible()

    // Single portal + single backdrop invariant at depth 0
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)

    // Mutate uncontrolled root checkbox + radio state before drilling in
    await rootPin.click()
    await descRadio.click()
    await expect.element(rootPin).toHaveAttribute("aria-checked", "true")
    await expect.element(descRadio).toHaveAttribute("aria-checked", "true")

    const depth0Axe = await runAxe(document.body)
    expect(depth0Axe.violations).toEqual([])

    // Drill into Level 1
    const sub1Trigger = page.getByRole("menuitem", { name: "More Options" })
    await sub1Trigger.click()

    // Single portal + zero double backdrops
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)

    // Root panel stays mounted with `hidden`
    const rootPanel = document.querySelector<HTMLElement>(
      '[data-slot="action-sheet-drilldown-root"]',
    )
    expect(rootPanel?.hidden).toBe(true)

    // Focus moves to Level 1 Back button on push
    const level1Back = page.getByRole("button", { name: "Back" })
    await expect.element(level1Back).toBeVisible()
    expect(
      level1Back.element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)
    await expect.poll(() => document.activeElement).toBe(level1Back.element())

    // Back header clears SheetContent's top-right close button (no overlap)
    const sheetCloseEl = document.querySelector<HTMLElement>(
      '[data-slot="sheet-close"]',
    )
    const subHeaderEl = document.querySelector<HTMLElement>(
      '[data-slot="action-sheet-sub-content"][data-state="active"] [data-slot="action-sheet-sub-header"]',
    )
    expect(sheetCloseEl).not.toBeNull()
    expect(subHeaderEl).not.toBeNull()
    const closeRect = sheetCloseEl!.getBoundingClientRect()
    const titleEl = subHeaderEl!.querySelector<HTMLElement>(
      '[data-slot="action-sheet-sub-title"]',
    )!
    expect(titleEl.getBoundingClientRect().right).toBeLessThanOrEqual(
      closeRect.left + 1,
    )

    // Toggle uncontrolled checkbox inside Level 1
    const level1Notify = page.getByRole("menuitemcheckbox", {
      name: "Level 1 Notify",
    })
    await level1Notify.click()
    await expect.element(level1Notify).toHaveAttribute("aria-checked", "true")

    const depth1Axe = await runAxe(document.body)
    expect(depth1Axe.violations).toEqual([])

    // Drill into Level 2 (Sub inside Sub)
    const sub2Trigger = page.getByRole("menuitem", { name: "Deep Settings" })
    await sub2Trigger.click()

    // Still strictly 1 Sheet portal & 1 backdrop
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)

    // Level 1 panel stays mounted with `hidden`, Level 2 panel is active
    const subPanels = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-slot="action-sheet-sub-content"]',
      ),
    )
    expect(subPanels.length).toBe(2)
    expect(subPanels[0]!.hidden).toBe(true)
    expect(subPanels[1]!.hidden).toBe(false)

    // Focus moved to Level 2 Back button
    const level2Back = subPanels[1]!.querySelector<HTMLButtonElement>(
      '[data-slot="action-sheet-sub-back"]',
    )!
    await expect.poll(() => document.activeElement).toBe(level2Back)

    // prefers-reduced-motion disables transitions on active sub-panel
    const session = cdp()
    await session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    await nextFrames(2)
    expect(getComputedStyle(subPanels[1]!).transitionProperty).toBe("none")
    await session.send("Emulation.setEmulatedMedia", { features: [] })

    const depth2Axe = await runAxe(document.body)
    expect(depth2Axe.violations).toEqual([])

    // Escape at depth 2 pops ONLY to depth 1 (Sheet remains open!) and restores focus to sub2Trigger
    await userEvent.keyboard("{Escape}")
    await expect.element(level1Notify).toBeVisible()
    // Level 1 uncontrolled checkbox state survived drill-in & Back!
    await expect.element(level1Notify).toHaveAttribute("aria-checked", "true")
    await expect.poll(() => document.activeElement).toBe(sub2Trigger.element())
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)

    // Escape at depth 1 pops ONLY to root depth 0 (Sheet remains open!) and restores focus to sub1Trigger
    await userEvent.keyboard("{Escape}")
    await expect.element(rootPin).toBeVisible()
    // Root uncontrolled checkbox & radio state survived multi-level drill-in & Escape!
    await expect.element(rootPin).toHaveAttribute("aria-checked", "true")
    await expect.element(descRadio).toHaveAttribute("aria-checked", "true")
    await expect.poll(() => document.activeElement).toBe(sub1Trigger.element())
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)

    // Escape at root depth 0 closes the Sheet
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(0)
  })

  it("supports initialSectionId and controlledSectionId + onRootSectionChange on ActionSheetDrilldownProvider", async () => {
    await page.viewport(900, 768)
    const onInitialSectionChange = vi.fn()

    // 1. Uncontrolled `initialSectionId`
    const initialView = await render(
      <SheetActionSheetHarness
        defaultOpen
        initialSectionId="status"
        onRootSectionChange={onInitialSectionChange}
      >
        <ActionSheetSub id="status" title="Status">
          <ActionSheetSubTrigger>Status</ActionSheetSubTrigger>
          <ActionSheetSubContent>
            <ActionSheetItem closeOnClick={false}>In Progress</ActionSheetItem>
          </ActionSheetSubContent>
        </ActionSheetSub>
      </SheetActionSheetHarness>,
    )

    await expect
      .element(page.getByRole("menuitem", { name: "In Progress" }))
      .toBeVisible()

    // Escape pops initial section back to root and fires onRootSectionChange(null)
    await userEvent.keyboard("{Escape}")
    expect(onInitialSectionChange).toHaveBeenCalledWith(null)
    await expect
      .element(page.getByRole("menuitem", { name: "Status" }))
      .toBeVisible()

    await initialView.unmount()

    // 2. Controlled `controlledSectionId` + `onRootSectionChange`
    const onControlledChange = vi.fn()

    function ControlledSectionDemo() {
      const [sectionId, setSectionId] = useState<string | null>(null)

      return (
        <div>
          <button type="button" onClick={() => setSectionId("priority")}>
            Jump To Priority
          </button>
          <SheetActionSheetHarness
            defaultOpen
            controlledSectionId={sectionId}
            onRootSectionChange={(next) => {
              onControlledChange(next)
              setSectionId(next)
            }}
          >
            <ActionSheetSub id="status" title="Status">
              <ActionSheetSubTrigger>Status</ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem closeOnClick={false}>Open</ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
            <ActionSheetSub id="priority" title="Priority">
              <ActionSheetSubTrigger>Priority</ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem closeOnClick={false}>Urgent</ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </SheetActionSheetHarness>
        </div>
      )
    }

    await render(<ControlledSectionDemo />)

    const statusTrigger = page.getByRole("menuitem", { name: "Status" })
    await expect.element(statusTrigger).toBeVisible()

    // Click SubTrigger -> notifies onRootSectionChange("status") and drills in
    await statusTrigger.click()
    expect(onControlledChange).toHaveBeenLastCalledWith("status")
    await expect
      .element(page.getByRole("menuitem", { name: "Open" }))
      .toBeVisible()

    // Escape -> notifies onRootSectionChange(null), returns to root, restores focus to statusTrigger
    await userEvent.keyboard("{Escape}")
    expect(onControlledChange).toHaveBeenLastCalledWith(null)
    await expect.element(statusTrigger).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(statusTrigger.element())
  })

  it("honors defaultOpen and controlled open/onOpenChange on ActionSheetSub when rendered on Sheet (F9 regression)", async () => {
    await page.viewport(900, 768)

    // 1. Uncontrolled defaultOpen={true} opens the submenu immediately on mount
    const defaultOpenChange = vi.fn()
    const defaultOpenView = await render(
      <SheetActionSheetHarness defaultOpen>
        <ActionSheetSub
          id="share-default"
          title="Share"
          defaultOpen
          onOpenChange={defaultOpenChange}
        >
          <ActionSheetSubTrigger>Share</ActionSheetSubTrigger>
          <ActionSheetSubContent>
            <ActionSheetItem closeOnClick={false}>Copy link</ActionSheetItem>
          </ActionSheetSubContent>
        </ActionSheetSub>
      </SheetActionSheetHarness>,
    )

    await expect
      .element(page.getByRole("menuitem", { name: "Copy link" }))
      .toBeVisible()
    expect(defaultOpenChange).not.toHaveBeenCalled()

    // Clicking Back pops the submenu and fires onOpenChange(false)
    await page.getByRole("button", { name: "Back" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Share" }))
      .toBeVisible()
    expect(defaultOpenChange).toHaveBeenCalledWith(false)
    await defaultOpenView.unmount()

    // 2. Controlled open + onOpenChange on Sheet Sub
    const controlledCalls: boolean[] = []

    function ControlledSheetSubDemo({
      subOpen,
      onSubOpenChange,
    }: {
      readonly subOpen: boolean
      readonly onSubOpenChange: (next: boolean) => void
    }) {
      return (
        <SheetActionSheetHarness defaultOpen>
          <ActionSheetSub
            id="share-controlled"
            title="Share Controlled"
            open={subOpen}
            onOpenChange={onSubOpenChange}
          >
            <ActionSheetSubTrigger>Share Controlled</ActionSheetSubTrigger>
            <ActionSheetSubContent>
              <ActionSheetItem closeOnClick={false}>
                Controlled Leaf
              </ActionSheetItem>
            </ActionSheetSubContent>
          </ActionSheetSub>
        </SheetActionSheetHarness>
      )
    }

    let currentSubOpen = false
    let blockClose = false
    const handleControlledSubOpenChange = (next: boolean) => {
      controlledCalls.push(next)
      if (!next && blockClose) {
        return
      }
      currentSubOpen = next
      void controlledView.rerender(
        <ControlledSheetSubDemo
          subOpen={currentSubOpen}
          onSubOpenChange={handleControlledSubOpenChange}
        />,
      )
    }

    const controlledView = await render(
      <ControlledSheetSubDemo
        subOpen={currentSubOpen}
        onSubOpenChange={handleControlledSubOpenChange}
      />,
    )
    const subTrigger = page.getByRole("menuitem", { name: "Share Controlled" })
    const leaf = page.getByRole("menuitem", { name: "Controlled Leaf" })

    await expect.element(subTrigger).toBeVisible()
    await expect.element(leaf).not.toBeInTheDocument()

    // Clicking SubTrigger delegates to onOpenChange(true) -> parent sets open=true -> drills in
    await subTrigger.click()
    expect(controlledCalls).toEqual([true])
    await expect.element(leaf).toBeVisible()

    // Clicking Back delegates to onOpenChange(false) -> parent sets open=false -> pops back
    await page.getByRole("button", { name: "Back" }).click()
    expect(controlledCalls).toEqual([true, false])
    await expect.element(subTrigger).toBeVisible()
    await expect.poll(() => document.activeElement).toBe(subTrigger.element())

    // Programmatic open=true pushes onto drilldown without firing redundant onOpenChange
    currentSubOpen = true
    await controlledView.rerender(
      <ControlledSheetSubDemo
        subOpen={currentSubOpen}
        onSubOpenChange={handleControlledSubOpenChange}
      />,
    )
    await expect.element(leaf).toBeVisible()
    expect(controlledCalls).toEqual([true, false])

    // Escape delegates to onOpenChange(false) and pops when allowed
    await userEvent.keyboard("{Escape}")
    expect(controlledCalls).toEqual([true, false, false])
    await expect.element(subTrigger).toBeVisible()

    // When parent refuses to close (blockClose=true), Back & Escape keep submenu open
    blockClose = true
    currentSubOpen = true
    await controlledView.rerender(
      <ControlledSheetSubDemo
        subOpen={currentSubOpen}
        onSubOpenChange={handleControlledSubOpenChange}
      />,
    )
    await expect.element(leaf).toBeVisible()
    await page.getByRole("button", { name: "Back" }).click()
    expect(controlledCalls).toEqual([true, false, false, false])
    await expect.element(leaf).toBeVisible()
    await userEvent.keyboard("{Escape}")
    expect(controlledCalls).toEqual([true, false, false, false, false])
    await expect.element(leaf).toBeVisible()

    await controlledView.unmount()
  })
})
