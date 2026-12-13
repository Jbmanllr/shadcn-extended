import { StrictMode, createContext, use, useState, type ReactNode } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { ByInput } from "@/components/ui/shadcn-extended/by-input"
import {
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterList,
  FacetedFilterItem,
} from "@/components/ui/shadcn-extended/faceted-filter"
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
} from "@/components/ui/combobox"
import {
  CommandPanel,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
} from "@/components/ui/shadcn-extended/command-panel"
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
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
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
  owner
    .element()
    .dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }))
  await page.viewport(1100, 800)
  await expect
    .element(page.getByRole("dialog"), { timeout: 1000 })
    .toHaveAttribute("data-adaptive-deferred", "composition")
  expect(requested).not.toHaveBeenCalled()
  owner
    .element()
    .dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }))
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

it("waits for composition and a captured pointer, then uses only the latest target", async () => {
  await page.viewport(1100, 800)
  const complete = vi.fn()
  await render(
    <StrictMode>
      <Session axis="width" onComplete={complete} />
    </StrictMode>,
  )
  const opener = page.getByRole("button", { name: "Edit" })
  await opener.click()
  const dialog = page.getByRole("dialog", { name: "Large editor" })
  const owner = page.getByRole("textbox", { name: "Owner" })
  await owner.fill("漢")
  const field = owner.element()
  field.dispatchEvent(
    new CompositionEvent("compositionstart", { bubbles: true }),
  )
  await page.viewport(390, 320)
  await expect
    .element(dialog, { timeout: 1500 })
    .toHaveAttribute("data-adaptive-deferred", "composition")
  await expect.element(owner).toHaveFocus()
  const rect = dialog.element().getBoundingClientRect()
  expect(rect.top).toBeGreaterThanOrEqual(0)
  expect(rect.bottom).toBeLessThanOrEqual(320)
  field.dispatchEvent(
    new PointerEvent("pointerdown", { pointerId: 72, bubbles: true }),
  )
  field.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }))
  await expect
    .element(dialog)
    .toHaveAttribute("data-adaptive-deferred", "gesture")
  await page.viewport(1100, 800)
  await expect.element(dialog).not.toHaveAttribute("data-adaptive-deferred")
  field.dispatchEvent(new PointerEvent("pointerup", { pointerId: 72 }))
  await owner.fill("漢字")
  await expect.element(dialog).not.toHaveAttribute("data-adaptive-swapped")
  field.dispatchEvent(
    new PointerEvent("pointerdown", { pointerId: 73, bubbles: true }),
  )
  await page.viewport(390, 800)
  await expect
    .element(dialog)
    .toHaveAttribute("data-adaptive-deferred", "gesture")
  field.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 73 }))
  await expect
    .element(page.getByRole("dialog", { name: "Small editor" }))
    .toBeVisible()
  await expect.element(owner).toHaveValue("漢字")
  await expect.element(owner).toHaveFocus()
  await userEvent.keyboard("{Escape}")
  await expect.poll(() => complete.mock.calls).toEqual([[true], [false]])
  await expect.element(opener).toHaveFocus()
})

it("keeps a nested popup accessible, returns to its trigger, then switches", async () => {
  await page.viewport(1100, 800)
  await render(
    <StrictMode>
      <Session axis="width">
        <CommandPanel>
          <CommandPanelInput aria-label="Quick actions" />
          <CommandPanelList>
            <CommandPanelItem value="save">Save</CommandPanelItem>
          </CommandPanelList>
        </CommandPanel>
        <input aria-label="Before" />
        <Popover>
          <PopoverTrigger data-adaptive-focus="nested">
            Open child
          </PopoverTrigger>
          <PopoverContent>
            <PopoverTitle>Child</PopoverTitle>
            <PopoverDescription>Enter a note</PopoverDescription>
            <input aria-label="Note" />
          </PopoverContent>
        </Popover>
        <input aria-label="After" />
      </Session>
    </StrictMode>,
  )
  const opener = page.getByRole("button", { name: "Edit" })
  await opener.click()
  const child = page.getByRole("button", { name: "Open child" })
  const note = page.getByRole("textbox", { name: "Note" })
  for (const before of [true, false]) {
    await child.click()
    await note.fill("A note")
    if (before) {
      await page.viewport(390, 800)
      await expect
        .element(page.getByRole("dialog", { name: "Large editor" }), {
          timeout: 1500,
        })
        .toHaveAttribute("data-adaptive-deferred", "popup")
    }
    await expect.element(note).toHaveValue("A note")
    await expect.element(note).toHaveFocus()
    expect(note.element().closest('[aria-hidden="true"], [inert]')).toBeNull()
    await userEvent.keyboard("{Escape}")
    await expect.element(note).not.toBeInTheDocument()
    await expect
      .element(page.getByRole("dialog", { name: "Small editor" }))
      .toBeVisible()
    await expect.element(child).toHaveFocus()
    await userEvent.tab()
    await expect
      .element(page.getByRole("textbox", { name: "After" }))
      .toHaveFocus()
    await userEvent.tab({ shift: true })
    await expect.element(child).toHaveFocus()
    await userEvent.tab({ shift: true })
    await expect
      .element(page.getByRole("textbox", { name: "Before" }))
      .toHaveFocus()
  }
  await userEvent.keyboard("{Escape}")
  await expect.element(opener).toHaveFocus()
})

