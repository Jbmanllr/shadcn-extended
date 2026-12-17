import { StrictMode, createRef, useState } from "react"
import { createPortal } from "react-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { MenuListDemo } from "../../../../registry/shadcn/examples/menus/menu-list-demo"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Dialog,
  DialogContent,
  DialogTrigger,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
} from "@/components/ui/dropdown-menu"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useDrilldown } from "@/hooks/use-drilldown"
import {
  MenuList,
  useMenuListSession,
  MenuItem,
  MenuCheckboxItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSub,
  MenuSubTrigger,
  MenuSubContent,
} from "@/components/ui/shadcn-extended/menu-list"

afterEach(async () => {
  await page.viewport(1280, 900)
})

it("enters a stock menu by keyboard, moves to the next item and returns to its trigger", async () => {
  await render(
    <DropdownMenu>
      <DropdownMenuTrigger>Open actions</DropdownMenuTrigger>
      <DropdownMenuContent aria-label="Actions">
        <MenuItem>Rename</MenuItem>
        <MenuItem>Print</MenuItem>
      </DropdownMenuContent>
    </DropdownMenu>,
  )
  const trigger = page.getByRole("button", { name: "Open actions" })
  trigger.element().focus()
  await userEvent.keyboard("{ArrowDown}")
  await expect
    .element(page.getByRole("menu", { name: "Actions" }))
    .toBeVisible()
  await expect
    .element(page.getByRole("menuitem", { name: "Rename" }))
    .toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect
    .element(page.getByRole("menuitem", { name: "Print" }))
    .toHaveFocus()
  await userEvent.keyboard("{Escape}")
  await expect.element(trigger).toHaveFocus()
})

