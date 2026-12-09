import { useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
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
  ActionSheetGroup,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetList,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
} from "@/components/ui/action-sheet-items"
import {
  DrilldownProvider,
  useDrilldownController,
} from "@/components/ui/responsive-drilldown"
import {
  ActionSheetClose,
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetHeader,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ActionSheetSurfaceContent,
  ActionSheetTitle,
  ResponsiveMenuProvider,
} from "../../setup/action-sheet-test-wrappers"
import {
  DrawerSurfaceBody,
  DrawerSurfaceContent,
} from "@/components/ui/drawer-surface"
import { SheetSurfaceBody } from "@/components/ui/sheet-surface"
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
import { runAxe } from "../../setup/axe"
import {
  dispatchVerticalSwipeDismiss,
  emulateCoarseTouch,
  emulateReducedMotion,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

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
        <DrawerSurfaceContent
          edge={edge}
          open={open}
          componentName="TestDrawerMenu"
        >
          <DrawerHeader>
            <DrawerTitle>Actions</DrawerTitle>
          </DrawerHeader>
          <DrawerSurfaceBody>
            <ActionSheetList aria-label="Actions" className="p-2">
              {children}
            </ActionSheetList>
          </DrawerSurfaceBody>
        </DrawerSurfaceContent>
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
  const drilldown = useDrilldownController()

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
          <DrilldownProvider
            initialSectionId={initialSectionId}
            controlledSectionId={controlledSectionId}
            onRootSectionChange={onRootSectionChange}
          >
            <SheetSurfaceBody>
              <ActionSheetList aria-label="Sheet actions" className="p-2">
                {children}
              </ActionSheetList>
            </SheetSurfaceBody>
          </DrilldownProvider>
        </SheetContent>
      </Sheet>
    </ResponsiveMenuProvider>
  )
}

