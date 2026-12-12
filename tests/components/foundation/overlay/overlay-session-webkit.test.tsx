import { StrictMode, useState, type ReactNode } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/adaptive"
import { ByInput } from "@/components/ui/by-input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
  PopoverDescription,
} from "@/components/ui/popover"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"

afterEach(async () => {
  await page.viewport(1280, 800)
})

type Axis = "width" | "input" | "both"
function Session({
  axis,
  onComplete,
  children,
  pointer,
}: {
  pointer?: "coarse" | "fine"
  axis: Axis
  onComplete?: (open: boolean) => void
  children?: ReactNode
}) {
  const overlay = useAdaptiveOverlay({ onOpenChangeComplete: onComplete })
  const input = useBreakpointValue<"fine" | "coarse">({
    base: "coarse",
    lg: "fine",
  } as const)
  const [text, setText] = useState("")
  const fields = children ?? (
    <input
      aria-label="Owner"
      value={text}
      onChange={(event) => setText(event.target.value)}
    />
  )
  const drawer = (
    <Drawer {...overlay.root}>
      <DrawerTrigger {...overlay.trigger}>Edit</DrawerTrigger>
      <DrawerContent {...overlay.content}>
        <DrawerTitle>Small editor</DrawerTitle>
        <DrawerDescription>Settings</DrawerDescription>
        {fields}
      </DrawerContent>
    </Drawer>
  )
  const dialog = (
    <Dialog {...overlay.root}>
      <DialogTrigger {...overlay.trigger}>Edit</DialogTrigger>
      <DialogContent {...overlay.content}>
        <DialogTitle>Large editor</DialogTitle>
        <DialogDescription>Settings</DialogDescription>
        {fields}
      </DialogContent>
    </Dialog>
  )
  const byInput = <ByInput overlay={overlay} fine={dialog} coarse={drawer} />
  return (
    <ResponsiveProvider
      inputCapability={axis === "both" ? input : (pointer ?? "fine")}
    >
      {axis === "input" ? (
        byInput
      ) : (
        <Adaptive
          overlay={overlay}
          base={drawer}
          lg={axis === "both" ? byInput : dialog}
        />
      )}
    </ResponsiveProvider>
  )
}

it.each(["width", "input", "both"] as const)(
  "keeps one deliberate session while changing %s",
  async (axis) => {
    await page.viewport(1100, 800)
    const completed = vi.fn()
    const app = (pointer: "coarse" | "fine") => (
      <StrictMode>
        <Session
          axis={axis}
          pointer={axis === "input" ? pointer : "fine"}
          onComplete={completed}
        />
      </StrictMode>
    )
    const screen = await render(app("fine"))
    const opener = page.getByRole("button", { name: "Edit" })
    await opener.click()
    const field = page.getByRole("textbox", { name: "Owner" })
    await field.fill("unsaved")
    await expect.poll(() => completed.mock.calls).toEqual([[true]])
    const guards = document.querySelectorAll(
      "[data-base-ui-focus-guard]",
    ).length
    for (const width of [390, 1100]) {
      if (axis === "input")
        await screen.rerender(app(width === 390 ? "coarse" : "fine"))
      else await page.viewport(width, 800)
      const title = width === 390 ? "Small editor" : "Large editor"
      await expect
        .element(page.getByRole("dialog", { name: title }))
        .toHaveAttribute("data-adaptive-swapped")
      await expect.element(field).toHaveValue("unsaved")
      expect(page.getByRole("dialog").elements()).toHaveLength(1)
      expect(
        document.querySelectorAll("[data-base-ui-focus-guard]"),
      ).toHaveLength(guards)
    }
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => completed.mock.calls).toEqual([[true], [false]])
    await expect.element(opener).toHaveFocus()
    await expect
      .poll(
        () => document.querySelectorAll("[data-base-ui-focus-guard]").length,
      )
      .toBe(0)
  },
)