describe.each(["drilldown", "nested-drawer"] as const)("%s", (subMode) => {
  it.each([
    ["ltr", "ArrowRight", "ArrowLeft"],
    ["rtl", "ArrowLeft", "ArrowRight"],
  ] as const)(
    "only opens with an unclaimed forward key in %s",
    async (dir, forward, back) => {
      const requests = vi.fn()
      await render(
        <div dir={dir}>
          <MenuList subMode={subMode}>
            <MenuSub open={false} onOpenChange={requests}>
              <MenuSubTrigger aria-label="Export">
                Export
                <span role="textbox" aria-label="Filename" contentEditable />
                {createPortal(
                  <button type="button">Elsewhere</button>,
                  document.body,
                )}
              </MenuSubTrigger>
              <MenuSubContent>
                <MenuItem>PDF</MenuItem>
              </MenuSubContent>
            </MenuSub>
          </MenuList>
        </div>,
      )
      const trigger = page.getByRole("menuitem", { name: "Export" }).element()
      for (const [target, init] of [
        [trigger, { isComposing: true }],
        [trigger, { keyCode: 229 }],
        [page.getByRole("textbox", { name: "Filename" }).element(), {}],
        [page.getByRole("button", { name: "Elsewhere" }).element(), {}],
      ] as const) {
        const event = new KeyboardEvent("keydown", {
          key: forward,
          bubbles: true,
          cancelable: true,
          ...init,
        })
        expect(target.dispatchEvent(event)).toBe(true)
      }
      trigger.focus()
      await userEvent.keyboard(`{${back}}`)
      expect(requests).not.toHaveBeenCalled()
      await userEvent.keyboard(`{${forward}}`)
      expect(requests).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
    },
  )

  it("names the active menu and preserves keyboard entry, editing and return focus", async () => {
    await render(
      <StrictMode>
        <Dialog>
          <DialogTrigger>Open actions</DialogTrigger>
          <DialogContent>
            <DialogTitle>Options</DialogTitle>
            <DialogDescription>Settings</DialogDescription>
            <MenuList subMode={subMode} aria-label="Actions">
              <MenuItem>Rename</MenuItem>
              <MenuItem disabled>Disabled</MenuItem>
              <MenuItem>Print</MenuItem>
              <input aria-label="Query" />
              <Dialog>
                <DialogTrigger>More settings</DialogTrigger>
                <DialogContent>
                  <DialogTitle>Nested</DialogTitle>
                  <DialogDescription>Settings</DialogDescription>
                  <button type="button">Child</button>
                </DialogContent>
              </Dialog>
            </MenuList>
          </DialogContent>
        </Dialog>
      </StrictMode>,
    )
    const opener = page.getByRole("button", { name: "Open actions" })
    await opener.click()
    await expect
      .element(page.getByRole("menu", { name: "Actions" }))
      .toBeVisible()
    const first = page.getByRole("menuitem", { name: "Rename" })
    const second = page.getByRole("menuitem", { name: "Print" })
    await expect.element(first).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(second).toHaveFocus()
    await userEvent.keyboard("{Home}")
    await expect.element(first).toHaveFocus()
    await userEvent.keyboard("{Tab}")
    const query = page.getByRole("textbox", { name: "Query" })
    await expect.element(query).toHaveFocus()
    await userEvent.keyboard("abc{Home}{ArrowDown}")
    await expect.element(query).toHaveFocus()
    await page.getByRole("button", { name: "More settings" }).click()
    const child = page.getByRole("button", { name: "Child" })
    await expect.element(child).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(child).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await expect.element(child).not.toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    await expect.element(opener).toHaveFocus()
  })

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
    const close = vi.fn()
    const original = window.location.href
    try {
      await render(
        <StrictMode>
          <MenuList subMode={subMode} onClose={close}>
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
      await link.click({ modifiers: ["Meta"] })
      await other.click({ modifiers: ["Meta"] })
      expect(close).toHaveBeenCalledOnce()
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

it.each(["Drilldown", "Nested drawer"])(
  "keeps Export Markdown focused in %s and unwinds one menu at a time",
  async (mode) => {
    await page.viewport(1190, 840)
    await render(
      <StrictMode>
        <MenuListDemo />
      </StrictMode>,
    )
    const item = (name: string) =>
      page.getByRole("menuitem", { name, exact: true })
    const trigger = page.getByRole("button", { name: "Document actions" })
    await page.getByRole("button", { name: mode }).click()
    trigger.element().focus()
    await userEvent.keyboard("{ArrowDown}")
    await expect
      .element(page.getByRole("menuitem", { name: /Rename/ }))
      .toHaveFocus()
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowRight}")
    await expect.element(item("Copy link")).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}{ArrowRight}")
    await expect.element(item("Export PDF")).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    const md = item("Export Markdown")
    await expect.element(md).toHaveFocus()
    await page.viewport(390, 840)
    await expect.element(page.getByRole("dialog")).toBeVisible()
    await expect.element(md, { timeout: 1500 }).toHaveFocus()
    expect(page.getByRole("menu").elements()).toHaveLength(1)
    await userEvent.keyboard("{ArrowUp}")
    await expect.element(item("Export PDF")).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await page.viewport(1190, 840)
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await expect.element(md, { timeout: 1500 }).toHaveFocus()
    await userEvent.keyboard("{ArrowUp}")
    await expect.element(item("Export PDF")).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await page.viewport(390, 840)
    await expect.element(page.getByRole("dialog")).toBeVisible()
    await expect.element(md).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await expect.element(item("Export")).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await expect.element(item("Share")).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await expect.element(trigger).toHaveFocus()
  },
)

it.each(["Drilldown", "Nested drawer"])(
  "enters %s by keyboard, selects a restored desktop action and reopens fresh",
  async (mode) => {
    await page.viewport(390, 840)
    await render(
      <StrictMode>
        <MenuListDemo />
      </StrictMode>,
    )
    const item = (name: string | RegExp) =>
      page.getByRole("menuitem", { name, exact: true })
    const trigger = page.getByRole("button", { name: "Document actions" })
    await page.getByRole("button", { name: mode }).click()
    trigger.element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(item(/Rename/), { timeout: 1000 }).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowRight}")
    await expect.element(item("Copy link"), { timeout: 1000 }).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}{ArrowRight}")
    await expect.element(item("Export PDF"), { timeout: 1000 }).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await page.viewport(1190, 840)
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await expect.element(item("Export Markdown")).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    await expect.element(trigger).toHaveFocus()
    await expect
      .element(page.getByText(/dropdown · Export Markdown/))
      .toBeVisible()
    await page.viewport(390, 840)
    await trigger.click()
    await expect.element(item(/Rename/)).toBeVisible()
  },
)

