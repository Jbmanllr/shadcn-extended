import { StrictMode, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  Popover,
  PopoverTrigger,
  PopoverTitle,
  PopoverDescription,
  PopoverContent,
} from "@/components/ui/popover"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Dialog,
  DialogContent,
  DialogTrigger,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerTrigger,
  DrawerTitle,
  DrawerDescription,
  DrawerClose,
} from "@/components/ui/drawer"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

import { useSessionPortal } from "../../../../apps/docs/src/playgrounds/adaptive-builder/experimental-session-portal"
afterEach(async () => {
  await page.viewport(1280, 800)
})
type EditorProps = {
  onSubmit: (data: FormData) => void
  value?: string
  onChange?: (value: string) => void
}

function Editor({ value, onChange, onSubmit }: EditorProps) {
  const [count, setCount] = useState(0)
  return (
    <form
      id="profile"
      aria-label="Profile"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit(new FormData(event.currentTarget))
      }}
    >
      <div
        tabIndex={0}
        role="region"
        aria-label="History"
        data-adaptive-scroll="history"
        style={{ height: 52, overflow: "auto" }}
      >
        <div style={{ height: 175 }}>Previous changes</div>
      </div>
      <input aria-label="Project" defaultValue="Project" />
      <input aria-label="Attachment" type="file" name="attachment" />
      <button type="button" onClick={() => setCount((n) => n + 1)}>
        Count {count}
      </button>
      <input
        aria-label="Owner"
        name="owner"
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
      />
    </form>
  )
}

type Mode = "CSS" | "shared" | "portal"
function Example({
  mode,
  onSubmit,
  show = true,
  nested = false,
}: {
  mode: Mode
  onSubmit: EditorProps["onSubmit"]
  show?: boolean
  nested?: boolean
}) {
  const overlay = useAdaptiveOverlay({
    responsive: mode === "CSS" ? { base: "dialog" } : undefined,
  })
  const [value, setValue] = useState("")
  const form = (
    <Editor
      onSubmit={onSubmit}
      {...(mode === "shared" ? { value, onChange: setValue } : {})}
    />
  )
  const { ref: slotRef, portal } = useSessionPortal(
    { open: mode === "portal" && overlay.open, swapPhase: overlay.swapPhase },
    form,
  )
  const actions = (
    <>
      {nested && (
        <Popover>
          <PopoverTrigger data-adaptive-focus="more">More</PopoverTrigger>
          <PopoverContent>
            <PopoverTitle>Details</PopoverTitle>
            <PopoverDescription>Enter comments</PopoverDescription>
            <input aria-label="Notes" />
          </PopoverContent>
        </Popover>
      )}
      <button type="submit" form="profile">
        Save
      </button>
    </>
  )
  const body = (
    <div data-editor-slot="" style={{ minWidth: 0 }}>
      {mode === "portal" ? <div ref={slotRef} /> : form}
    </div>
  )
  const dialog = (
    <Dialog {...overlay.root}>
      <DialogTrigger {...overlay.trigger}>Edit profile</DialogTrigger>
      <DialogContent {...overlay.content} showCloseButton={false}>
        <DialogTitle>Profile</DialogTitle>
        <DialogDescription>Upload a document</DialogDescription>
        {body}
        {actions}
        <DialogClose>Close</DialogClose>
      </DialogContent>
    </Dialog>
  )
  const drawer = (
    <Drawer {...overlay.root}>
      <DrawerTrigger {...overlay.trigger}>Edit profile</DrawerTrigger>
      <DrawerContent {...overlay.content}>
        <DrawerTitle>Profile</DrawerTitle>
        <DrawerDescription>Upload a document</DrawerDescription>
        {body}
        {actions}
        <DrawerClose>Close</DrawerClose>
      </DrawerContent>
    </Drawer>
  )
  return (
    <>
      {mode === "CSS" ? (
        dialog
      ) : (
        <Adaptive overlay={overlay} base={show ? drawer : null} md={dialog} />
      )}
      {portal}
      <button type="button">Outside</button>
    </>
  )
}

const open = () => page.getByRole("button", { name: "Edit profile" })
const owner = () => page.getByRole("textbox", { name: "Owner" })
const field = () => owner().element() as HTMLInputElement
const attachment = () => page.getByLabelText("Attachment")
const history = () => page.getByRole("region", { name: "History" }).element()
const dialog = () => page.getByRole("dialog", { name: "Profile" })
const close = () => page.getByRole("button", { name: "Close", exact: true })

