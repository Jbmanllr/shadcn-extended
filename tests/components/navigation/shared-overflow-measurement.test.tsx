import {
  cloneElement,
  createRef,
  isValidElement,
  type ComponentProps,
  type ReactNode,
} from "react"
import { Link, MemoryRouter, useLocation } from "react-router"
import { describe, expect, it, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import {
  useOverflowList,
  overflowChildren,
  overflowLink,
} from "@/components/ui/overflow-list"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import {
  BarRetractionLockContext,
  createBarRetractionLockController,
} from "@/lib/bar-retraction-lock-context"
import {
  dispatchTouchTap,
  nextFrames,
  resetEmulation,
  supportsCdp,
} from "../../setup/browser-helpers"
import { Row, names } from "../../setup/overflow-row"
import { checkOverflow } from "../../setup/overflow-budget"
import { trackOverflowReads } from "../../setup/overflow-reads"

const trigger = () => page.getByRole("button", { name: "More guides" })
const item = (name: string) => page.getByRole("menuitem", { name, exact: true })
const row = () => document.querySelector("ul")!
function visible() {
  return [...row().querySelectorAll("a,button")].map((node) => node.textContent)
}
async function resize(width: number) {
  row().style.width = width + "px"
  await nextFrames()
}

describe("Shared overflow measurement", () => {
  it("binds the hidden links in order to a named menu with one measurement per box", async () => {
    const reads = trackOverflowReads()
    let items: ReactNode
    const { unmount } = await render(
      <Row
        overflow={(parts) => {
          items = parts.items
          return parts.dropdown
        }}
      />,
    )
    await nextFrames()
    const list = row()
    const initial = reads.counts(list)
    checkOverflow("Shared", "initial", initial)
    expect(initial.boxes.size).toBe(5)
    expect(initial.styles.get(list)).toBe(1)
    expect(visible()).toEqual(names)
    for (const [width, shown] of [
      [210, 3],
      [150, 2],
      [240, 4],
      [90, 1],
    ] as const) {
      reads.reset()
      await resize(width)
      checkOverflow("Shared", "allocation " + width, {
        ...reads.counts(list),
        widthOnly: true,
      })
      expect(visible()).toEqual(
        shown === 4 ? names : [...names.slice(0, shown), "…"],
      )
    }
    expect(items).toHaveLength(3)
    await expect.element(trigger()).toHaveAttribute("aria-haspopup", "menu")
    await expect.element(trigger()).toHaveAttribute("aria-expanded", "false")
    await trigger().click()
    await expect.element(trigger()).toHaveAttribute("aria-expanded", "true")
    await expect.element(item("Docs")).toBeVisible()
    expect(
      [...document.querySelectorAll("[role=menuitem]")].map(
        (node) => node.textContent,
      ),
    ).toEqual(names.slice(1))
    await userEvent.keyboard("{Escape}")
    await expect.element(trigger()).toHaveFocus()
    await unmount()
    checkOverflow("Shared", "teardown", { remaining: reads.remaining(list) })
  })
})

it("keeps native alternatives and cancelled actions open, then accepts keyboard router activation once", async () => {
  const sdk = createRef<HTMLAnchorElement>()
  const select = vi.fn()
  function Location() {
    return <output>{useLocation().pathname}</output>
  }
  await render(
    <MemoryRouter>
      <Row
        width={30}
        links={[
          { target: "_blank" },
          { onClick: (event) => event.preventDefault() },
          { href: undefined, render: <Link to="/api" />, closeOnClick: false },
          {
            id: "sdk",
            ref: sdk,
            href: undefined,
            "data-adaptive-focus": "guide-sdk",
            render: (props, state) => (
              <Link {...props} to="/sdk" data-current={state.active} />
            ),
            active: true,
            onClick: select,
          },
        ]}
      />
      <Location />
    </MemoryRouter>,
  )
  await nextFrames()
  expect(sdk.current).toBeNull()
  trigger().element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(item("Home")).toHaveFocus()
  expect(sdk.current).toBe(item("SDK").element())
  expect(document.querySelectorAll("#sdk")).toHaveLength(1)
  await expect.element(item("SDK")).toHaveAttribute("aria-current", "page")
  await expect.element(item("SDK")).toHaveAttribute("data-current", "true")
  for (const [name, init] of [
    ["Home", {}],
    ["API", { ctrlKey: true }],
    ["API", { button: 1 }],
    ["Docs", {}],
  ] as const) {
    let cancelled = false
    document.addEventListener(
      "click",
      (event) => {
        cancelled = event.defaultPrevented
        event.preventDefault()
      },
      { once: true },
    )
    item(name)
      .element()
      .dispatchEvent(
        new MouseEvent("click", { ...init, bubbles: true, cancelable: true }),
      )
    await nextFrames()
    expect(cancelled).toBe(name === "Docs")
    await expect.element(trigger()).toHaveAttribute("aria-expanded", "true")
    await expect.element(page.getByRole("status")).toHaveTextContent("/")
  }
  await item("API").click()
  await expect.element(page.getByRole("status")).toHaveTextContent("/api")
  await expect.element(trigger()).toHaveAttribute("aria-expanded", "true")
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("SDK")).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  await expect.element(page.getByRole("status")).toHaveTextContent("/sdk")
  expect(select).toHaveBeenCalledOnce()
  await expect.element(item("SDK")).not.toBeInTheDocument()
  expect(sdk.current).toBeNull()
})