it.each(["drilldown", "nested-drawer"] as const)(
  "respects submenu and root vetoes through a %s swap",
  async (subMode) => {
    const back = vi.fn()
    const close = vi.fn()
    function Host() {
      const o = useAdaptiveOverlay({
        defaultOpen: true,
        nativeSurface: "dropdown",
        responsive: { base: "drawer", md: "dropdown" },
        onOpenChange(next, details) {
          if (!next) {
            close()
            details?.cancel()
          }
        },
      })
      const menu = useMenuListSession(
        o,
        <MenuSub
          id="root"
          label="Share"
          onOpenChange={(next, details) => {
            if (!next) {
              back()
              details.cancel()
            }
          }}
        >
          <MenuSubTrigger>Share</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem disabled>Disabled</MenuItem>
            <MenuItem data-adaptive-focus="copy" closeOnClick={false}>
              Copy
            </MenuItem>
            <MenuItem data-adaptive-focus="send">Send</MenuItem>
          </MenuSubContent>
        </MenuSub>,
        subMode,
      )
      return (
        <Adaptive
          overlay={o}
          base={
            <Drawer {...menu.root}>
              <DrawerContent {...menu.content}>
                <DrawerTitle>Options</DrawerTitle>
                <DrawerDescription>Settings</DrawerDescription>
                <MenuList {...menu.list} />
              </DrawerContent>
            </Drawer>
          }
          md={
            <DropdownMenu {...o.root} modal={o.modal === true}>
              <DropdownMenuTrigger {...o.trigger}>Open</DropdownMenuTrigger>
              <DropdownMenuContent {...menu.nativeContent}>
                {menu.nativeItems}
              </DropdownMenuContent>
            </DropdownMenu>
          }
        />
      )
    }
    await page.viewport(390, 844)
    await render(
      <StrictMode>
        <Host />
      </StrictMode>,
    )
    const item = (name: string) => page.getByRole("menuitem", { name })
    expect(item("Copy").query()).toBeNull()
    await item("Share").click()
    await item("Copy").click()
    expect(close).not.toHaveBeenCalled()
    await userEvent.keyboard("{Escape}")
    expect(back).toHaveBeenCalledOnce()
    await expect.element(item("Copy")).toBeVisible()
    await item("Send").click()
    expect(close).toHaveBeenCalledOnce()
    await expect.element(item("Send")).toBeVisible()
    item("Send").element().focus()
    await page.viewport(1200, 844)
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await expect.element(item("Send")).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    expect(back).toHaveBeenCalledTimes(2)
    await expect.element(item("Send")).toBeVisible()
  },
)

it("keeps a native menu open for a prevented router action or a modified link", async () => {
  await render(
    <DropdownMenu>
      <DropdownMenuTrigger>Open account</DropdownMenuTrigger>
      <DropdownMenuContent>
        <MenuItem
          render={
            <a href="#account" onClick={(event) => event.preventDefault()} />
          }
          nativeButton={false}
        >
          Account
        </MenuItem>
        <MenuItem
          render={(props) => <a {...props} href="#help" />}
          nativeButton={false}
        >
          Help
        </MenuItem>
      </DropdownMenuContent>
    </DropdownMenu>,
  )
  const trigger = page.getByRole("button", { name: "Open account" })
  await trigger.click()
  await page.getByRole("menuitem", { name: "Account" }).click()
  expect(trigger.element()).toHaveAttribute("aria-expanded", "true")
  await page
    .getByRole("menuitem", { name: "Help" })
    .click({ modifiers: ["Meta"] })
  expect(trigger.element()).toHaveAttribute("aria-expanded", "true")
})