it.each(["CSS", "shared", "portal"] as const)(
  "retains the work owned by the %s composition",
  async (mode) => {
    await page.viewport(1100, 800)
    const sent = vi.fn()
    await render(
      <StrictMode>
        <Example mode={mode} onSubmit={sent} />
      </StrictMode>,
    )
    await open().click()
    await page.getByRole("button", { name: "Count 0" }).click()
    await attachment().upload(
      new File(["contract"], "brief.txt", { type: "text/plain" }),
    )
    await owner().fill("Designer")
    const original = field()
    const originalForm = original.form!
    const originalParent = originalForm.parentElement
    const getFile = () => (attachment().element() as HTMLInputElement).files![0]
    const file = getFile()
    original.setSelectionRange(1, 4, "backward")
    history().scrollTop = 72
    const guards = () =>
      document.querySelectorAll("[data-base-ui-focus-guard]").length
    const initialGuards = guards()
    for (const width of [390, 1100]) {
      await page.viewport(width, 800)
      const type =
        mode === "CSS" || width === 1100 ? "dialog-content" : "drawer-popup"
      await expect.element(dialog()).toHaveAttribute("data-slot", type)
      await expect
        .element(dialog())
        .toHaveAccessibleDescription("Upload a document")
      await expect.element(owner()).toHaveValue("Designer")
      await expect.element(owner()).toHaveFocus()
      await expect
        .element(
          page.getByRole("button", {
            name: mode === "shared" ? "Count 0" : "Count 1",
          }),
        )
        .toBeVisible()
      expect([
        field().selectionStart,
        field().selectionEnd,
        field().selectionDirection,
      ]).toEqual([1, 4, "backward"])
      expect(history().scrollTop).toBe(72)
      expect(page.getByRole("dialog").elements()).toHaveLength(1)
      expect(document.querySelectorAll("#profile")).toHaveLength(1)
      expect(field().closest('[inert], [aria-hidden="true"]')).toBeNull()
      expect(guards()).toBe(initialGuards)
      if (mode === "portal") {
        expect(
          originalForm.matches(
            "[data-editor-slot] > div > [data-session-portal] > form",
          ),
        ).toBe(true)
        expect(field()).toBe(original)
        expect(field().form).toBe(originalForm)
        expect(originalForm.parentElement).toBe(originalParent)
        expect(originalForm.closest("[data-editor-slot]")).not.toBeNull()
        expect(originalForm.getBoundingClientRect().width).toBeLessThanOrEqual(
          width,
        )
        expect(getFile()).toBe(file)
      }
    }
    await userEvent.keyboard("x")
    await page.getByRole("button", { name: "Save" }).click()
    expect(sent).toHaveBeenCalledTimes(1)
    const data = sent.mock.calls[0]![0] as FormData
    expect(data.get("owner")).toBe("Dxgner")
    expect(await (data.get("attachment") as File).text()).toBe(
      mode === "shared" ? "" : "contract",
    )
    await close().click()
    await expect.element(open()).toHaveFocus()
    await expect.poll(guards).toBe(0)
    await expect.element(owner()).not.toBeInTheDocument()
    await open().click()
    await expect.element(owner()).toHaveValue(mode === "shared" ? "Dxgner" : "")
    await expect
      .element(page.getByRole("button", { name: "Count 0" }))
      .toBeVisible()
    expect(getFile()).toBeUndefined()
  },
)

it("defers movement with an active child and keeps the modal keyboard boundary", async () => {
  await page.viewport(1100, 800)
  const app = await render(
    <StrictMode>
      <Example mode="portal" nested onSubmit={vi.fn()} />
    </StrictMode>,
  )
  await open().click()
  await owner().fill("Unsent")
  const original = field()
  const more = () => page.getByRole("button", { name: "More" })
  for (const first of [true, false]) {
    await more().click()
    const notes = page.getByRole("textbox", { name: "Notes" })
    await notes.fill("Comment")
    if (first) {
      await page.viewport(390, 800)
      await expect
        .element(dialog())
        .toHaveAttribute("data-adaptive-deferred", "popup")
    }
    await expect.element(notes).toHaveFocus()
    expect(notes.element().closest('[inert], [aria-hidden="true"]')).toBeNull()
    await userEvent.keyboard("{Escape}")
    await expect.element(dialog()).toHaveAttribute("data-slot", "drawer-popup")
    await expect.element(more()).toHaveFocus()
    await userEvent.tab({ shift: true })
    await expect.element(owner()).toHaveFocus()
    await userEvent.tab()
    await expect.element(more()).toHaveFocus()
    expect(field()).toBe(original)
  }
  ;(close().element() as HTMLButtonElement).focus()
  await userEvent.tab()
  await expect
    .element(page.getByRole("region", { name: "History" }))
    .toHaveFocus()
  await userEvent.tab({ shift: true })
  await expect.element(close()).toHaveFocus()
  await userEvent.keyboard("{Escape}")
  await expect.element(open()).toHaveFocus()
  await app.unmount()
  expect(
    document.querySelector("[data-session-portal], [data-base-ui-focus-guard]"),
  ).toBeNull()
})