describe("responsive-action-sheet", () => {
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
              <ActionSheetLabel>Layout</ActionSheetLabel>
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
          <button type="button" data-testid="after-menu-btn">
            After Menu
          </button>
        </ResponsiveMenuProvider>
      )
    }

    await render(
      <main>
        <InteractiveMenuDemo />
      </main>,
    )

    // Linked Group/Label semantics (both ActionSheetGroup and ActionSheetRadioGroup)
    const accountGroup = page.getByRole("group", { name: "Account" })
    await expect.element(accountGroup).toBeVisible()
    const layoutRadioGroup = page.getByRole("group", { name: "Layout" })
    await expect.element(layoutRadioGroup).toBeVisible()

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

    // Typeahead: typing "g" jumps to "Grid View"; typing "c" cycles Compact -> Comfortable
    await userEvent.keyboard("g")
    expect(document.activeElement).toBe(gridRadio.element())
    await new Promise((resolve) => setTimeout(resolve, 550))
    await userEvent.keyboard("c")
    expect(document.activeElement).toBe(
      page.getByRole("menuitemradio", { name: "Compact" }).element(),
    )
    await userEvent.keyboard("c")
    expect(document.activeElement).toBe(comfortableRadio.element())

    // WAI-ARIA roving tabIndex: only the active item has tabIndex=0 so Tab exits the menu
    await userEvent.keyboard("{Home}")
    expect(profileLink.element().getAttribute("tabindex")).toBe("0")
    expect(stayOpenItem.element().getAttribute("tabindex")).toBe("-1")
    await userEvent.tab()
    expect(document.activeElement).toBe(
      page.getByTestId("after-menu-btn").element(),
    )
    await userEvent.tab({ shift: true })
    expect(document.activeElement).toBe(profileLink.element())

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

    await emulateCoarseTouch(390, 844, { setViewport: false })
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

    // Nested Back button exposes >= 44px touch hit target via ::after expansion
    const backBtn = page.getByRole("button", { name: "Back" })
    await expect.element(backBtn).toBeVisible()
    const backAfterStyle = getComputedStyle(backBtn.element(), "::after")
    expect(parseFloat(backAfterStyle.height)).toBeGreaterThanOrEqual(44)
    expect(parseFloat(backAfterStyle.width)).toBeGreaterThanOrEqual(44)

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

  it("supports multi-level Sheet drill-down in one portal, preserves hidden state, intercepts Escape, manages focus, and passes axe", async () => {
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
      '[data-slot="drilldown-root"]',
    )
    expect(rootPanel?.hidden).toBe(true)

    // Focus moves to Level 1 Back button on push, with >= 44px touch hit target
    const level1Back = page.getByRole("button", { name: "Back" })
    await expect.element(level1Back).toBeVisible()
    const level1AfterStyle = getComputedStyle(level1Back.element(), "::after")
    expect(parseFloat(level1AfterStyle.height)).toBeGreaterThanOrEqual(44)
    expect(parseFloat(level1AfterStyle.width)).toBeGreaterThanOrEqual(44)
    await expect.poll(() => document.activeElement).toBe(level1Back.element())

    // Sheet submenu panel exposes role="region" named by its <h3> heading
    const level1Region = page.getByRole("region", { name: "More Options" })
    await expect.element(level1Region).toBeVisible()
    const level1Heading = page.getByRole("heading", {
      level: 3,
      name: "More Options",
    })
    await expect.element(level1Heading).toBeVisible()

    // Back header clears SheetContent's top-right close button (no overlap)
    const sheetCloseEl = document.querySelector<HTMLElement>(
      '[data-slot="sheet-close"]',
    )
    const subHeaderEl = document.querySelector<HTMLElement>(
      '[data-slot="action-sheet-sub-content"][data-active] [data-drilldown-part="sub-header"]',
    )
    expect(sheetCloseEl).not.toBeNull()
    expect(subHeaderEl).not.toBeNull()
    const closeRect = sheetCloseEl!.getBoundingClientRect()
    const titleEl = subHeaderEl!.querySelector<HTMLElement>(
      '[data-slot="drilldown-sub-title"]',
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
      '[data-drilldown-part="sub-back"]',
    )!
    await expect.poll(() => document.activeElement).toBe(level2Back)

    // prefers-reduced-motion disables transitions on active sub-panel
    await emulateReducedMotion("reduce")
    expect(getComputedStyle(subPanels[1]!).transitionProperty).toBe("none")
    await emulateReducedMotion("no-preference")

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

    // Escape pops initial section back to root and fires onRootSectionChange(null, closeDetails)
    await userEvent.keyboard("{Escape}")
    expect(onInitialSectionChange).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ reason: "escape-key" }),
    )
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

    // Clicking Back pops the submenu and fires onOpenChange(false, details)
    await page.getByRole("button", { name: "Back" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Share" }))
      .toBeVisible()
    expect(defaultOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "close-press", isCanceled: false }),
    )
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

  it("supports loopFocus={false}, ArrowRight/ArrowLeft submenu navigation, Back ArrowDown handoff, Enter/Space on non-button render targets, and disabled ActionSheetSub", async () => {
    await page.viewport(900, 768)
    const onCustomDivActivate = vi.fn()
    const onDisabledSubOpen = vi.fn()

    await render(
      <SheetActionSheetHarness defaultOpen>
        <ActionSheetList
          aria-label="Clamped menu"
          loopFocus={false}
          data-testid="clamped-list"
        >
          <ActionSheetItem
            render={<div />}
            closeOnClick={false}
            onClick={onCustomDivActivate}
          >
            Custom Div Action
          </ActionSheetItem>
          <ActionSheetSub id="enabled-sub" title="Enabled Sub">
            <ActionSheetSubTrigger>Enabled Sub</ActionSheetSubTrigger>
            <ActionSheetSubContent>
              <ActionSheetItem closeOnClick={false}>
                First Sub Item
              </ActionSheetItem>
              <ActionSheetItem closeOnClick={false}>
                Second Sub Item
              </ActionSheetItem>
            </ActionSheetSubContent>
          </ActionSheetSub>
          <ActionSheetSub
            id="disabled-sub"
            title="Disabled Sub"
            disabled
            onOpenChange={onDisabledSubOpen}
          >
            <ActionSheetSubTrigger>Disabled Sub</ActionSheetSubTrigger>
            <ActionSheetSubContent>
              <ActionSheetItem>Unreachable</ActionSheetItem>
            </ActionSheetSubContent>
          </ActionSheetSub>
        </ActionSheetList>
      </SheetActionSheetHarness>,
    )

    const customDivItem = page.getByRole("menuitem", {
      name: "Custom Div Action",
    })
    const enabledSubTrigger = page.getByRole("menuitem", {
      name: "Enabled Sub",
    })
    const disabledSubTrigger = page.getByRole("menuitem", {
      name: "Disabled Sub",
    })

    await expect.element(customDivItem).toBeVisible()
    expect(customDivItem.element().tagName).toBe("DIV")
    await expect
      .element(disabledSubTrigger)
      .toHaveAttribute("aria-disabled", "true")

    // Enter and Space activate non-button render target
    ;(customDivItem.element() as HTMLElement).focus()
    await userEvent.keyboard("{Enter}")
    expect(onCustomDivActivate).toHaveBeenCalledTimes(1)
    await userEvent.keyboard(" ")
    expect(onCustomDivActivate).toHaveBeenCalledTimes(2)

    // loopFocus={false}: ArrowUp on first item stays on first item
    await userEvent.keyboard("{ArrowUp}")
    expect(document.activeElement).toBe(customDivItem.element())

    // ArrowDown moves to Enabled Sub, next ArrowDown clamps (Disabled Sub is skipped and loopFocus is false)
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(enabledSubTrigger.element())
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(enabledSubTrigger.element())

    // ArrowRight opens Enabled Sub on Sheet and focuses Back button
    await userEvent.keyboard("{ArrowRight}")
    const backBtn = page.getByRole("button", { name: "Back" })
    await expect.element(backBtn).toBeVisible()
    await expect.poll(() => document.activeElement).toBe(backBtn.element())

    // ArrowDown on Back header button hands focus into submenu ActionSheetList
    await userEvent.keyboard("{ArrowDown}")
    const firstSubItem = page.getByRole("menuitem", { name: "First Sub Item" })
    expect(document.activeElement).toBe(firstSubItem.element())

    // ArrowLeft inside submenu pops back to root and restores focus to Enabled Sub trigger
    await userEvent.keyboard("{ArrowLeft}")
    await expect.element(enabledSubTrigger).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(enabledSubTrigger.element())

    // Disabled Sub never opens via click or ArrowRight
    expect(onDisabledSubOpen).not.toHaveBeenCalled()
  })

  it("focuses Back button on mount for initialSectionId, cleans up drilldown path when an open Sheet ActionSheetSub unmounts, and notifies controlled sub on closeAll()", async () => {
    await page.viewport(900, 768)

    // 1. Initial focus when initialSectionId is set on mount (slotElement === null race fix)
    const initialView = await render(
      <SheetActionSheetHarness defaultOpen initialSectionId="details">
        <ActionSheetSub id="details" title="Details">
          <ActionSheetSubTrigger>Details</ActionSheetSubTrigger>
          <ActionSheetSubContent>
            <ActionSheetItem closeOnClick={false}>Detail Row</ActionSheetItem>
          </ActionSheetSubContent>
        </ActionSheetSub>
      </SheetActionSheetHarness>,
    )

    const initialBack = page.getByRole("button", { name: "Back" })
    await expect.element(initialBack).toBeVisible()
    await expect.poll(() => document.activeElement).toBe(initialBack.element())
    await initialView.unmount()

    // 2. Unmounting an open ActionSheetSub on Sheet removes it so root becomes visible (no blank hidden Sheet)
    function UnmountOpenSubDemo() {
      const [showSub, setShowSub] = useState(true)

      return (
        <div>
          <button
            type="button"
            data-testid="unmount-sub-btn"
            onClick={() => setShowSub(false)}
          >
            Unmount Sub
          </button>
          <SheetActionSheetHarness defaultOpen>
            <ActionSheetItem closeOnClick={false}>
              Root Survivor
            </ActionSheetItem>
            {showSub ? (
              <ActionSheetSub id="ephemeral" title="Ephemeral" defaultOpen>
                <ActionSheetSubTrigger>Ephemeral</ActionSheetSubTrigger>
                <ActionSheetSubContent>
                  <ActionSheetItem closeOnClick={false}>
                    Ephemeral Child
                  </ActionSheetItem>
                </ActionSheetSubContent>
              </ActionSheetSub>
            ) : null}
          </SheetActionSheetHarness>
        </div>
      )
    }

    const unmountView = await render(<UnmountOpenSubDemo />)
    await expect
      .element(page.getByRole("menuitem", { name: "Ephemeral Child" }))
      .toBeVisible()

    // Programmatically trigger unmount of the open submenu while Sheet stays open
    ;(
      page.getByTestId("unmount-sub-btn").element() as HTMLButtonElement
    ).click()

    await expect
      .element(page.getByRole("menuitem", { name: "Root Survivor" }))
      .toBeVisible()
    await unmountView.unmount()

    // 3. Controlled ActionSheetSub receives onOpenChange(false) when leaf item triggers closeAll()
    const onControlledSubChange = vi.fn()
    function ControlledCloseAllDemo() {
      const [subOpen, setSubOpen] = useState(true)
      return (
        <SheetActionSheetHarness defaultOpen>
          <ActionSheetSub
            id="controlled-close-all"
            title="Controlled Close All"
            open={subOpen}
            onOpenChange={(next) => {
              onControlledSubChange(next)
              setSubOpen(next)
            }}
          >
            <ActionSheetSubTrigger>Controlled Close All</ActionSheetSubTrigger>
            <ActionSheetSubContent>
              <ActionSheetItem>Finish & Close All</ActionSheetItem>
            </ActionSheetSubContent>
          </ActionSheetSub>
        </SheetActionSheetHarness>
      )
    }

    const closeAllView = await render(<ControlledCloseAllDemo />)
    const finishItem = page.getByRole("menuitem", {
      name: "Finish & Close All",
    })
    await expect.element(finishItem).toBeVisible()
    await finishItem.click()
    expect(onControlledSubChange).toHaveBeenCalledTimes(1)
    expect(onControlledSubChange).toHaveBeenCalledWith(false)
    await closeAllView.unmount()
  })

  it("renders ActionSheetSurfaceContent with portal slots for wrapped Header/Title/Footer, title-linked aria-labelledby, nativeButton={false} Close, and natural Sheet unmount drill-down reset", async () => {
    await page.viewport(900, 768)

    function WrappedChromeHeader() {
      return (
        <ActionSheetHeader>
          <ActionSheetTitle>Document Actions</ActionSheetTitle>
          <ActionSheetDescription>Manage this document</ActionSheetDescription>
        </ActionSheetHeader>
      )
    }

    function WrappedChromeFooter() {
      return (
        <ActionSheetFooter>
          <ActionSheetClose render={<Button variant="outline" />}>
            Done
          </ActionSheetClose>
        </ActionSheetFooter>
      )
    }

    function SurfaceContentDemo() {
      const [surface, setSurface] = useState<"sheet" | "drawer">("sheet")
      const [open, setOpen] = useState(true)
      const drilldown = useDrilldownController()

      return (
        <div>
          <button
            type="button"
            data-testid="swap-surface-btn"
            onClick={() =>
              setSurface((prev) => (prev === "sheet" ? "drawer" : "sheet"))
            }
          >
            Swap Surface
          </button>
          <ResponsiveMenuProvider
            surface={surface}
            edge={surface === "sheet" ? "right" : "bottom"}
            open={open}
            closeAll={() => {
              drilldown.reset()
              setOpen(false)
            }}
            drilldownController={drilldown}
          >
            {surface === "sheet" ? (
              <Sheet
                open={open}
                onOpenChange={(nextOpen, details) => {
                  drilldown.handleSheetOpenChange(nextOpen, details, setOpen)
                }}
              >
                <ActionSheetSurfaceContent>
                  <WrappedChromeHeader />
                  <ActionSheetGroup>
                    <ActionSheetLabel>File</ActionSheetLabel>
                    <ActionSheetItem closeOnClick={false}>
                      Rename
                    </ActionSheetItem>
                  </ActionSheetGroup>
                  <ActionSheetSub
                    id="export-default"
                    title="Export"
                    defaultOpen
                  >
                    <ActionSheetSubTrigger>Export</ActionSheetSubTrigger>
                    <ActionSheetSubContent>
                      <ActionSheetItem closeOnClick={false}>
                        Export PDF
                      </ActionSheetItem>
                    </ActionSheetSubContent>
                  </ActionSheetSub>
                  <WrappedChromeFooter />
                </ActionSheetSurfaceContent>
              </Sheet>
            ) : (
              <Drawer open={open} onOpenChange={setOpen}>
                <ActionSheetSurfaceContent>
                  <WrappedChromeHeader />
                  <ActionSheetGroup>
                    <ActionSheetLabel>File</ActionSheetLabel>
                    <ActionSheetItem closeOnClick={false}>
                      Rename
                    </ActionSheetItem>
                  </ActionSheetGroup>
                  <WrappedChromeFooter />
                </ActionSheetSurfaceContent>
              </Drawer>
            )}
          </ResponsiveMenuProvider>
        </div>
      )
    }

    const view = await render(<SurfaceContentDemo />)

    // defaultOpen submenu stays open on initial mount
    await expect
      .element(page.getByRole("menuitem", { name: "Export PDF" }))
      .toBeVisible()

    // Pop back to root so we can verify wrapped Header/Title/Footer slots & aria-labelledby
    await page.getByRole("button", { name: "Back" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Rename" }))
      .toBeVisible()

    // Wrapped Header and Footer were portaled OUTSIDE role="menu"
    const menuEl = document.querySelector<HTMLElement>(
      '[data-slot="action-sheet-list"][role="menu"]',
    )!
    const titleEl = document.querySelector<HTMLElement>(
      '[data-slot="sheet-title"]',
    )!
    const footerEl = document.querySelector<HTMLElement>(
      '[data-slot="sheet-footer"]',
    )!
    expect(menuEl.contains(titleEl)).toBe(false)
    expect(menuEl.contains(footerEl)).toBe(false)
    // List is named by the mounted Title ID (not hardcoded "Menu")
    expect(menuEl.getAttribute("aria-labelledby")).toBe(titleEl.id)
    expect(menuEl.getAttribute("aria-label")).toBeNull()
    // Because Header is mounted, Sheet close clearance is not stacked onto the menu list
    expect(parseFloat(getComputedStyle(menuEl).paddingTop)).toBeLessThan(32)

    const sheetAxe = await runAxe(document.body)
    expect(sheetAxe.violations).toEqual([])

    // Swap Surface to Drawer -> unmounts ActionSheetDrilldownProvider cleanly and passes axe
    ;(
      page.getByTestId("swap-surface-btn").element() as HTMLButtonElement
    ).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Rename" }))
      .toBeVisible()
    const drawerTitleEl = document.querySelector<HTMLElement>(
      '[data-slot="drawer-title"]',
    )!
    const drawerMenuEl = document.querySelector<HTMLElement>(
      '[data-slot="action-sheet-list"][role="menu"]',
    )!
    expect(drawerMenuEl.contains(drawerTitleEl)).toBe(false)
    expect(drawerMenuEl.getAttribute("aria-labelledby")).toBe(drawerTitleEl.id)

    const drawerAxe = await runAxe(document.body)
    expect(drawerAxe.violations).toEqual([])
    await view.unmount()

    // Verify ActionSheetClose returns null on non-adapted surfaces and mounts once in trailingSlot on Drawer/Sheet
    const closeView = await render(
      <ResponsiveMenuProvider surface="dropdown" open>
        <ActionSheetClose
          nativeButton={false}
          render={<span data-testid="non-native-close" />}
        >
          Close Menu
        </ActionSheetClose>
      </ResponsiveMenuProvider>,
    )
    expect(
      document.querySelector('[data-testid="non-native-close"]'),
    ).toBeNull()
    await closeView.unmount()

    let closeRefMounts = 0
    let mountedInsideMenuRole = false
    const slotCloseView = await render(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <Sheet open>
          <ActionSheetSurfaceContent>
            <ActionSheetItem closeOnClick={false}>Rename</ActionSheetItem>
            <ActionSheetClose
              ref={(node) => {
                if (node !== null) {
                  closeRefMounts += 1
                  if (node.closest('[role="menu"]') !== null) {
                    mountedInsideMenuRole = true
                  }
                }
              }}
              render={<Button variant="outline" />}
            >
              Direct Slot Close
            </ActionSheetClose>
          </ActionSheetSurfaceContent>
        </Sheet>
      </ResponsiveMenuProvider>,
    )
    await expect
      .element(page.getByRole("button", { name: "Direct Slot Close" }))
      .toBeVisible()
    expect(closeRefMounts).toBe(1)
    expect(mountedInsideMenuRole).toBe(false)
    await slotCloseView.unmount()
  })

  it("contains ActionSheetList keyboard handling across React portals on nested Drawer and Sheet submenus (Back button, typeahead miss, empty list)", async () => {
    await page.viewport(900, 768)

    for (const surface of ["drawer", "sheet"] as const) {
      function PortalKeyboardHarness() {
        const [open, setOpen] = useState(true)
        const drilldown = useDrilldownController()
        const body = (
          <ActionSheetSurfaceContent>
            <ActionSheetItem closeOnClick={false}>Rename</ActionSheetItem>
            <ActionSheetSub id="sub-populated" title="Share">
              <ActionSheetSubTrigger>Share</ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem closeOnClick={false}>
                  Copy Link
                </ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
            <ActionSheetSub id="sub-empty" title="Empty Sub">
              <ActionSheetSubTrigger>Empty Sub</ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <div data-testid="empty-placeholder">Nothing here</div>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </ActionSheetSurfaceContent>
        )

        return (
          <ResponsiveMenuProvider
            surface={surface}
            edge={surface === "sheet" ? "right" : "bottom"}
            open={open}
            closeAll={() => {
              drilldown.reset()
              setOpen(false)
            }}
            drilldownController={drilldown}
          >
            {surface === "sheet" ? (
              <Sheet
                open={open}
                onOpenChange={(nextOpen, details) => {
                  drilldown.handleSheetOpenChange(nextOpen, details, setOpen)
                }}
              >
                {body}
              </Sheet>
            ) : (
              <Drawer open={open} onOpenChange={setOpen}>
                {body}
              </Drawer>
            )}
          </ResponsiveMenuProvider>
        )
      }

      const view = await render(<PortalKeyboardHarness />)

      // 1. Populated submenu: Back button keys and typeahead miss must NOT move focus to ancestor list
      await page.getByRole("menuitem", { name: "Share" }).click()
      const copyLink = page.getByRole("menuitem", { name: "Copy Link" })
      await expect.element(copyLink).toBeVisible()

      const backBtn = document.querySelector<HTMLButtonElement>(
        '[data-drilldown-part="sub-back"]',
      )!
      backBtn.focus()
      expect(document.activeElement).toBe(backBtn)

      await userEvent.keyboard("{Home}")
      expect(document.activeElement).toBe(backBtn)
      await userEvent.keyboard("{End}")
      expect(document.activeElement).toBe(backBtn)
      await userEvent.keyboard("{ArrowUp}")
      expect(document.activeElement).toBe(backBtn)
      await userEvent.keyboard("r")
      expect(document.activeElement).toBe(backBtn)

      // Typeahead miss on Copy Link ("r" matches ancestor "Rename", NOT any submenu item)
      const copyLinkEl = copyLink.element() as HTMLElement
      copyLinkEl.focus()
      expect(document.activeElement).toBe(copyLinkEl)
      await userEvent.keyboard("r")
      expect(document.activeElement).toBe(copyLinkEl)

      // Return to root and open empty submenu
      await page.getByRole("button", { name: "Back" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Empty Sub" }))
        .toBeVisible()
      await page.getByRole("menuitem", { name: "Empty Sub" }).click()
      await expect.element(page.getByTestId("empty-placeholder")).toBeVisible()

      // 2. Empty submenu: Back button ArrowDown/ArrowUp/Home/End/typeahead must NOT steal focus to ancestor
      const emptyBackBtn = document.querySelector<HTMLButtonElement>(
        '[data-drilldown-part="sub-back"]',
      )!
      emptyBackBtn.focus()
      expect(document.activeElement).toBe(emptyBackBtn)

      await userEvent.keyboard("{ArrowDown}")
      expect(document.activeElement).toBe(emptyBackBtn)
      await userEvent.keyboard("{ArrowUp}")
      expect(document.activeElement).toBe(emptyBackBtn)
      await userEvent.keyboard("{Home}")
      expect(document.activeElement).toBe(emptyBackBtn)
      await userEvent.keyboard("{End}")
      expect(document.activeElement).toBe(emptyBackBtn)
      await userEvent.keyboard("r")
      expect(document.activeElement).toBe(emptyBackBtn)

      await view.unmount()
    }
  })

  it("emits homogeneous cancelable ChangeEventDetails on CheckboxItem, RadioGroup (with Object.is values), and ActionSheetSub across Drawer and Sheet", async () => {
    await page.viewport(900, 768)

    for (const surface of ["drawer", "sheet"] as const) {
      let cancelCheckbox = true
      let cancelRadio = true
      let cancelSubOpen = true
      let cancelSubClose = true
      const checkboxReasons: string[] = []
      const radioReasons: string[] = []
      const radioValues: unknown[] = []
      const subEvents: Array<{
        readonly open: boolean
        readonly reason: string
      }> = []
      const onCloseAll = vi.fn()
      const objectOption = { id: "obj-2" }

      function CancelableHarness() {
        const [open, setOpen] = useState(true)
        const drilldown = useDrilldownController()
        const body = (
          <ActionSheetSurfaceContent>
            <ActionSheetCheckboxItem
              defaultChecked={false}
              closeOnClick
              onCheckedChange={(_next, details) => {
                checkboxReasons.push(details.reason)
                if (cancelCheckbox) {
                  details.cancel()
                }
              }}
            >
              Show Sidebar
            </ActionSheetCheckboxItem>
            <ActionSheetRadioGroup
              defaultValue={1 as unknown}
              onValueChange={(next, details) => {
                radioValues.push(next)
                radioReasons.push(details.reason)
                if (cancelRadio) {
                  details.cancel()
                }
              }}
            >
              <ActionSheetRadioItem value={1}>One</ActionSheetRadioItem>
              <ActionSheetRadioItem value={objectOption}>
                Two Object
              </ActionSheetRadioItem>
            </ActionSheetRadioGroup>
            <ActionSheetSub
              id={`cancelable-sub-${surface}`}
              title="Details"
              onOpenChange={(nextOpen, details) => {
                subEvents.push({ open: nextOpen, reason: details.reason })
                if (nextOpen && cancelSubOpen) {
                  details.cancel()
                } else if (!nextOpen && cancelSubClose) {
                  details.cancel()
                }
              }}
            >
              <ActionSheetSubTrigger>Details</ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem closeOnClick={false}>Sub Item</ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </ActionSheetSurfaceContent>
        )

        return (
          <ResponsiveMenuProvider
            surface={surface}
            edge={surface === "sheet" ? "right" : "bottom"}
            open={open}
            closeAll={() => {
              onCloseAll()
              drilldown.reset()
              setOpen(false)
            }}
            drilldownController={drilldown}
          >
            {surface === "sheet" ? (
              <Sheet
                open={open}
                onOpenChange={(nextOpen, details) => {
                  drilldown.handleSheetOpenChange(nextOpen, details, setOpen)
                }}
              >
                {body}
              </Sheet>
            ) : (
              <Drawer open={open} onOpenChange={setOpen}>
                {body}
              </Drawer>
            )}
          </ResponsiveMenuProvider>
        )
      }

      const view = await render(<CancelableHarness />)

      // 1. CheckboxItem veto prevents state toggle AND closeOnClick
      const checkbox = page.getByRole("menuitemcheckbox", {
        name: "Show Sidebar",
      })
      await expect.element(checkbox).toHaveAttribute("aria-checked", "false")
      await checkbox.click()
      expect(checkboxReasons).toEqual(["item-press"])
      await expect.element(checkbox).toHaveAttribute("aria-checked", "false")
      expect(onCloseAll).not.toHaveBeenCalled()

      // 2. RadioGroup veto prevents Object.is non-string selection AND closeOnClick
      const radioOne = page.getByRole("menuitemradio", { name: "One" })
      const radioTwo = page.getByRole("menuitemradio", { name: "Two Object" })
      await expect.element(radioOne).toHaveAttribute("aria-checked", "true")
      await expect.element(radioTwo).toHaveAttribute("aria-checked", "false")
      await radioTwo.click()
      expect(radioReasons).toEqual(["item-press"])
      expect(radioValues).toEqual([objectOption])
      await expect.element(radioOne).toHaveAttribute("aria-checked", "true")
      await expect.element(radioTwo).toHaveAttribute("aria-checked", "false")
      expect(onCloseAll).not.toHaveBeenCalled()

      // 3. ActionSheetSub open veto blocks opening
      const subTrigger = page.getByRole("menuitem", { name: "Details" })
      await subTrigger.click()
      expect(subEvents).toEqual([{ open: true, reason: "trigger-press" }])
      expect(
        document.querySelector('[data-drilldown-part="sub-back"]'),
      ).toBeNull()

      // Allow open -> opens cleanly
      cancelSubOpen = false
      await subTrigger.click()
      const subItem = page.getByRole("menuitem", { name: "Sub Item" })
      await expect.element(subItem).toBeVisible()
      expect(subEvents).toEqual([
        { open: true, reason: "trigger-press" },
        { open: true, reason: "trigger-press" },
      ])

      // Veto Back button close -> submenu stays open
      await page.getByRole("button", { name: "Back" }).click()
      await expect.element(subItem).toBeVisible()
      expect(subEvents.at(-1)).toEqual({ open: false, reason: "close-press" })

      // Veto Escape close -> submenu stays open
      await userEvent.keyboard("{Escape}")
      await expect.element(subItem).toBeVisible()
      expect(subEvents.at(-1)).toEqual({ open: false, reason: "escape-key" })

      // Allow close -> Back pops submenu cleanly
      cancelSubClose = false
      await page.getByRole("button", { name: "Back" }).click()
      await expect.element(subItem).not.toBeInTheDocument()
      expect(subEvents.at(-1)).toEqual({ open: false, reason: "close-press" })

      // Allow non-string Object.is radio selection -> selects Two Object cleanly
      cancelRadio = false
      await radioTwo.click()
      await expect.element(radioTwo).toHaveAttribute("aria-checked", "true")
      await expect.element(radioOne).toHaveAttribute("aria-checked", "false")
      expect(onCloseAll).not.toHaveBeenCalled()

      // Allow checkbox toggle -> updates & triggers closeAll
      cancelCheckbox = false
      await checkbox.click()
      expect(onCloseAll).toHaveBeenCalledTimes(1)

      await view.unmount()
    }
  })

  it("ignores portal/editable keystrokes on ActionSheetItem/SubTrigger and supports ButtonPrimitive state & nativeButton={false}", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    const onItemClick = vi.fn()
    const onSubOpenChange = vi.fn()
    const portalHost = document.createElement("div")
    document.body.appendChild(portalHost)

    // 1. Portal bubbling + editable input + SVG inside contenteditable on Sheet rows
    const guardView = await render(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <ActionSheetList aria-label="Guard list">
          <ActionSheetItem
            render={<div />}
            closeOnClick={false}
            onClick={onItemClick}
          >
            <span>Row with input</span>
            <input type="text" aria-label="Row input" />
            <div contentEditable suppressContentEditableWarning>
              <svg data-testid="ce-svg" tabIndex={0}>
                <rect width="10" height="10" />
              </svg>
            </div>
            {createPortal(
              <button type="button" data-testid="portal-row-btn">
                Portal child
              </button>,
              portalHost,
            )}
          </ActionSheetItem>

          <ActionSheetSub id="guard-sub" onOpenChange={onSubOpenChange}>
            <ActionSheetSubTrigger render={<div />} nativeButton={false}>
              <span>Sub with input</span>
              <input type="text" aria-label="Sub input" />
              {createPortal(
                <button type="button" data-testid="portal-sub-btn">
                  Portal sub child
                </button>,
                portalHost,
              )}
            </ActionSheetSubTrigger>
            <ActionSheetSubContent>
              <ActionSheetItem>Inside sub</ActionSheetItem>
            </ActionSheetSubContent>
          </ActionSheetSub>
        </ActionSheetList>
      </ResponsiveMenuProvider>,
    )

    // Sheet SubTrigger must not leak nativeButton onto DOM
    const subTriggerEl = document.querySelector<HTMLElement>(
      '[data-slot="action-sheet-sub-trigger"]',
    )
    expect(subTriggerEl?.hasAttribute("nativebutton")).toBe(false)

    // Typing Enter/Space inside nested <input> must NOT fire ActionSheetItem.click()
    const rowInput = page.getByRole("textbox", { name: "Row input" })
    await rowInput.click()
    onItemClick.mockClear()
    await userEvent.keyboard("{Enter} ")
    expect(onItemClick).not.toHaveBeenCalled()

    // Pressing Enter/Space on an SVG descendant inside contentEditable must NOT fire ActionSheetItem.click()
    const ceSvg = document.querySelector<SVGSVGElement>(
      '[data-testid="ce-svg"]',
    )!
    ceSvg.focus()
    onItemClick.mockClear()
    await userEvent.keyboard("{Enter} ")
    expect(onItemClick).not.toHaveBeenCalled()

    // Pressing Enter/Space on a portaled button must NOT bubble to ActionSheetItem.click()
    const portalRowBtn = page.getByTestId("portal-row-btn")
    portalRowBtn.element().focus()
    onItemClick.mockClear()
    await userEvent.keyboard("{Enter} ")
    expect(onItemClick).not.toHaveBeenCalled()

    // Pressing ArrowRight/Enter inside SubTrigger's nested <input> or portal must NOT open submenu
    const subInput = page.getByRole("textbox", { name: "Sub input" })
    await subInput.click()
    onSubOpenChange.mockClear()
    await userEvent.keyboard("{ArrowRight}{Enter} ")
    expect(onSubOpenChange).not.toHaveBeenCalled()

    const portalSubBtn = page.getByTestId("portal-sub-btn")
    portalSubBtn.element().focus()
    onSubOpenChange.mockClear()
    await userEvent.keyboard("{ArrowRight}{Enter} ")
    expect(onSubOpenChange).not.toHaveBeenCalled()

    await guardView.unmount()
    portalHost.remove()

    // 2. event.preventBaseUIHandler() works without throwing and prevents row activation across all row types
    const onPreventedCloseAll = vi.fn()
    const onPreventedChecked = vi.fn()
    const onPreventedRadio = vi.fn()
    const onPreventedSub = vi.fn()
    const preventView = await render(
      <ResponsiveMenuProvider
        surface="sheet"
        edge="right"
        open
        closeAll={onPreventedCloseAll}
      >
        <DrilldownProvider>
          <ActionSheetList aria-label="PreventBaseUIHandler list">
            <ActionSheetItem
              onClick={(event) => {
                event.preventBaseUIHandler()
              }}
            >
              Prevented Item
            </ActionSheetItem>
            <ActionSheetCheckboxItem
              defaultChecked={false}
              onCheckedChange={onPreventedChecked}
              onClick={(event) => {
                event.preventBaseUIHandler()
              }}
            >
              Prevented Checkbox
            </ActionSheetCheckboxItem>
            <ActionSheetRadioGroup
              defaultValue="a"
              onValueChange={onPreventedRadio}
            >
              <ActionSheetRadioItem
                value="b"
                onClick={(event) => {
                  event.preventBaseUIHandler()
                }}
              >
                Prevented Radio
              </ActionSheetRadioItem>
            </ActionSheetRadioGroup>
            <ActionSheetSub id="prevented-sub" onOpenChange={onPreventedSub}>
              <ActionSheetSubTrigger
                onClick={(event) => {
                  event.preventBaseUIHandler()
                }}
              >
                Prevented Sub
              </ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem>Hidden</ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </ActionSheetList>
        </DrilldownProvider>
      </ResponsiveMenuProvider>,
    )

    await page.getByRole("menuitem", { name: "Prevented Item" }).click()
    await page
      .getByRole("menuitemcheckbox", { name: "Prevented Checkbox" })
      .click()
    await page.getByRole("menuitemradio", { name: "Prevented Radio" }).click()
    await page.getByRole("menuitem", { name: "Prevented Sub" }).click()
    expect(onPreventedCloseAll).not.toHaveBeenCalled()
    expect(onPreventedChecked).not.toHaveBeenCalled()
    expect(onPreventedRadio).not.toHaveBeenCalled()
    expect(onPreventedSub).not.toHaveBeenCalled()
    await preventView.unmount()

    // 3. ActionSheetSubTrigger on Drawer forwards nativeButton={false} without Base UI warnings and activates ONCE on Space
    warnSpy.mockClear()
    errorSpy.mockClear()
    const onDrawerSubClick = vi.fn()
    const drawerSubView = await render(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetSurfaceContent>
            <ActionSheetSub id="drawer-non-native-sub">
              <ActionSheetSubTrigger
                render={<div />}
                nativeButton={false}
                onClick={onDrawerSubClick}
              >
                Non-native Drawer Sub
              </ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem>Inner Drawer Item</ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </ActionSheetSurfaceContent>
        </Drawer>
      </ResponsiveMenuProvider>,
    )

    const drawerSubTrigger = page.getByRole("menuitem", {
      name: "Non-native Drawer Sub",
    })
    await expect.element(drawerSubTrigger).toBeVisible()
    ;(drawerSubTrigger.element() as HTMLElement).focus()
    await userEvent.keyboard(" ")
    await expect
      .element(page.getByRole("menuitem", { name: "Inner Drawer Item" }))
      .toBeVisible()
    expect(onDrawerSubClick).toHaveBeenCalledTimes(1)
    expect(warnSpy).not.toHaveBeenCalled()
    expect(errorSpy).not.toHaveBeenCalled()
    await drawerSubView.unmount()
  })
})