it.each(["canceled", "controlled"] as const)(
  "keeps the active command when a native item requests a %s close",
  async (mode) => {
    const close = vi.fn()
    let accept = false
    function Host() {
      const [open, setOpen] = useState(false)
      const overlay = useAdaptiveOverlay({
        open: mode === "controlled" ? open : undefined,
        nativeSurface: "dropdown",
        responsive: { base: "drawer", md: "dropdown" },
        onOpenChange(next, details) {
          if (!next) close()
          if (next || accept) setOpen(next)
          else if (mode === "canceled") details.cancel()
        },
      })
      const menu = useMenuListSession(
        overlay,
        <MenuSub id="share" label="Share">
          <MenuSubTrigger>Share</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem data-adaptive-focus="export">Export</MenuItem>
          </MenuSubContent>
        </MenuSub>,
      )
      return (
        <Adaptive
          overlay={overlay}
          base={
            <Drawer {...menu.root}>
              <DrawerContent {...menu.content}>
                <DrawerTitle>Options</DrawerTitle>
                <DrawerDescription>Settings</DrawerDescription>
                <MenuList {...menu.list} />
              </DrawerContent>
            </Drawer>
          }
          md={
            <DropdownMenu {...overlay.root} modal={overlay.modal === true}>
              <DropdownMenuTrigger {...overlay.trigger}>
                Open
              </DropdownMenuTrigger>
              <DropdownMenuContent {...menu.nativeContent}>
                {menu.nativeItems}
              </DropdownMenuContent>
            </DropdownMenu>
          }
        />
      )
    }
    await page.viewport(1100, 840)
    await render(
      <StrictMode>
        <Host />
      </StrictMode>,
    )
    const item = (name: string) =>
      page.getByRole("menuitem", { name, exact: true })
    const trigger = page.getByRole("button", { name: "Open" })
    trigger.element().focus()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(item("Share")).toHaveFocus()
    await userEvent.keyboard("{ArrowRight}")
    await expect.element(item("Export")).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    expect(close).toHaveBeenCalledOnce()
    await expect.element(item("Export")).toHaveFocus()
    await page.viewport(390, 840)
    await expect.element(page.getByRole("dialog")).toBeVisible()
    await expect.element(item("Export")).toHaveFocus()
    await page.viewport(1100, 840)
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await expect.element(item("Export")).toHaveFocus()
    accept = true
    await userEvent.keyboard("{Enter}")
    expect(close).toHaveBeenCalledTimes(2)
    await expect.element(trigger).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(item("Share")).toHaveFocus()
    await expect.element(item("Export")).not.toBeInTheDocument()
  },
)

it("moves the menu tab stop without rewriting other rows", async () => {
  await render(
    <MenuList aria-label="Actions">
      <MenuItem>Rename</MenuItem>
      <MenuItem>Print</MenuItem>
      <MenuItem>Archive</MenuItem>
    </MenuList>,
  )
  const item = (name: string) => page.getByRole("menuitem", { name })
  item("Rename").element().focus()
  const changed: MutationRecord[] = []
  const observer = new MutationObserver((records) => changed.push(...records))
  observer.observe(item("Archive").element(), { attributeFilter: ["tabindex"] })
  try {
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(item("Print")).toHaveFocus()
    expect(item("Print").element().tabIndex).toBe(0)
    expect(item("Rename").element().tabIndex).toBe(-1)
    expect(changed).toHaveLength(0)
  } finally {
    observer.disconnect()
  }
})