it("hands displaced focus to a closed trigger and restores only an uninterrupted visit", async () => {
  await render(
    <>
      <Row
        links={[
          {},
          {},
          { href: "#shared", "data-adaptive-focus": "first" },
          { href: "#shared", "data-adaptive-focus": "second" },
        ]}
      />
      <input aria-label="Search" />
    </>,
  )
  await nextFrames()
  const api = page.getByRole("link", { name: "API" })
  api.element().focus()
  await resize(150)
  expect(document.activeElement).toBe(trigger().element())
  await expect.element(trigger()).toHaveAttribute("aria-expanded", "false")
  await resize(90)
  await resize(210)
  expect(document.activeElement).toBe(api.element())
  await resize(150)
  expect(document.activeElement).toBe(trigger().element())
  page.getByRole("textbox").element().focus()
  trigger().element().focus()
  await resize(210)
  expect(document.activeElement).toBe(trigger().element())
  page.getByRole("textbox").element().focus()
  await resize(240)
  await expect.element(page.getByRole("textbox")).toHaveFocus()
})

it("retains a surviving focus and waits for a vetoed close before returning the same destination", async () => {
  const lock = createBarRetractionLockController()
  const transition = vi.fn()
  lock.subscribe(() => transition(lock.isLocked()))
  let veto = true
  const close = vi.fn()
  const complete = vi.fn()
  const ref = createRef<HTMLAnchorElement>()
  const { unmount } = await render(
    <BarRetractionLockContext value={lock}>
      <Row
        width={90}
        links={[{}, {}, { id: "api", ref }]}
        onOpenChange={(open, details) => {
          if (!open) {
            close()
            if (veto) details.cancel()
          }
        }}
        onOpenChangeComplete={complete}
      />
    </BarRetractionLockContext>,
  )
  await nextFrames()
  trigger().element().focus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("Docs")).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("API")).toHaveFocus()
  expect(lock.isLocked()).toBe(true)
  const focused = ref.current
  await resize(150)
  expect(document.activeElement).toBe(focused)
  expect(visible()).toEqual(["Home", "Docs", "…"])
  expect(close).not.toHaveBeenCalled()
  await resize(210)
  expect(close).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(focused)
  expect(visible()).toEqual(["Home", "Docs", "…"])
  expect(lock.isLocked()).toBe(true)
  expect(document.querySelectorAll("#api")).toHaveLength(1)
  veto = false
  await userEvent.keyboard("{Escape}")
  await expect.element(page.getByRole("link", { name: "API" })).toHaveFocus()
  expect(ref.current).toBe(document.activeElement)
  expect(document.querySelectorAll("#api")).toHaveLength(1)
  expect(complete.mock.calls.filter(([open]) => !open)).toHaveLength(1)
  await unmount()
  expect(transition.mock.calls).toEqual([[true], [false]])
})

