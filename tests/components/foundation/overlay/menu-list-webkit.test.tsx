import { StrictMode, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/adaptive"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useDrilldown } from "@/hooks/use-drilldown"
import {
  MenuList,
  MenuItem,
  MenuCheckboxItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSub,
  MenuSubTrigger,
  MenuSubContent,
} from "@/components/ui/menu-list"

afterEach(async () => {
  await page.viewport(1280, 900)
})

describe.each(["drilldown", "nested-drawer"] as const)("%s", (subMode) => {
  it("respects disabled, refused and cancelled submenu requests", async () => {
    const requests = vi.fn()
    function Host() {
      const [open, setOpen] = useState(false)
      return (
        <MenuList subMode={subMode}>
          <MenuSub disabled onOpenChange={() => requests("disabled")}>
            <MenuSubTrigger>Disabled</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Unavailable</MenuItem>
            </MenuSubContent>
          </MenuSub>
          <MenuSub open={false} onOpenChange={() => requests("refused")}>
            <MenuSubTrigger>Refused</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Ignored</MenuItem>
            </MenuSubContent>
          </MenuSub>
          <MenuSub
            onOpenChange={(_, details) => {
              requests("veto")
              details.cancel()
            }}
          >
            <MenuSubTrigger>Veto</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Cancelled</MenuItem>
            </MenuSubContent>
          </MenuSub>
          <MenuSub open={open} onOpenChange={setOpen} label="Accepted">
            <MenuSubTrigger>Accepted</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Allowed</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </MenuList>
      )
    }
    await render(
      <StrictMode>
        <Host />
      </StrictMode>,
    )
    const trigger = (name: string) => page.getByRole("menuitem", { name })
    const disabled = trigger("Disabled").element() as HTMLElement
    expect(disabled).toHaveAttribute("aria-disabled", "true")
    disabled.click()
    disabled.focus()
    await userEvent.keyboard("{Enter}")
    expect(requests).not.toHaveBeenCalled()
    await trigger("Refused").click()
    expect(requests).toHaveBeenCalledWith("refused")
    expect(trigger("Ignored").query()).toBeNull()
    await trigger("Veto").click()
    expect(requests).toHaveBeenCalledWith("veto")
    expect(trigger("Cancelled").query()).toBeNull()
    trigger("Accepted").element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(trigger("Allowed")).toBeVisible()
    await page.getByRole("button", { name: "Back" }).click()
    await expect.element(trigger("Accepted")).toBeVisible()
  })

  it("supports cancellation and stock event methods on toggles", async () => {
    const changed = vi.fn()
    await render(
      <StrictMode>
        <MenuList subMode={subMode}>
          <MenuCheckboxItem
            onCheckedChange={(_, details) => {
              details.preventUnmountOnClose()
              details.allowPropagation()
              if (details.isPropagationAllowed) changed("check")
            }}
          >
            Pin
          </MenuCheckboxItem>
          <MenuRadioGroup
            defaultValue="a"
            onValueChange={(value, details) => {
              details.preventUnmountOnClose()
              details.cancel()
              changed(value)
            }}
          >
            <MenuRadioItem value="a">Compact</MenuRadioItem>
            <MenuRadioItem value="b">Large</MenuRadioItem>
          </MenuRadioGroup>
        </MenuList>
      </StrictMode>,
    )
    const checkbox = page.getByRole("menuitemcheckbox", { name: "Pin" })
    await checkbox.click()
    expect(changed).toHaveBeenCalledWith("check")
    expect(checkbox.element()).toHaveAttribute("aria-checked", "true")
    await page.getByRole("menuitemradio", { name: "Large" }).click()
    expect(changed).toHaveBeenCalledWith("b")
    expect(
      page.getByRole("menuitemradio", { name: "Compact" }).element(),
    ).toHaveAttribute("aria-checked", "true")
  })

  it("preserves links, handlers, refs and modified clicks in both render forms", async () => {
    let billing: HTMLElement | null = null
    let invoices: HTMLElement | null = null
    const activate = vi.fn()
    const modified = vi.fn()
    const original = window.location.href
    try {
      await render(
        <StrictMode>
          <MenuList subMode={subMode}>
            <MenuItem
              render={<a href="#billing" onClick={activate} />}
              ref={(element) => {
                billing = element
              }}
              nativeButton={false}
            >
              Billing
            </MenuItem>
            <MenuItem
              render={(props) => <a {...props} href="#invoices" />}
              ref={(element) => {
                invoices = element
              }}
              nativeButton={false}
              onClick={(e) => {
                if (e.metaKey) {
                  modified()
                  e.preventDefault()
                }
              }}
            >
              Invoices
            </MenuItem>
          </MenuList>
        </StrictMode>,
      )
      const link = page.getByRole("menuitem", { name: "Billing" })
      const other = page.getByRole("menuitem", { name: "Invoices" })
      expect(link.element()).toHaveAttribute("href", "#billing")
      expect(link.element()).toBe(billing)
      expect(other.element()).toHaveAttribute("href", "#invoices")
      expect(other.element()).toBe(invoices)
      await link.click()
      expect(activate).toHaveBeenCalledOnce()
      await expect.poll(() => location.hash).toBe("#billing")
      await other.click({ modifiers: ["Meta"] })
      expect(modified).toHaveBeenCalledOnce()
      expect(location.hash).toBe("#billing")
      other.element().focus()
      await userEvent.keyboard("{Enter}")
      await expect.poll(() => location.hash).toBe("#invoices")
    } finally {
      history.replaceState(null, "", original)
    }
  })
})

it.each(["stable", "removed", "generated"])(
  "keeps actions reachable with %s submenu identity",
  async (mode) => {
    await page.viewport(390, 844)
    function Host() {
      const o = useAdaptiveOverlay({ defaultOpen: true })
      const drilldown = useDrilldown<string>()
      const props = drilldown.bindOverlay(o.root)
      const menu = (include: boolean) => (
        <MenuList drilldown={drilldown}>
          <MenuItem>Rename</MenuItem>
          {include && (
            <MenuSub
              id={mode === "generated" ? undefined : "more"}
              label="More"
            >
              <MenuSubTrigger>More</MenuSubTrigger>
              <MenuSubContent>
                <MenuItem>Archive</MenuItem>
              </MenuSubContent>
            </MenuSub>
          )}
        </MenuList>
      )
      return (
        <Adaptive
          overlay={o}
          base={
            <Drawer {...props}>
              <DrawerContent {...o.content}>
                <DrawerTitle>Small</DrawerTitle>
                <DrawerDescription>Settings</DrawerDescription>
                {menu(true)}
              </DrawerContent>
            </Drawer>
          }
          md={
            <Dialog {...props}>
              <DialogContent {...o.content}>
                <DialogTitle>Large</DialogTitle>
                <DialogDescription>Settings</DialogDescription>
                {menu(mode !== "removed")}
              </DialogContent>
            </Dialog>
          }
        />
      )
    }
    await render(
      <StrictMode>
        <Host />
      </StrictMode>,
    )
    const more = page.getByRole("menuitem", { name: "More" })
    const archive = page.getByRole("menuitem", { name: "Archive" })
    await more.click()
    await expect.element(archive).toBeVisible()
    await page.viewport(1150, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Large" }))
      .toBeVisible()
    if (mode === "stable") {
      await expect.element(archive).toBeVisible()
      await page.getByRole("button", { name: "Back" }).click()
    }
    await expect
      .element(page.getByRole("menuitem", { name: "Rename" }))
      .toBeVisible()
    if (mode === "generated") {
      await more.click()
      await expect.element(archive).toBeVisible()
    }
  },
)