it("returns to the parent after the controlled owner ignores removal of the active menu", async () => {
  const close = vi.fn()
  function Host({ removed }: { removed: boolean }) {
    const overlay = useAdaptiveOverlay({
      open: true,
      onOpenChange(next) {
        if (!next) close()
      },
    })
    const menu = useMenuListSession(
      overlay,
      <MenuSub id="share" label="Share">
        <MenuSubTrigger>Share</MenuSubTrigger>
        <MenuSubContent>
          <MenuItem>Export</MenuItem>
        </MenuSubContent>
      </MenuSub>,
    )
    return (
      <Adaptive
        overlay={overlay}
        base={
          removed ? null : (
            <Drawer {...menu.root}>
              <DrawerContent {...menu.content}>
                <DrawerTitle>Options</DrawerTitle>
                <DrawerDescription>Settings</DrawerDescription>
                <MenuList {...menu.list} />
              </DrawerContent>
            </Drawer>
          )
        }
      />
    )
  }
  const view = await render(<Host removed={false} />)
  const item = (name: string) =>
    page.getByRole("menuitem", { name, exact: true })
  await item("Share").click()
  await expect.element(item("Export")).toBeVisible()
  await view.rerender(<Host removed />)
  await expect.poll(() => close.mock.calls.length).toBe(1)
  item("Export").element().focus()
  await userEvent.keyboard("{Escape}")
  await expect.element(item("Share"), { timeout: 1000 }).toHaveFocus()
  expect(close).toHaveBeenCalledOnce()
})

it("honors MenuSub Escape and Back vetoes and controlled open={true} without pop-then-repush in standalone Dialog + MenuList", async () => {
  const vetoCalls = vi.fn()
  const lockedRequests = vi.fn()
  const stackChanges = vi.fn()

  function StandaloneDialogMenu() {
    const [open, setOpen] = useState(true)
    const [lockedOpen, setLockedOpen] = useState(false)
    const [allowLockedClose, setAllowLockedClose] = useState(false)
    const drilldown = useDrilldown<string>({
      defaultView: "root",
      onStackChange: stackChanges,
    })

    return (
      <>
        <Dialog {...drilldown.bindOverlay({ open, onOpenChange: setOpen })}>
          <DialogContent>
            <DialogTitle>Standalone Actions</DialogTitle>
            <DialogDescription>Standalone drilldown menu</DialogDescription>
            <MenuList drilldown={drilldown} aria-label="Standalone">
              <MenuItem>Rename</MenuItem>
              <MenuSub
                id="veto"
                label="Veto"
                onOpenChange={(next, details) => {
                  if (!next) {
                    vetoCalls()
                    details.cancel()
                  }
                }}
              >
                <MenuSubTrigger>Veto</MenuSubTrigger>
                <MenuSubContent>
                  <MenuItem>Stay Put</MenuItem>
                </MenuSubContent>
              </MenuSub>
              <MenuSub
                id="locked"
                label="Locked"
                open={lockedOpen}
                onOpenChange={(next) => {
                  lockedRequests(next)
                  if (next || allowLockedClose) {
                    setLockedOpen(next)
                  }
                }}
              >
                <MenuSubTrigger>Locked</MenuSubTrigger>
                <MenuSubContent>
                  <MenuItem>Protected</MenuItem>
                </MenuSubContent>
              </MenuSub>
            </MenuList>
            <button type="button" onClick={() => setAllowLockedClose(true)}>
              Allow close
            </button>
          </DialogContent>
        </Dialog>
      </>
    )
  }

  const view = await render(
    <StrictMode>
      <StandaloneDialogMenu />
    </StrictMode>,
  )
  const item = (name: string) =>
    page.getByRole("menuitem", { name, exact: true })

  // 1. Uncontrolled MenuSub veto works on both Escape and Back click without useMenuListSession
  await item("Veto").click()
  await expect.element(item("Stay Put")).toBeVisible()
  await userEvent.keyboard("{Escape}")
  expect(vetoCalls).toHaveBeenCalledTimes(1)
  await expect.element(item("Stay Put")).toBeVisible()

  await page.getByRole("button", { name: "Back" }).click()
  expect(vetoCalls).toHaveBeenCalledTimes(2)
  await expect.element(item("Stay Put")).toBeVisible()
  await view.unmount()

  // 2. Controlled MenuSub open={true} emits 0 stack mutations on refused Escape or Back click
  vetoCalls.mockClear()
  lockedRequests.mockClear()
  stackChanges.mockClear()
  const controlledView = await render(
    <StrictMode>
      <StandaloneDialogMenu />
    </StrictMode>,
  )
  await item("Locked").click()
  await expect.element(item("Protected")).toBeVisible()

  const stackCallsBeforeVeto = stackChanges.mock.calls.length
  await userEvent.keyboard("{Escape}")
  expect(lockedRequests).toHaveBeenLastCalledWith(false)
  expect(stackChanges).toHaveBeenCalledTimes(stackCallsBeforeVeto)
  await expect.element(item("Protected")).toBeVisible()

  await page.getByRole("button", { name: "Back" }).click()
  expect(lockedRequests).toHaveBeenCalledTimes(3)
  expect(stackChanges).toHaveBeenCalledTimes(stackCallsBeforeVeto)
  await expect.element(item("Protected")).toBeVisible()

  // Allowing controlled close lets Escape invoke onOpenChange(false) and pop cleanly back to root once
  await page.getByRole("button", { name: "Allow close" }).click()
  await userEvent.keyboard("{Escape}")
  await expect.element(item("Rename")).toBeVisible()
  expect(item("Protected").query()).toBeNull()
  expect(lockedRequests).toHaveBeenLastCalledWith(false)
  expect(stackChanges).toHaveBeenCalledTimes(stackCallsBeforeVeto + 1)
  await controlledView.unmount()
})