it.each(["hover", "click", "edit"])(
  "carries only an intentional Popover into a Drawer (%s)",
  async (action) => {
    const complete = vi.fn()
    function Preview({ input }: { input: "fine" | "coarse" }) {
      const o = useAdaptiveOverlay({ onOpenChangeComplete: complete })
      return (
        <ResponsiveProvider inputCapability={input}>
          <ByInput
            overlay={o}
            fine={
              <Popover {...o.root}>
                <PopoverTrigger {...o.trigger} openOnHover delay={0}>
                  Inspect
                </PopoverTrigger>
                <PopoverContent {...o.content}>
                  <PopoverTitle>Preview</PopoverTitle>
                  <PopoverDescription>Profile details</PopoverDescription>
                  <input aria-label="Profile" />
                </PopoverContent>
              </Popover>
            }
            coarse={
              <Drawer {...o.root}>
                <DrawerTrigger {...o.trigger}>Inspect</DrawerTrigger>
                <DrawerContent {...o.content}>
                  <DrawerTitle>Details</DrawerTitle>
                  <DrawerDescription>Profile details</DrawerDescription>
                </DrawerContent>
              </Drawer>
            }
          />
        </ResponsiveProvider>
      )
    }
    const screen = await render(
      <StrictMode>
        <Preview input="fine" />
      </StrictMode>,
    )
    const trigger = page.getByRole("button", { name: "Inspect" })
    await trigger.hover()
    await expect.poll(() => complete.mock.calls).toEqual([[true]])
    if (action === "click") await trigger.click()
    if (action === "edit") await page.getByRole("textbox").fill("draft")
    await expect.element(page.getByText("Preview")).toBeVisible()
    await screen.rerender(
      <StrictMode>
        <Preview input="coarse" />
      </StrictMode>,
    )
    if (action !== "hover") {
      await expect
        .element(page.getByRole("dialog", { name: "Details" }))
        .toBeVisible()
      await userEvent.keyboard("{Escape}")
    }
    await expect
      .poll(() => complete.mock.calls, { timeout: 1750 })
      .toEqual([[true], [false]])
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
  },
)

it("retains the Drawer on refusal when the incoming wide input has no destination", async () => {
  await page.viewport(390, 800)
  const requested = vi.fn()
  function Host() {
    const o = useAdaptiveOverlay({ open: true, onOpenChange: requested })
    return (
      <ResponsiveProvider inputCapability="coarse">
        <Adaptive
          overlay={o}
          base={
            <Drawer {...o.root}>
              <DrawerContent {...o.content}>
                <DrawerTitle>Edit</DrawerTitle>
                <DrawerDescription>Settings</DrawerDescription>
                <input aria-label="Owner" />
              </DrawerContent>
            </Drawer>
          }
          lg={<ByInput overlay={o} fine={<span>Fine</span>} coarse={null} />}
        />
      </ResponsiveProvider>
    )
  }
  await render(
    <StrictMode>
      <Host />
    </StrictMode>,
  )
  const owner = page.getByRole("textbox")
  await owner.fill("Ada")
  await page.viewport(1100, 800)
  await expect
    .poll(() => requested.mock.calls.length, { timeout: 1000 })
    .toBe(1)
  await expect.element(owner).toHaveValue("Ada")
  await owner.fill("Lynn")
  await page.viewport(390, 800)
  await expect.element(owner).toHaveValue("Lynn")
})

it("hydrates a single closed trigger before opening at the actual width", async () => {
  await page.viewport(390, 800)
  const host = document.createElement("div")
  const app = (
    <StrictMode>
      <Session axis="both" />
    </StrictMode>
  )
  host.innerHTML = renderToString(app)
  expect(host.querySelectorAll("button")).toHaveLength(1)
  document.body.appendChild(host)
  const recover = vi.fn()
  const root = hydrateRoot(host, app, { onRecoverableError: recover })
  try {
    await expect
      .poll(() => host.querySelector('[data-slot="drawer-trigger"]'))
      .not.toBeNull()
    await page.getByRole("button", { name: "Edit" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Small editor" }))
      .toBeVisible()
    expect(page.getByRole("textbox").elements()).toHaveLength(1)
    expect(recover).not.toHaveBeenCalled()
  } finally {
    root.unmount()
    host.remove()
  }
})