it("defers a sensitive embedded document until close and forgets the pending request", async () => {
  await page.viewport(1100, 800)
  const complete = vi.fn()
  const app = await render(
    <StrictMode>
      <Session axis="width" onComplete={complete}>
        <button type="button">Parent action</button>
        <iframe title="Document" srcDoc={'<input aria-label="Editor" />'} />
      </Session>
    </StrictMode>,
  )
  const opener = page.getByRole("button", { name: "Edit" })
  await opener.click()
  await expect.poll(() => complete.mock.calls).toEqual([[true]])
  const editor = () =>
    document
      .querySelector<HTMLIFrameElement>("iframe[title='Document']")
      ?.contentDocument?.querySelector("input")
  await expect.poll(() => !!editor()).toBe(true)
  editor()!.value = "Local state"
  await page.viewport(390, 800)
  await expect
    .element(page.getByRole("dialog", { name: "Large editor" }), {
      timeout: 1500,
    })
    .toHaveAttribute("data-adaptive-deferred", "embed")
  expect(editor()!.value).toBe("Local state")
  await userEvent.keyboard("{Escape}")
  await expect.poll(() => complete.mock.calls).toEqual([[true], [false]])
  await opener.click()
  await expect
    .element(page.getByRole("dialog", { name: "Small editor" }))
    .toBeVisible()
  await page.viewport(1100, 800)
  await expect
    .element(page.getByRole("dialog", { name: "Small editor" }))
    .toHaveAttribute("data-adaptive-deferred", "embed")
  await app.unmount()
  expect(
    document.querySelector(
      '[data-adaptive-deferred], iframe[title="Document"]',
    ),
  ).toBeNull()
})

it.each(["veto", "ignore", "accept"])(
  "keeps the active branch usable until removal is accepted at a fixed width (%s)",
  async (decision) => {
    const requested = vi.fn()
    const closed = vi.fn()
    function Host({ available }: { available: boolean }) {
      const o = useAdaptiveOverlay({
        defaultOpen: true,
        open: decision === "ignore" ? true : undefined,
        onOpenChange(next, details) {
          requested(next)
          if (decision === "veto") details.cancel()
        },
        onOpenChangeComplete(next) {
          if (!next) closed()
        },
      })
      return (
        <Adaptive
          overlay={o}
          base={
            available ? (
              <Dialog {...o.root}>
                <DialogContent {...o.content}>
                  <DialogTitle>Editor</DialogTitle>
                  <DialogDescription>Settings</DialogDescription>
                  <input aria-label="Owner" />
                </DialogContent>
              </Dialog>
            ) : null
          }
        />
      )
    }
    const app = (available: boolean) => (
      <StrictMode>
        <Host available={available} />
      </StrictMode>
    )
    const screen = await render(app(true))
    const owner = page.getByRole("textbox", { name: "Owner" })
    await owner.fill("Ada")
    await screen.rerender(app(false))
    await expect.poll(() => requested.mock.calls).toEqual([[false]])
    if (decision === "accept") {
      await expect
        .poll(() => closed.mock.calls.length, { timeout: 1000 })
        .toBe(1)
      expect(owner.query()).toBeNull()
    } else {
      await expect.element(owner, { timeout: 1000 }).toHaveValue("Ada")
      await owner.fill("Lynn")
      expect(closed).not.toHaveBeenCalled()
    }
    await screen.rerender(app(true))
    expect(requested).toHaveBeenCalledTimes(1)
    if (decision === "accept") expect(owner.query()).toBeNull()
    else await expect.element(owner).toHaveValue("Lynn")
  },
)