it.each(["drilldown", "nested-drawer"] as const)(
  "opens useMenuListSession directly onto a controlled MenuSub open={true} from closed in %s mode",
  async (subMode) => {
    await page.viewport(390, 844)

    function ControlledSessionSubHost() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dropdown",
        responsive: { base: "drawer", md: "dropdown" },
      })
      const menu = useMenuListSession(
        overlay,
        <>
          <MenuItem>Rename</MenuItem>
          <MenuSub id="share" label="Share" open>
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Copy link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </>,
        subMode,
      )
      return (
        <Adaptive
          overlay={overlay}
          base={
            <Drawer {...menu.root}>
              <button type="button" onClick={() => overlay.setOpen(true)}>
                Open Session
              </button>
              <DrawerContent {...menu.content}>
                <DrawerTitle>Session Actions</DrawerTitle>
                <DrawerDescription>Menu</DrawerDescription>
                <MenuList {...menu.list} />
              </DrawerContent>
            </Drawer>
          }
          md={
            <DropdownMenu {...overlay.root} modal={overlay.modal === true}>
              <DropdownMenuTrigger {...overlay.trigger}>
                Open Session
              </DropdownMenuTrigger>
              <DropdownMenuContent {...menu.nativeContent}>
                {menu.nativeItems}
              </DropdownMenuContent>
            </DropdownMenu>
          }
        />
      )
    }

    const view = await render(
      <StrictMode>
        <ControlledSessionSubHost />
      </StrictMode>,
    )
    const item = (name: string) =>
      page.getByRole("menuitem", { name, exact: true })

    await page.getByRole("button", { name: "Open Session" }).click()
    await expect.element(item("Copy link")).toBeVisible()
    await view.unmount()
  },
)