it("requests close before removing the last trigger even if a controlled owner delays acceptance", async () => {
  const requests = vi.fn()
  const { rerender } = await render(
    <Row width={90} open={false} onOpenChange={requests} />,
  )
  await nextFrames()
  await trigger().click()
  await expect.poll(() => requests.mock.calls[0]?.[0]).toBe(true)
  await rerender(<Row width={90} open onOpenChange={requests} />)
  await expect.element(item("Docs")).toBeVisible()
  await resize(240)
  expect(requests.mock.calls.map(([open]) => open)).toEqual([true, false])
  expect(visible()).toEqual(["Home", "…"])
  await expect.element(item("API")).toBeVisible()
  await rerender(<Row width={240} open={false} onOpenChange={requests} />)
  await expect.element(page.getByRole("link", { name: "Docs" })).toHaveFocus()
  expect(visible()).toEqual(names)
})

it("binds a supplied session to a touch-opened dropdown and completes it once on redistribution", async () => {
  const complete = vi.fn()
  function Bound() {
    const overlay = useAdaptiveOverlay({
      nativeSurface: "dropdown",
      onOpenChangeComplete: complete,
    })
    return (
      <Row width={90} overlay={overlay} overflow={({ dropdown }) => dropdown} />
    )
  }
  await render(<Bound />)
  await nextFrames()
  const button = trigger().element()
  if (supportsCdp()) {
    try {
      await dispatchTouchTap(button, { settleFrames: 3 })
    } finally {
      await resetEmulation()
    }
  } else {
    for (const type of ["pointerdown", "pointerup"]) {
      button.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          isPrimary: true,
          pointerType: "touch",
          pointerId: 1,
          buttons: type === "pointerdown" ? 1 : 0,
        }),
      )
    }
    // A real tap also emits compatibility mouse events. Stock Menu opens
    // on mousedown and ignores the click after a touch pointerdown.
    for (const type of ["mousedown", "mouseup", "click"]) {
      button.dispatchEvent(
        new MouseEvent(type, { bubbles: true, cancelable: true, detail: 1 }),
      )
    }
  }
  await expect.element(item("Docs")).toBeVisible()
  item("Docs").element().focus()
  await resize(150)
  await expect.element(page.getByRole("link", { name: "Docs" })).toHaveFocus()
  expect(complete.mock.calls.filter(([open]) => !open)).toHaveLength(1)
})