it("waits for composition on an editable trigger and restores the selection both ways", async () => {
  function Host() {
    const o = useAdaptiveOverlay({
      nativeSurface: "combobox",
      responsive: { base: "drawer", md: "combobox" },
    })
    const [query, setQuery] = useState("")
    const control = { inputValue: query, onInputValueChange: setQuery }
    const input = (
      <ComboboxInput
        {...(o.surface === "drawer"
          ? { "data-adaptive-inline": "" }
          : o.trigger)}
        aria-label="City"
        showTrigger={false}
        data-adaptive-focus="city"
      />
    )
    const list = (
      <ComboboxList>
        <ComboboxItem value="Berlin">Berlin</ComboboxItem>
      </ComboboxList>
    )
    return o.surface === "drawer" ? (
      <Drawer {...o.root}>
        <DrawerTrigger {...o.trigger}>Choose</DrawerTrigger>
        <DrawerContent {...o.content}>
          <DrawerTitle>City</DrawerTitle>
          <DrawerDescription>Pick one</DrawerDescription>
          <Combobox inline open {...control}>
            {input}
            {list}
          </Combobox>
        </DrawerContent>
      </Drawer>
    ) : (
      <Combobox {...o.root} {...control} modal={false}>
        {input}
        <ComboboxContent {...o.content}>{list}</ComboboxContent>
      </Combobox>
    )
  }
  await page.viewport(1100, 800)
  await render(
    <StrictMode>
      <Host />
    </StrictMode>,
  )
  const city = page.getByRole("combobox", { name: "City" })
  const field = () => city.element() as HTMLInputElement
  await city.fill("Berl")
  const popup = page.getByRole("listbox")
  await expect.element(popup).toBeVisible()
  const original = field()
  original.dispatchEvent(
    new CompositionEvent("compositionstart", { bubbles: true }),
  )
  await page.viewport(390, 800)
  await expect
    .poll(
      () => document.querySelector("[data-adaptive-deferred=composition]"),
      { timeout: 1000 },
    )
    .not.toBeNull()
  expect(field()).toBe(original)
  original.setSelectionRange(1, 3, "backward")
  original.dispatchEvent(
    new CompositionEvent("compositionend", { bubbles: true }),
  )
  for (const width of [390, 1100]) {
    if (width === 1100) await page.viewport(width, 800)
    if (width === 390)
      await expect.element(page.getByRole("dialog")).toBeVisible()
    else await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await expect.element(city).toHaveFocus()
    await expect.element(city).toHaveValue("Berl")
    expect([
      field().selectionStart,
      field().selectionEnd,
      field().selectionDirection,
    ]).toEqual([1, 3, "backward"])
  }
})