it.each(["drilldown", "nested-drawer"] as const)(
  "resets useMenuListSession to root on mid-exit reopen in %s mode",
  async (subMode) => {
    await page.viewport(390, 844)
    let latestOverlay!: ReturnType<typeof useAdaptiveOverlay<"dropdown">>

    function MidExitReopenHost() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dropdown",
        responsive: { base: "drawer", md: "dropdown" },
      })
      latestOverlay = overlay
      const menu = useMenuListSession(
        overlay,
        <>
          <MenuItem>Rename</MenuItem>
          <MenuSub id="share" label="Share">
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Copy link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </>,
        subMode,
      )
      return (
        <Adaptive
          overlay={overlay}
          base={
            <Drawer {...menu.root}>
              <button type="button" onClick={() => overlay.setOpen(true)}>
                Open Reopen
              </button>
              <DrawerContent {...menu.content}>
                <DrawerTitle>Reopen Actions</DrawerTitle>
                <DrawerDescription>Menu</DrawerDescription>
                <MenuList {...menu.list} />
              </DrawerContent>
            </Drawer>
          }
          md={
            <DropdownMenu {...overlay.root} modal={overlay.modal === true}>
              <DropdownMenuTrigger {...overlay.trigger}>
                Open Reopen
              </DropdownMenuTrigger>
              <DropdownMenuContent {...menu.nativeContent}>
                {menu.nativeItems}
              </DropdownMenuContent>
            </DropdownMenu>
          }
        />
      )
    }

    const view = await render(
      <StrictMode>
        <MidExitReopenHost />
      </StrictMode>,
    )
    const item = (name: string) =>
      page.getByRole("menuitem", { name, exact: true })

    await page.getByRole("button", { name: "Open Reopen" }).click()
    await item("Share").click()
    await expect.element(item("Copy link")).toBeVisible()

    // Start closing the overlay, then reopen before exit finishes (isSwapActive stays true, transitionGeneration bumps)
    latestOverlay.setOpen(false)
    await expect
      .poll(() =>
        document.querySelector('[data-slot="drawer-popup"][data-ending-style]'),
      )
      .not.toBeNull()
    latestOverlay.setOpen(true)

    await expect.element(item("Rename")).toBeVisible()
    await expect.element(item("Copy link")).not.toBeInTheDocument()
    await view.unmount()
  },
)

it("focuses the first enabled submenu item on Enter, ArrowRight, and click in MenuList drilldown, and falls back to Back when all items are disabled", async () => {
  await render(
    <StrictMode>
      <MenuList subMode="drilldown" aria-label="Actions">
        <MenuSub id="share" label="Share">
          <MenuSubTrigger>Share</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem disabled>Disabled First</MenuItem>
            <MenuItem>Copy link</MenuItem>
            <MenuSub id="export" label="Export">
              <MenuSubTrigger>Export</MenuSubTrigger>
              <MenuSubContent>
                <MenuItem>Export PDF</MenuItem>
                <MenuItem>Export CSV</MenuItem>
              </MenuSubContent>
            </MenuSub>
          </MenuSubContent>
        </MenuSub>
        <MenuSub id="empty" label="Unavailable">
          <MenuSubTrigger>Unavailable</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem disabled>Only Disabled</MenuItem>
          </MenuSubContent>
        </MenuSub>
      </MenuList>
    </StrictMode>,
  )

  const item = (name: string) =>
    page.getByRole("menuitem", { name, exact: true })

  // Enter focuses first enabled submenu item (skipping disabled) so ArrowDown works immediately
  item("Share").element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Copy link")).toHaveFocus()
  expect(
    item("Copy link").element().hasAttribute("data-drilldown-pointer-focus"),
  ).toBe(false)
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Export")).toHaveFocus()

  // ArrowRight focuses first enabled nested item without pointer suppression
  await userEvent.keyboard("{ArrowRight}")
  await expect.element(item("Export PDF")).toHaveFocus()
  expect(
    item("Export PDF").element().hasAttribute("data-drilldown-pointer-focus"),
  ).toBe(false)

  // Return to root, then pointer-click Share -> first enabled item focused WITH pointer focus suppression
  await page.getByRole("button", { name: "Share" }).click()
  await page.getByRole("button", { name: "Back" }).click()
  await item("Share").click()
  await expect.element(item("Copy link")).toHaveFocus()
  expect(
    item("Copy link").element().hasAttribute("data-drilldown-pointer-focus"),
  ).toBe(true)

  // All-disabled submenu falls back cleanly to <DrilldownBack>
  await page.getByRole("button", { name: "Back" }).click()
  item("Unavailable").element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(page.getByRole("button", { name: "Back" })).toHaveFocus()
})