it("defers composition without moveBefore, then cleans up when a destination disappears", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    Element.prototype,
    "moveBefore",
  )
  Object.defineProperty(Element.prototype, "moveBefore", {
    configurable: true,
    value: undefined,
  })
  try {
    await page.viewport(1100, 800)
    const app = await render(
      <StrictMode>
        <Example mode="portal" show={false} onSubmit={vi.fn()} />
      </StrictMode>,
    )
    await open().click()
    await owner().fill("Unsafe")
    const original = field()
    original.dispatchEvent(
      new CompositionEvent("compositionstart", { bubbles: true }),
    )
    await page.viewport(390, 800)
    await expect
      .element(dialog())
      .toHaveAttribute("data-adaptive-deferred", "composition")
    expect(field()).toBe(original)
    await page.viewport(1100, 800)
    await expect.element(dialog()).not.toHaveAttribute("data-adaptive-deferred")
    original.dispatchEvent(
      new CompositionEvent("compositionend", { bubbles: true }),
    )
    await owner().fill("Composed")
    await expect.element(owner()).toHaveFocus()
    await app.rerender(
      <StrictMode>
        <Example mode="portal" onSubmit={vi.fn()} />
      </StrictMode>,
    )
    await page.viewport(390, 800)
    await expect.element(dialog()).toHaveAttribute("data-slot", "drawer-popup")
    expect(field()).toBe(original)
    await expect.element(owner()).toHaveFocus()
    await expect.element(owner()).toHaveValue("Composed")
    await page.viewport(1100, 800)
    await expect
      .element(dialog())
      .toHaveAttribute("data-slot", "dialog-content")
    await app.rerender(
      <StrictMode>
        <Example mode="portal" show={false} onSubmit={vi.fn()} />
      </StrictMode>,
    )
    await page.viewport(390, 800)
    await expect.element(dialog()).not.toBeInTheDocument()
    await expect
      .poll(() =>
        document.querySelector(
          "[data-session-portal], [data-base-ui-focus-guard]",
        ),
      )
      .toBeNull()
    await page.viewport(1100, 800)
    await open().click()
    await expect.element(owner()).toHaveValue("")
    await app.unmount()
    expect(
      document.querySelector(
        "[data-session-portal], [data-base-ui-focus-guard]",
      ),
    ).toBeNull()
  } finally {
    if (descriptor)
      Object.defineProperty(Element.prototype, "moveBefore", descriptor)
    else Reflect.deleteProperty(Element.prototype, "moveBefore")
  }
})

it("hydrates a single trigger, preserves connected movement when supported and releases an interrupted session", async () => {
  await page.viewport(1100, 800)
  const host = document.createElement("div")
  const application = (
    <StrictMode>
      <Example mode="portal" onSubmit={vi.fn()} />
    </StrictMode>
  )
  host.innerHTML = renderToString(application)
  expect(
    host.querySelectorAll(
      '[data-slot="dialog-trigger"],[data-slot="drawer-trigger"]',
    ),
  ).toHaveLength(1)
  expect(host.querySelector("form")).toBeNull()
  document.body.appendChild(host)
  const recover = vi.fn()
  const root = hydrateRoot(host, application, { onRecoverableError: recover })
  try {
    await expect
      .poll(() => host.querySelector('[data-slot="dialog-trigger"]'))
      .not.toBeNull()
    await open().click()
    await owner().fill("Retain")
    const original = field()
    const disconnected = vi.fn()
    if (!customElements.get("connection-probe")) {
      customElements.define(
        "connection-probe",
        class extends HTMLElement {
          connectedMoveCallback() {}
          disconnectedCallback() {
            this.dispatchEvent(new Event("detached"))
          }
        },
      )
    }
    const probe = document.createElement("connection-probe")
    probe.addEventListener("detached", disconnected)
    original.form!.appendChild(probe)
    for (const width of [390, 1100, 390]) {
      await page.viewport(width, 800)
      await expect
        .element(dialog())
        .toHaveAttribute(
          "data-slot",
          width === 390 ? "drawer-popup" : "dialog-content",
        )
      expect(field()).toBe(original)
      await expect.element(owner()).toHaveValue("Retain")
    }
    if ("moveBefore" in Element.prototype)
      expect(disconnected).not.toHaveBeenCalled()
    expect(recover).not.toHaveBeenCalled()
    await close().click()
    await page.viewport(1100, 800)
    await open().click()
    await expect.element(owner()).toHaveValue("")
    expect(field()).not.toBe(original)
  } finally {
    root.unmount()
    host.remove()
  }
  await expect
    .poll(() =>
      document.querySelector(
        "[data-session-portal], [data-base-ui-focus-guard]",
      ),
    )
    .toBeNull()
})
