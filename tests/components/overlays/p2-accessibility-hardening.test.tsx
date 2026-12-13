import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  MenuCheckboxItem,
  MenuItem,
  MenuList,
  MenuRadioGroup,
  MenuRadioItem,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
} from "@/components/ui/shadcn-extended/menu-list"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useDrilldown } from "@/hooks/use-drilldown"
import { runPortalAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  resetEmulation,
  supportsCdp,
} from "../../setup/browser-helpers"

afterEach(async () => {
  document.documentElement.dir = "ltr"
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("Residual P2 accessibility & layout hardening (#203)", () => {
  it("keeps desktop DropdownMenu items compact, expands MenuList items inside Adaptive Drawer to >= 44px, and hides shortcuts under any-hover:none", async () => {
    function AdaptiveMenuListFixture() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dropdown",
        responsive: { base: "drawer", md: "dropdown" },
        defaultOpen: true,
      })
      const drilldown = useDrilldown<string>({ defaultView: "root" })

      const items = (
        <>
          <MenuItem>
            Edit
            <MenuShortcut data-testid="p2-menu-shortcut">⌘E</MenuShortcut>
          </MenuItem>
          <MenuCheckboxItem defaultChecked>Pin item</MenuCheckboxItem>
          <MenuRadioGroup defaultValue="a">
            <MenuRadioItem value="a">Alpha</MenuRadioItem>
          </MenuRadioGroup>
          <MenuSub id="share" label="Share">
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Copy link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </>
      )

      return (
        <div className="p-8">
          <Adaptive
            overlay={overlay}
            base={
              <Drawer
                {...drilldown.bindOverlay(overlay.root)}
                swipeDirection={overlay.drawerSwipeDirection}
              >
                <DrawerTrigger
                  {...overlay.trigger}
                  render={<Button variant="outline" />}
                >
                  Menu
                </DrawerTrigger>
                <DrawerContent {...overlay.content}>
                  <DrawerHeader>
                    <DrawerTitle>Menu Actions</DrawerTitle>
                  </DrawerHeader>
                  <div className="p-3 pt-2">
                    <MenuList drilldown={drilldown} onClose={overlay.close}>
                      {items}
                    </MenuList>
                  </div>
                </DrawerContent>
              </Drawer>
            }
            md={
              <DropdownMenu {...overlay.root} modal={overlay.modal === true}>
                <DropdownMenuTrigger
                  {...overlay.trigger}
                  render={<Button variant="outline" />}
                >
                  Menu
                </DropdownMenuTrigger>
                <DropdownMenuContent {...overlay.content}>
                  {items}
                </DropdownMenuContent>
              </DropdownMenu>
            }
          />
        </div>
      )
    }

    // 1. Desktop fine pointer (1200x800): compact DropdownMenu item heights (< 44px)
    await emulateFineDesktop(1200, 800)
    const view = await render(<AdaptiveMenuListFixture />)

    await expect
      .element(page.getByRole("menuitem", { name: /Edit/ }))
      .toBeVisible()

    const desktopEdit = page
      .getByRole("menuitem", { name: /Edit/ })
      .element() as HTMLElement
    const desktopCheckbox = page
      .getByRole("menuitemcheckbox", { name: "Pin item" })
      .element() as HTMLElement
    const desktopRadio = page
      .getByRole("menuitemradio", { name: "Alpha" })
      .element() as HTMLElement
    const desktopSub = page
      .getByRole("menuitem", { name: "Share" })
      .element() as HTMLElement

    expect(desktopEdit.getBoundingClientRect().height).toBeLessThan(44)
    expect(desktopCheckbox.getBoundingClientRect().height).toBeLessThan(44)
    expect(desktopRadio.getBoundingClientRect().height).toBeLessThan(44)
    expect(desktopSub.getBoundingClientRect().height).toBeLessThan(44)

    // 2. Mobile coarse touch (390x844): Adaptive swaps to Drawer + MenuList with >= 44px rows and hidden shortcut on any-hover:none
    if (supportsCdp()) {
      await emulateCoarseTouch(390, 844)
    } else {
      await page.viewport(390, 844)
    }

    await expect
      .element(page.getByRole("dialog", { name: "Menu Actions" }))
      .toBeVisible()

    const mobileEdit = page
      .getByRole("menuitem", { name: /Edit/ })
      .element() as HTMLElement
    const mobileCheckbox = page
      .getByRole("menuitemcheckbox", { name: "Pin item" })
      .element() as HTMLElement
    const mobileRadio = page
      .getByRole("menuitemradio", { name: "Alpha" })
      .element() as HTMLElement
    const mobileSub = page
      .getByRole("menuitem", { name: "Share" })
      .element() as HTMLElement

    expect(mobileEdit.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(
      mobileCheckbox.getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)
    expect(mobileRadio.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44,
    )
    expect(mobileSub.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    if (supportsCdp()) {
      const shortcutEl = page
        .getByTestId("p2-menu-shortcut")
        .element() as HTMLElement
      expect(getComputedStyle(shortcutEl).display).toBe("none")
    }

    expect((await runPortalAxe(document.body)).violations).toEqual([])
    await view.unmount()
  })
})