it("distinguishes a permanent facet listbox from a nested popup", async () => {
  await page.viewport(390, 800)
  await render(
    <StrictMode>
      <Session axis="width">
        <FacetedFilterInline
          title="Status"
          items={[{ value: "open", label: "Open" }]}
        >
          <FacetedFilterInput
            aria-label="Status"
            data-adaptive-focus="status"
          />
          <FacetedFilterList>
            {(item) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      </Session>
    </StrictMode>,
  )
  await page.getByRole("button", { name: "Edit" }).click()
  const input = page.getByRole("combobox", { name: "Status" })
  await expect.element(input).toHaveAttribute("aria-expanded", "true")
  input.element().focus()
  for (const width of [1100, 390]) {
    await page.viewport(width, 800)
    const name = width === 390 ? "Small editor" : "Large editor"
    await expect
      .element(page.getByRole("dialog", { name }), { timeout: 1000 })
      .toBeVisible()
    await expect.element(input).toHaveFocus()
    await expect
      .element(page.getByRole("option", { name: "Open" }))
      .toBeVisible()
  }
})

it("reserves the painted height of a one-line filter row when opening a Drawer", async () => {
  await page.viewport(390, 800)
  await render(
    <Session axis="width">
      <FacetedFilterInline
        title="Status"
        items={[{ value: "todo", label: "Todo" }]}
      >
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem
              key={item.value}
              value={item.value}
              data-testid="unpainted"
              style={{ contentVisibility: "hidden" }}
            >
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>
    </Session>,
  )
  await page.getByRole("button", { name: "Edit" }).click()
  // Force the deferred first layout before measuring ordinary rendered content.
  const row = page.getByTestId("unpainted").element() as HTMLElement
  const reserved = row.offsetHeight
  row.style.contentVisibility = "visible"
  expect(row.offsetHeight).toBeGreaterThan(0)
  expect(reserved).toBe(row.offsetHeight)
})

it("reports each completion to the controller and only the mounted root", async () => {
  const dialog = vi.fn()
  const drawer = vi.fn()
  const controller = vi.fn()
  function Host() {
    const o = useAdaptiveOverlay({ onOpenChangeComplete: controller })
    return (
      <Adaptive
        overlay={o}
        base={
          <Drawer {...o.getRootProps({ onOpenChangeComplete: drawer })}>
            <DrawerTrigger {...o.trigger}>Open drawer</DrawerTrigger>
            <DrawerContent {...o.content}>
              <DrawerTitle>Small editor</DrawerTitle>
              <DrawerDescription>Settings</DrawerDescription>
            </DrawerContent>
          </Drawer>
        }
        md={
          <Dialog {...o.getRootProps({ onOpenChangeComplete: dialog })}>
            <DialogTrigger {...o.trigger}>Open dialog</DialogTrigger>
            <DialogContent {...o.content}>
              <DialogTitle>Large editor</DialogTitle>
              <DialogDescription>Settings</DialogDescription>
            </DialogContent>
          </Dialog>
        }
      />
    )
  }
  await page.viewport(980, 800)
  await render(
    <StrictMode>
      <Host />
    </StrictMode>,
  )
  await page.getByRole("button", { name: "Open dialog" }).click()
  await expect.poll(() => controller.mock.calls).toEqual([[true]])
  await userEvent.keyboard("{Escape}")
  await expect.poll(() => controller.mock.calls).toEqual([[true], [false]])
  expect(dialog.mock.calls).toEqual([[true], [false]])
  expect(drawer).not.toHaveBeenCalled()
  await page.viewport(390, 844)
  await page.getByRole("button", { name: "Open drawer" }).click()
  await expect
    .poll(() => controller.mock.calls)
    .toEqual([[true], [false], [true]])
  await userEvent.keyboard("{Escape}")
  await expect
    .poll(() => controller.mock.calls)
    .toEqual([[true], [false], [true], [false]])
  expect(dialog.mock.calls).toEqual([[true], [false]])
  expect(drawer.mock.calls).toEqual([[true], [false]])
})

it("keeps a content ref attached across parent renders and cleans it up on replacement", async () => {
  const detach = vi.fn()
  const attach = vi.fn(() => detach)
  const replacement = { current: null as HTMLElement | null }
  function Host({
    epoch,
    replace = false,
  }: {
    epoch: number
    replace?: boolean
  }) {
    const o = useAdaptiveOverlay({ defaultOpen: true })
    return (
      <Dialog {...o.root}>
        <DialogContent
          {...o.getContentProps({ ref: replace ? replacement : attach })}
        >
          <DialogTitle>Editor</DialogTitle>
          <DialogDescription>Revision {epoch}</DialogDescription>
        </DialogContent>
      </Dialog>
    )
  }
  const screen = await render(<Host epoch={0} />)
  const dialog = page.getByRole("dialog", { name: "Editor" })
  await expect.element(dialog).toBeVisible()
  const node = dialog.element()
  const attachments = attach.mock.calls.length
  expect(attachments).toBeGreaterThan(0)
  detach.mockClear()
  for (const epoch of [1, 2, 3]) await screen.rerender(<Host epoch={epoch} />)
  expect(detach).not.toHaveBeenCalled()
  expect(attach).toHaveBeenCalledTimes(attachments)
  await screen.rerender(<Host epoch={4} replace />)
  expect(detach).toHaveBeenCalledOnce()
  expect(replacement.current).toBe(node)
  await screen.unmount()
  expect(replacement.current).toBeNull()
})

const EditorFieldContext = createContext<ReactNode>(null)

function EditorField() {
  return use(EditorFieldContext)
}

it.each(["veto", "ignore"])(
  "keeps parent-owned text live through a refused branch removal (%s)",
  async (decision) => {
    const requested = vi.fn()
    function Host({ available }: { available: boolean }) {
      const [text, setText] = useState("")
      const o = useAdaptiveOverlay({
        defaultOpen: true,
        open: decision === "ignore" ? true : undefined,
        onOpenChange(next, details) {
          requested(next, details.reason)
          if (decision === "veto") details.cancel()
        },
      })
      const field = (
        <input
          aria-label="Owner"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      )
      return (
        <EditorFieldContext value={field}>
          <output data-testid="parent">{text}</output>
          <Adaptive
            overlay={o}
            base={
              available ? (
                <Dialog {...o.root}>
                  <DialogContent {...o.content}>
                    <DialogTitle>Editor</DialogTitle>
                    <DialogDescription>Settings</DialogDescription>
                    <EditorField />
                  </DialogContent>
                </Dialog>
              ) : null
            }
          />
        </EditorFieldContext>
      )
    }
    await page.viewport(980, 800)
    const screen = await render(<Host available />)
    const owner = page.getByRole("textbox", { name: "Owner" })
    await owner.fill("Ada")
    const node = owner.element() as HTMLInputElement
    await screen.rerender(<Host available={false} />)
    await expect
      .poll(() => requested.mock.calls)
      .toEqual([[false, "destination-missing"]])
    expect(owner.element()).toBe(node)
    node.setSelectionRange(3, 3)
    await userEvent.keyboard("xy")
    expect(node.value).toBe("Adaxy")
    await expect.element(page.getByTestId("parent")).toHaveTextContent("Adaxy")
    await screen.rerender(<Host available />)
    expect(owner.element()).toBe(node)
    expect(node.value).toBe("Adaxy")
    expect(requested).toHaveBeenCalledOnce()
  },
)