it("preserves focus on DrilldownBack inside MenuList across a Drawer -> Dialog Surface Swap", async () => {
  await page.viewport(390, 844)

  function SwapBackFocusHarness() {
    const overlay = useAdaptiveOverlay({
      defaultOpen: true,
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
    })
    const drilldown = useDrilldown<string>({ defaultView: "root" })
    const rootProps = drilldown.bindOverlay(overlay.root)
    const menu = (
      <MenuList drilldown={drilldown} aria-label="Swap actions">
        <MenuSub id="share" label="Share">
          <MenuSubTrigger>Share</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem>Copy link</MenuItem>
          </MenuSubContent>
        </MenuSub>
      </MenuList>
    )
    return (
      <Adaptive
        overlay={overlay}
        base={
          <Drawer {...rootProps}>
            <DrawerContent {...overlay.content}>
              <DrawerTitle>Mobile Menu</DrawerTitle>
              <DrawerDescription>Actions</DrawerDescription>
              {menu}
            </DrawerContent>
          </Drawer>
        }
        md={
          <Dialog {...rootProps}>
            <DialogContent {...overlay.content}>
              <DialogTitle>Desktop Menu</DialogTitle>
              <DialogDescription>Actions</DialogDescription>
              {menu}
            </DialogContent>
          </Dialog>
        }
      />
    )
  }

  await render(
    <StrictMode>
      <SwapBackFocusHarness />
    </StrictMode>,
  )

  await page.getByRole("menuitem", { name: "Share" }).click()
  const backBtn = page.getByRole("button", { name: "Back" })
  backBtn.element().focus()
  await expect.element(backBtn).toHaveFocus()

  await page.viewport(1280, 900)
  await expect
    .element(page.getByRole("dialog", { name: "Desktop Menu" }))
    .toBeVisible()
  await expect.element(backBtn).toHaveFocus()
})

it("stops depth-2 orphan retreat at surviving depth-1 under StrictMode and keeps MenuList ref stable across depth transitions", async () => {
  const listRef = createRef<HTMLDivElement>()

  function DepthTwoHost({
    includeExport,
  }: {
    readonly includeExport: boolean
  }) {
    return (
      <MenuList ref={listRef} subMode="drilldown" aria-label="Document">
        <MenuItem>Rename</MenuItem>
        <MenuSub id="share" label="Share">
          <MenuSubTrigger>Share</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem>Copy link</MenuItem>
            {includeExport ? (
              <MenuSub id="export" label="Export">
                <MenuSubTrigger>Export</MenuSubTrigger>
                <MenuSubContent>
                  <MenuItem>Export PDF</MenuItem>
                </MenuSubContent>
              </MenuSub>
            ) : null}
          </MenuSubContent>
        </MenuSub>
      </MenuList>
    )
  }

  const view = await render(
    <StrictMode>
      <DepthTwoHost includeExport />
    </StrictMode>,
  )
  const item = (name: string) =>
    page.getByRole("menuitem", { name, exact: true })

  const initialEl = listRef.current
  expect(initialEl).not.toBeNull()
  expect(initialEl?.getAttribute("data-slot")).toBe("drilldown")

  await item("Share").click()
  await expect.element(item("Copy link")).toBeVisible()
  expect(listRef.current).toBe(initialEl)

  await item("Export").click()
  await expect.element(item("Export PDF")).toBeVisible()
  expect(listRef.current).toBe(initialEl)

  // Removing depth-2 Export under StrictMode must retreat ONCE to Share (depth 1), not to root
  await view.rerender(
    <StrictMode>
      <DepthTwoHost includeExport={false} />
    </StrictMode>,
  )
  await expect.element(item("Copy link")).toBeVisible()
  expect(item("Rename").query()).toBeNull()
  expect(listRef.current).toBe(initialEl)

  await page.getByRole("button", { name: "Back" }).click()
  await expect.element(item("Rename")).toBeVisible()
  expect(listRef.current).toBe(initialEl)
})