it("measures optional boundaries, exposes a decorated trigger and recovers after unsupported entries", async () => {
  function Wrapper({ children }: { children: ReactNode }) {
    return <span>{children}</span>
  }
  function Trail({ unsupported = false }) {
    const children = (
      <>
        <>
          <a href="#root">Root</a>
        </>
        {["Team", "Page"].map((name) => (
          <a href={"#" + name} key={name}>
            {name}
          </a>
        ))}
        {unsupported && (
          <Wrapper>
            <a href="#extra">Extra</a>
          </Wrapper>
        )}
      </>
    )
    const entries = overflowChildren(children).map((child) => {
      if (!isValidElement<ComponentProps<"a">>(child) || child.type !== "a")
        return null
      return overflowLink({
        link: child.props,
        row: <li style={{ width: 60 }}>{child}</li>,
        item: child,
        probe: <span style={{ width: 60 }} />,
      })
    })
    const list = useOverflowList<HTMLOListElement>({
      entries,
      fallback: <li>{children}</li>,
      triggerLabel: "Parents",
      triggerWidth: 30,
      triggerIcon: "+",
      renderTrigger: (button) =>
        cloneElement(button, { title: "Host trigger" }),
      separator: {
        node: <li aria-hidden="true">/</li>,
        probe: <span style={{ width: 10 }} />,
      },
      policy: () => [
        { start: 1, end: 2 },
        { start: 0, end: 2 },
      ],
    })
    return <ol style={{ width: 169 }} {...list} />
  }
  const reads = trackOverflowReads()
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
  const { rerender } = await render(<Trail />)
  await nextFrames()
  const list = document.querySelector("ol")!
  expect(list.querySelector("button")?.ariaLabel).toBe("Parents")
  expect(list.querySelector("[title]")?.textContent).toBe("+")
  expect(
    [...list.children]
      .filter((e) => !e.hasAttribute("inert"))
      .map((e) => e.textContent),
  ).toEqual(["+", "/", "Page"])
  await rerender(<Trail unsupported />)
  await rerender(<Trail unsupported />)
  expect(warn).toHaveBeenCalledOnce()
  expect(list.querySelectorAll("a")).toHaveLength(4)
  expect(getComputedStyle(list).overflowX).toBe("auto")
  await rerender(<Trail />)
  await nextFrames()
  expect(list.querySelector("button")?.ariaLabel).toBe("Parents")
  expect(reads.counts(list).observers).toBe(1)
})

it("keeps the original focus destination through further growth during a controlled exit", async () => {
  const requests = vi.fn()
  const { rerender } = await render(
    <Row width={90} open={false} onOpenChange={requests} />,
  )
  await nextFrames()
  trigger().element().focus()
  await userEvent.keyboard("{Enter}")
  await rerender(<Row width={90} open onOpenChange={requests} />)
  await expect.element(item("Docs")).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}")
  await expect.element(item("API")).toHaveFocus()
  await resize(210)
  expect(requests.mock.calls.map(([open]) => open)).toEqual([true, false])
  await rerender(<Row width={210} open={false} onOpenChange={requests} />)
  await resize(240)
  await expect.element(page.getByRole("link", { name: "API" })).toBeVisible()
  expect(document.activeElement).toBe(
    page.getByRole("link", { name: "API" }).element(),
  )
})

it("refreshes the inherited gap and the custom button width independently", async () => {
  const reads = trackOverflowReads()
  const { rerender } = await render(<Row width={90} />)
  await nextFrames()
  const list = row()
  expect(visible()).toEqual(["Home", "…"])
  expect(trigger().element().getBoundingClientRect().width).toBe(30)
  reads.reset()
  list.style.columnGap = "1px"
  await nextFrames()
  const spacing = reads.counts(list)
  checkOverflow("Shared", "gap", {
    ...spacing,
    affectedBoxes: new Set(),
    affectedStyles: new Set([list]),
  })
  expect(spacing.styles.get(list)).toBe(1)
  expect(visible()).toEqual(["…"])
  reads.reset()
  await rerender(<Row width={90} triggerWidth="28px" />)
  await nextFrames()
  const sizing = reads.counts(list)
  checkOverflow("Shared", "trigger width", {
    ...sizing,
    affectedBoxes: new Set([list.querySelector("[inert]")!.children[1]]),
    affectedStyles: new Set(),
  })
  expect(sizing.boxes.size).toBe(1)
  expect(visible()).toEqual(["Home", "…"])
  expect(trigger().element().getBoundingClientRect().width).toBe(28)
})

it("does not acquire a Retraction Lock without a live panel", async () => {
  const lock = createBarRetractionLockController()
  const transition = vi.fn()
  lock.subscribe(transition)
  await render(
    <BarRetractionLockContext value={lock}>
      <Row open />
    </BarRetractionLockContext>,
  )
  await nextFrames()
  expect(visible()).toEqual(names)
  expect(transition).not.toHaveBeenCalled()
})
