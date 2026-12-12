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
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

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
    <form
      data-adaptive-scroll="editor"
      style={{ overflow: "auto", height: 150 }}
    >
      <input
        aria-label="Project"
        style={{ display: "block", marginBottom: 80 }}
      />
      <input
        name="owner"
        aria-label="Owner"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div style={{ height: 220 }} />
    </form>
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
    const getField = () => field.element() as HTMLInputElement
    getField().setSelectionRange(1, 4, "backward")
    getField().form!.scrollTop = 72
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
      await expect
        .poll(
          () => {
            const owner = getField()
            return [
              owner === document.activeElement,
              owner.selectionStart,
              owner.selectionEnd,
              owner.selectionDirection,
              owner.form?.scrollTop,
            ]
          },
          { timeout: 1000 },
        )
        .toEqual([true, 1, 4, "backward", 72])
      expect(page.getByRole("dialog").elements()).toHaveLength(1)
      expect(
        document.querySelectorAll("[data-base-ui-focus-guard]"),
      ).toHaveLength(guards)
    }
    await userEvent.keyboard("x")
    await expect.element(field).toHaveValue("uxved")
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
    expect(
      page.getByRole("textbox", { name: "Owner" }).elements(),
    ).toHaveLength(1)
    expect(recover).not.toHaveBeenCalled()
  } finally {
    root.unmount()
    host.remove()
  }
})

it.each(["removed", "hidden", "disabled"] as const)(
  "uses the stock focus entry and clamps scroll when the active control is %s",
  async (state) => {
    await page.viewport(1100, 800)
    function Host() {
      const o = useAdaptiveOverlay()
      const fields = (small: boolean) => (
        <>
          <button type="button" aria-label="Fallback">
            Review
          </button>
          {(!small || state !== "removed") && (
            <input
              data-adaptive-focus="owner"
              aria-label="Owner"
              disabled={small && state === "disabled"}
              hidden={small && state === "hidden"}
            />
          )}
          <div
            role="region"
            aria-label="History"
            data-adaptive-scroll="history"
            style={{ height: 100, overflow: "auto" }}
          >
            <div style={{ height: small ? 150 : 300 }} />
          </div>
        </>
      )
      return (
        <Adaptive
          overlay={o}
          lg={
            <Dialog {...o.root}>
              <DialogTrigger {...o.trigger}>Edit</DialogTrigger>
              <DialogContent {...o.content}>
                <DialogTitle>Wide</DialogTitle>
                <DialogDescription>Settings</DialogDescription>
                {fields(false)}
              </DialogContent>
            </Dialog>
          }
          base={
            <Drawer {...o.root}>
              <DrawerTrigger {...o.trigger}>Edit</DrawerTrigger>
              <DrawerContent {...o.content} initialFocus>
                <DrawerTitle>Narrow</DrawerTitle>
                <DrawerDescription>Settings</DrawerDescription>
                {fields(true)}
              </DrawerContent>
            </Drawer>
          }
        />
      )
    }
    await render(
      <StrictMode>
        <Host />
      </StrictMode>,
    )
    const opener = page.getByRole("button", { name: "Edit" })
    await opener.click()
    await page.getByRole("textbox").fill("draft")
    const region = page.getByRole("region", { name: "History" })
    region.element().scrollTop = 170
    await page.viewport(390, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Narrow" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("button", { name: "Fallback" }))
      .toHaveFocus()
    expect(region.element().scrollTop).toBe(50)
    await userEvent.keyboard("{Escape}")
    await expect.element(opener).toHaveFocus()
  },
)

it("reveals the matching control and returns to a visible trigger only on closure", async () => {
  await page.viewport(1100, 800)
  const handle = createAdaptiveOverlayHandle()
  function Host() {
    const o = useAdaptiveOverlay({
      handle,
      responsive: { base: "drawer", lg: "dialog" },
    })
    const small = o.surface === "drawer"
    const fields = (
      <div
        role="region"
        aria-label="Profile"
        data-adaptive-scroll="profile"
        style={{ height: 100, overflow: "auto" }}
      >
        <div style={{ height: small ? 240 : 12 }} />
        <input
          data-adaptive-focus="owner"
          aria-label={small ? "Short name" : "Name"}
        />
      </div>
    )
    return (
      <>
        <button
          {...o.getTriggerProps({ id: "wide" })}
          type="button"
          onClick={() => handle.open("wide")}
          hidden={small}
        >
          Edit profile
        </button>
        {small ? (
          <Drawer {...o.root}>
            <DrawerTrigger {...o.trigger}>Edit</DrawerTrigger>
            <DrawerContent {...o.content}>
              <DrawerTitle>Small</DrawerTitle>
              <DrawerDescription>Settings</DrawerDescription>
              {fields}
            </DrawerContent>
          </Drawer>
        ) : (
          <Dialog {...o.root}>
            <DialogContent {...o.content}>
              <DialogTitle>Large</DialogTitle>
              <DialogDescription>Settings</DialogDescription>
              {fields}
            </DialogContent>
          </Dialog>
        )}
      </>
    )
  }
  await render(
    <StrictMode>
      <Host />
    </StrictMode>,
  )
  await page.getByRole("button", { name: "Edit profile" }).click()
  await page.getByRole("textbox").click()
  await page.viewport(390, 800)
  const field = page.getByRole("textbox", { name: "Short name" })
  await expect.element(field).toHaveFocus()
  const region = page.getByRole("region", { name: "Profile" })
  expect(field.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(
    region.element().getBoundingClientRect().bottom + 1,
  )
  await userEvent.keyboard("{Escape}")
  await expect
    .poll(() => document.activeElement?.textContent, { timeout: 1000 })
    .toBe("Edit")
})
